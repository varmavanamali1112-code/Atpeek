import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, ActivityIndicator, Modal, StyleSheet, Image } from 'react-native';
import * as Location from 'expo-location';
import { colors, fonts } from '../../theme';
import { reverseGeocode } from '../../utils/geocoding';
import { PinIcon, HandshakeIcon, ClockIcon, ChevronRight, BellIcon } from '../../components/Icon';
import { ServiceProviderBottomNav } from '../../components/BottomNav';
import { useAppState } from '../../state/AppState';
import { useToast } from '../../components/Toast';
import { subscribeToNearbyRequests, sendQuote, getRequestPhotoUrl, subscribeToNotifications } from '../../supabase/data';
import { distanceKm, formatDistance } from '../../utils/distance';
import { formatTimeAgo } from '../../utils/time';

// Extracted to module scope deliberately - this was previously defined
// INSIDE ServiceProviderHomeScreen's function body, which meant React saw
// a brand-new component type on every parent re-render (this screen uses
// a realtime subscription, so that's often) and unmounted/remounted the
// whole photo row every time, re-fetching every signed URL again even
// when that specific request's photos hadn't changed at all.
function RequestPhotos({ paths }) {
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    let active = true;
    (async () => {
      const results = await Promise.all((Array.isArray(paths) ? paths : []).slice(0, 5).map((path) => getRequestPhotoUrl(path).catch(() => null)));
      if (active) setUrls(results.filter(Boolean));
    })();
    return () => { active = false; };
  }, [paths]);
  if (!urls.length) return null;
  return (
    <View style={styles.photoRow}>
      {urls.map((url) => <Image key={url} source={{ uri: url }} style={styles.photoThumb} />)}
    </View>
  );
}

export default function ServiceProviderHomeScreen({ navigation }) {
  const { merchantId, stores } = useAppState();
  const myStore = stores.find((s) => s.id === merchantId);
  const showToast = useToast();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [locationState, setLocationState] = useState('loading');
  const [myLocation, setMyLocation] = useState(null);
  const [locationLabel, setLocationLabel] = useState('Finding your location...');
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const unsub = subscribeToNotifications((list) => setUnreadCount(list.filter((n) => !n.read).length));
    return unsub;
  }, []);

  const [viewingRequest, setViewingRequest] = useState(null); // the "View Request" detail modal, opened first
  const [quoteTarget, setQuoteTarget] = useState(null); // the actual quote-form modal, opened from within the detail view
  const [quotePrice, setQuotePrice] = useState('');
  const [quoteMessage, setQuoteMessage] = useState('');
  const [quoteError, setQuoteError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!myStore?.cat || !merchantId || !myLocation) {
      if (!myLocation) setRequests([]);
      return undefined;
    }
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeToNearbyRequests(myStore.cat, myLocation.lat, myLocation.lng, merchantId, (list) => {
      setRequests(list);
      setLoading(false);
    }, (msg) => {
      setLoadError(msg);
      setLoading(false);
    });
    return unsub;
  }, [myStore?.cat, merchantId, myLocation, retryKey]);

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationState('denied');
        setLocationLabel('Tap to enable location');
        setLoading(false);
        return;
      }
      try {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
        setMyLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocationState('granted');
        const readableAddress = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
        setLocationLabel(readableAddress || 'Current location');
      } catch {
        setLocationState('denied');
        setLocationLabel('Could not get your location');
        setLoading(false);
      }
    })();
  }, []);

  const requestLocationAgain = async () => {
    setLocationState('loading');
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status === 'granted') {
      try {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
        setMyLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocationState('granted');
        const readableAddress = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
        setLocationLabel(readableAddress || 'Current location');
      } catch {
        setLocationState('denied');
        setLocationLabel('Could not get your location');
        setLoading(false);
      }
    } else {
      setLocationState('denied');
      setLoading(false);
    }
  };

  const withDistance = requests.map((r) => {
    const d = myLocation && r.lat != null && r.lng != null ? distanceKm(myLocation.lat, myLocation.lng, r.lat, r.lng) : null;
    return { ...r, distanceKm: d };
  }).sort((a, b) => {
    if (a.distanceKm == null) return 1;
    if (b.distanceKm == null) return -1;
    return a.distanceKm - b.distanceKm;
  });

  const viewRequest = (request) => {
    setViewingRequest(request);
  };

  const openQuote = (request) => {
    setViewingRequest(null); // close the detail view, open the quote form
    setQuoteTarget(request);
    setQuotePrice('');
    setQuoteMessage('');
    setQuoteError(null);
  };

  // Errors are shown INSIDE the modal (quoteError), not just via toast.
  // Reason: on web, react-native's <Modal> portals its content straight to
  // document.body with a high z-index, so it renders on top of the Toast
  // (which is just a normal sibling in the tree, mounted once at the app
  // root). Since this modal stays open on failure, a toast-only error was
  // firing invisibly behind it - the button would flip back to "Send Quote"
  // with no visible feedback at all. Toast is kept for the success case,
  // since the modal closes then and the toast is on top of whatever's left.
  const submitQuote = async () => {
    setQuoteError(null);
    const numericPrice = Number(quotePrice);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) { setQuoteError('Enter a valid price greater than ₹0'); return; }
    if (quoteMessage.length > 1000) { setQuoteError('Message is too long'); return; }
    setSubmitting(true);
    try {
      await sendQuote(quoteTarget.id, merchantId, numericPrice, quoteMessage.trim());
      showToast('Quote sent ✓');
      setQuoteTarget(null);
    } catch (err) {
      setQuoteError(err.message || 'Could not send quote');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <TouchableOpacity
            style={styles.locationRow}
            onPress={locationState === 'denied' ? requestLocationAgain : undefined}
          >
            <View style={styles.pinWrap}>
              {locationState === 'loading'
                ? <ActivityIndicator size="small" color={colors.green} />
                : <PinIcon size={15} color={colors.green} />}
            </View>
            <View>
              <Text style={styles.locLabel}>Showing requests near</Text>
              <Text style={styles.locValue}>{locationLabel}</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.bellBtn}
            onPress={() => navigation.navigate('Notifications')}
            accessibilityLabel="Notifications"
            accessibilityRole="button"
          >
            <BellIcon size={19} color={colors.black} />
            {unreadCount > 0 && <View style={styles.bellBadge} />}
          </TouchableOpacity>
        </View>
        <Text style={styles.title}>Nearby Requests</Text>
        <View style={styles.catBadge}>
          <Text style={styles.catBadgeText}>{myStore?.catLabel || 'Your category'}</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingWrap}><ActivityIndicator color={colors.teal} /></View>
      ) : loadError ? (
        <View style={styles.errorWrap}>
          <Text style={styles.errorText}>{loadError}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => setRetryKey((k) => k + 1)}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={withDistance}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: 18, paddingBottom: 24 }}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>No open requests in your category right now. New ones will show up here as customers post them.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.reqCard} activeOpacity={0.85} onPress={() => viewRequest(item)}>
              <View style={styles.reqTop}>
                <Text style={styles.customerName}>{item.customerFirstName || 'Customer'}</Text>
                <View style={styles.metaRow}>
                  <View style={styles.metaPill}>
                    <PinIcon size={10} color={colors.grey} />
                    <Text style={styles.metaText}>
                      {item.distanceKm != null ? formatDistance(item.distanceKm) : 'Nearby'}
                    </Text>
                  </View>
                  <View style={styles.metaPill}>
                    <ClockIcon size={10} color={colors.grey} />
                    <Text style={styles.metaText}>{formatTimeAgo(item.createdAt) || 'Recently'}</Text>
                  </View>
                </View>
              </View>
              <Text style={styles.reqDesc} numberOfLines={2}>{item.description}</Text>
              <RequestPhotos paths={item.photoPaths} />
              <View style={styles.reqBottom}>
                <View style={styles.quoteBtn}>
                  <Text style={styles.quoteBtnText}>View Request</Text>
                </View>
                <ChevronRight size={15} />
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      <Modal visible={!!viewingRequest} transparent animationType="slide">
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Request Details</Text>
            <Text style={styles.detailCustomerName}>{viewingRequest?.customerFirstName || 'Customer'}</Text>
            <View style={styles.detailMetaRow}>
              <View style={styles.metaPill}>
                <PinIcon size={11} color={colors.grey} />
                <Text style={styles.metaText}>
                  {viewingRequest?.distanceKm != null ? formatDistance(viewingRequest.distanceKm) : 'Nearby'}
                </Text>
              </View>
              <View style={styles.metaPill}>
                <ClockIcon size={11} color={colors.grey} />
                <Text style={styles.metaText}>{formatTimeAgo(viewingRequest?.createdAt) || 'Recently'}</Text>
              </View>
            </View>
            <Text style={styles.detailDesc}>{viewingRequest?.description}</Text>
            <RequestPhotos paths={viewingRequest?.photoPaths} />
            <TouchableOpacity style={styles.submitBtn} onPress={() => openQuote(viewingRequest)}>
              <HandshakeIcon size={15} color={colors.black} />
              <Text style={styles.submitBtnText}>Send Quote</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setViewingRequest(null)}>
              <Text style={styles.cancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={!!quoteTarget} transparent animationType="slide">
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Send a Quote</Text>
            <Text style={styles.sheetSub} numberOfLines={3}>{quoteTarget?.description}</Text>
            <Text style={styles.fieldLabel}>Your Price (₹)</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              placeholder="e.g. 500"
              value={quotePrice}
              onChangeText={setQuotePrice}
            />
            <Text style={styles.fieldLabel}>Message (optional)</Text>
            <TextInput
              style={styles.textArea}
              multiline
              numberOfLines={3}
              placeholder="When can you do this, anything the customer should know..."
              value={quoteMessage}
              onChangeText={setQuoteMessage}
            />
            {quoteError ? <Text style={styles.quoteErrorText}>{quoteError}</Text> : null}
            <TouchableOpacity style={styles.submitBtn} onPress={submitQuote} disabled={submitting}>
              <Text style={styles.submitBtnText}>{submitting ? 'Sending...' : 'Send Quote'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setQuoteTarget(null)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ServiceProviderBottomNav active="home" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { backgroundColor: colors.white, padding: 18, paddingTop: 50, borderBottomWidth: 1, borderBottomColor: colors.border },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  locationRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  bellBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.border, justifyContent: 'center', alignItems: 'center', position: 'relative' },
  bellBadge: { position: 'absolute', top: 8, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.red, borderWidth: 1.5, borderColor: colors.white },
  pinWrap: { width: 30, height: 30, borderRadius: 9, backgroundColor: colors.greenSoft, justifyContent: 'center', alignItems: 'center' },
  locLabel: { fontSize: 9.5, color: colors.grey, fontWeight: '600', textTransform: 'uppercase' },
  locValue: { fontSize: 13.5, fontWeight: '700', color: colors.black },
  title: { fontFamily: fonts.display, fontSize: 18, color: colors.black, marginBottom: 8 },
  catBadge: { backgroundColor: colors.bg, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1.5, borderColor: colors.border },
  catBadgeText: { color: colors.black, fontWeight: '700', fontSize: 11.5 },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  errorWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  errorText: { fontSize: 13.5, color: colors.grey, textAlign: 'center', lineHeight: 20, marginBottom: 18 },
  retryBtn: { backgroundColor: colors.teal, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 13 },
  retryBtnText: { fontSize: 13, fontWeight: '700', color: colors.black },
  emptyState: { padding: 40, alignItems: 'center' },
  emptyText: { color: colors.grey, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  reqCard: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 18, padding: 16, marginBottom: 12 },
  reqTop: { marginBottom: 8, gap: 6 },
  customerName: { fontSize: 13, fontWeight: '700', color: colors.black },
  metaRow: { flexDirection: 'row', gap: 8 },
  metaPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.bg, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  metaText: { fontSize: 10.5, color: colors.grey, fontWeight: '600' },
  detailCustomerName: { fontSize: 15, fontWeight: '700', color: colors.black, marginBottom: 8 },
  detailMetaRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  detailDesc: { fontSize: 14, color: colors.black, lineHeight: 21, marginBottom: 14 },
  reqDesc: { fontSize: 14, color: colors.black, lineHeight: 20, marginBottom: 10 },
  photoRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  photoThumb: { width: 56, height: 56, borderRadius: 10, backgroundColor: colors.bg },
  reqBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quoteBtn: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: colors.teal, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12 },
  quoteBtnText: { fontSize: 12.5, fontWeight: '700', color: colors.black },
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(10,12,14,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22 },
  sheetTitle: { fontFamily: fonts.display, fontSize: 15, fontWeight: '700', marginBottom: 6 },
  sheetSub: { fontSize: 12.5, color: colors.grey, marginBottom: 16, lineHeight: 18 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginBottom: 8 },
  input: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: 12, padding: 12, fontSize: 14, marginBottom: 14 },
  textArea: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: 12, padding: 12, fontSize: 13, minHeight: 80, textAlignVertical: 'top', marginBottom: 16 },
  submitBtn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 8 },
  submitBtnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 14 },
  cancelText: { textAlign: 'center', color: colors.grey, fontSize: 12.5, fontWeight: '700', padding: 4 },
  quoteErrorText: { color: '#D14343', fontSize: 12.5, fontWeight: '600', marginBottom: 10, textAlign: 'center' },
});
