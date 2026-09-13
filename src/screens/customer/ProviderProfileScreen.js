import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, StyleSheet, Image } from 'react-native';
import { colors, fonts } from '../../theme';
import { ChevronLeft, StoreIcon, StarIcon, CheckDocIcon, ClockIcon } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { subscribeToServices, subscribeToProviderReviews, getPublicServiceProvider, getWorkPhotoUrl, translateError } from '../../supabase/data';

// Module-scope for the same reason RequestPhotos is elsewhere in this
// codebase - defining this inside the screen's function body would make
// React treat it as a new component type on every re-render and remount
// the whole gallery, re-fetching every signed URL again unnecessarily.
function WorkPhotos({ paths }) {
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    let active = true;
    (async () => {
      const results = await Promise.all((Array.isArray(paths) ? paths : []).slice(0, 10).map((path) => getWorkPhotoUrl(path).catch(() => null)));
      if (active) setUrls(results.filter(Boolean));
    })();
    return () => { active = false; };
  }, [paths]);
  if (!urls.length) return null;
  return (
    <View style={styles.workPhotoGrid}>
      {urls.map((url) => <Image key={url} source={{ uri: url }} style={styles.workPhoto} />)}
    </View>
  );
}

export default function ProviderProfileScreen({ navigation, route }) {
  const { providerId, category, hideRequestCta } = route.params;
  const [provider, setProvider] = useState(null);
  const [providerError, setProviderError] = useState(null);
  const showToast = useToast();

  const [services, setServices] = useState([]);
  const [servicesError, setServicesError] = useState(null);
  const [reviewData, setReviewData] = useState({ reviews: [], avgRating: 0, count: 0 });
  const [reviewsError, setReviewsError] = useState(null);
  const [loadingServices, setLoadingServices] = useState(true);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setProviderError(null);
    getPublicServiceProvider(providerId)
      .then((data) => { if (active) setProvider(data); })
      .catch((err) => { if (active) setProviderError(translateError(err.message) || 'Could not load this profile.'); });
    return () => { active = false; };
  }, [providerId, retryKey]);

  useEffect(() => {
    setServicesError(null);
    const unsub = subscribeToServices(providerId, (list) => {
      setServices(list.filter((service) => service.isAvailable !== false));
      setLoadingServices(false);
    }, (msg) => { setServicesError(msg); setLoadingServices(false); });
    return unsub;
  }, [providerId, retryKey]);

  useEffect(() => {
    setReviewsError(null);
    const unsub = subscribeToProviderReviews(providerId, setReviewData, setReviewsError);
    return unsub;
  }, [providerId, retryKey]);

  const requestService = () => navigation.navigate('PostRequest', { category });
  const chatComingSoon = () => showToast('Chat is not available yet - use Request Service to reach this provider');

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} accessibilityLabel="Go back" accessibilityRole="button">
          <ChevronLeft size={17} color={colors.white} />
        </TouchableOpacity>
        <View style={styles.avatar}><StoreIcon size={30} color={colors.black} /></View>
        <View style={styles.nameRow}>
          <Text style={styles.name}>{provider?.name || 'Provider'}</Text>
          {provider?.verificationStatus === 'verified' && (
            <View style={styles.verifiedBadge}>
              <CheckDocIcon size={12} color={colors.green} />
              <Text style={styles.verifiedText}>Verified</Text>
            </View>
          )}
        </View>
        <View style={styles.metaRow}>
          {reviewData.count > 0 ? (
            <View style={styles.metaItem}>
              <StarIcon size={13} color={colors.gold} filled />
              <Text style={styles.metaTextLight}>{reviewData.avgRating.toFixed(1)} ({reviewData.count} reviews)</Text>
            </View>
          ) : (
            <Text style={styles.metaTextLight}>No reviews yet</Text>
          )}
        </View>
      </View>

      {providerError && (
        <View style={styles.topErrorBanner}>
          <Text style={styles.topErrorText}>{providerError}</Text>
          <TouchableOpacity onPress={() => setRetryKey((k) => k + 1)}>
            <Text style={styles.topErrorRetry}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>About</Text>
        <Text style={styles.sectionBody}>
          {provider?.aboutText || "This provider hasn't added a description yet."}
        </Text>
      </View>

      {!!provider?.workPhotoPaths?.length && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Work Photos</Text>
          <WorkPhotos paths={provider.workPhotoPaths} />
        </View>
      )}

      <View style={styles.infoGrid}>
        <View style={styles.infoBox}>
          <Text style={styles.infoLabel}>Experience</Text>
          <Text style={styles.infoValue}>{provider?.experienceYears ? `${provider.experienceYears} yrs` : '—'}</Text>
        </View>
        <View style={styles.infoBox}>
          <Text style={styles.infoLabel}>Working Hours</Text>
          <Text style={styles.infoValue}>{provider?.workingHours || '—'}</Text>
        </View>
        <View style={styles.infoBox}>
          <Text style={styles.infoLabel}>Service Area</Text>
          <Text style={styles.infoValue}>{provider?.address || '—'}</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Services &amp; Pricing</Text>
        {loadingServices ? (
          <ActivityIndicator color={colors.teal} style={{ marginTop: 10 }} />
        ) : servicesError ? (
          <View style={styles.sectionErrorRow}>
            <Text style={styles.emptyText}>{servicesError}</Text>
            <TouchableOpacity onPress={() => setRetryKey((k) => k + 1)}><Text style={styles.sectionRetryText}>Retry</Text></TouchableOpacity>
          </View>
        ) : services.length === 0 ? (
          <Text style={styles.emptyText}>No services listed yet.</Text>
        ) : (
          services.map((s) => (
            <View key={s.id} style={styles.serviceRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.serviceName}>{s.name}</Text>
                {!!s.description && <Text style={styles.serviceDesc}>{s.description}</Text>}
              </View>
              <Text style={styles.servicePrice}>₹{s.price}{s.pricingType === 'per_hour' ? '/hr' : ''}</Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Reviews</Text>
        {reviewsError ? (
          <View style={styles.sectionErrorRow}>
            <Text style={styles.emptyText}>{reviewsError}</Text>
            <TouchableOpacity onPress={() => setRetryKey((k) => k + 1)}><Text style={styles.sectionRetryText}>Retry</Text></TouchableOpacity>
          </View>
        ) : reviewData.reviews.length === 0 ? (
          <Text style={styles.emptyText}>No reviews yet - be the first to work with this provider and leave one.</Text>
        ) : (
          reviewData.reviews.map((r) => (
            <View key={r.id} style={styles.reviewCard}>
              <View style={styles.reviewStars}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <StarIcon key={n} size={12} color={n <= r.rating ? colors.gold : colors.border} filled={n <= r.rating} />
                ))}
              </View>
              {!!r.comment && <Text style={styles.reviewComment}>{r.comment}</Text>}
            </View>
          ))
        )}
      </View>

      <View style={{ height: 100 }} />

      {!hideRequestCta && (
        <View style={styles.ctaBar}>
          <TouchableOpacity style={styles.chatBtn} onPress={chatComingSoon}>
            <Text style={styles.chatBtnText}>Chat</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.requestBtn} onPress={requestService}>
            <Text style={styles.requestBtnText}>Request Service</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { backgroundColor: colors.tealDeep, paddingTop: 50, paddingBottom: 26, paddingHorizontal: 20, alignItems: 'center' },
  backBtn: { position: 'absolute', top: 46, left: 18, width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.18)', justifyContent: 'center', alignItems: 'center' },
  avatar: { width: 70, height: 70, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.85)', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontFamily: fonts.display, fontSize: 19, color: colors.white },
  verifiedBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(255,255,255,0.9)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  verifiedText: { fontSize: 9.5, fontWeight: '700', color: colors.green },
  metaRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaTextLight: { fontSize: 12, color: 'rgba(255,255,255,0.85)', fontWeight: '600' },
  section: { backgroundColor: colors.white, margin: 14, marginBottom: 0, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { fontFamily: fonts.display, fontSize: 14.5, color: colors.black, marginBottom: 10 },
  sectionBody: { fontSize: 13, color: colors.grey, lineHeight: 19 },
  emptyText: { fontSize: 12.5, color: colors.grey, fontStyle: 'italic' },
  topErrorBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.goldSoft, margin: 14, marginBottom: 0, padding: 14, borderRadius: 14 },
  topErrorText: { flex: 1, fontSize: 12.5, color: colors.gold, marginRight: 10 },
  topErrorRetry: { fontSize: 12.5, fontWeight: '700', color: colors.gold, textDecorationLine: 'underline' },
  sectionErrorRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionRetryText: { fontSize: 12, fontWeight: '700', color: colors.tealDeep },
  infoGrid: { flexDirection: 'row', margin: 14, marginTop: 14, marginBottom: 0, gap: 10 },
  infoBox: { flex: 1, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 12, alignItems: 'center' },
  infoLabel: { fontSize: 9.5, color: colors.grey, fontWeight: '700', textTransform: 'uppercase', marginBottom: 5, textAlign: 'center' },
  infoValue: { fontSize: 12.5, fontWeight: '700', color: colors.black, textAlign: 'center' },
  serviceRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.bg },
  workPhotoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  workPhoto: { width: 90, height: 90, borderRadius: 12, backgroundColor: colors.bg },
  serviceName: { fontSize: 13, fontWeight: '700', color: colors.black },
  serviceDesc: { fontSize: 11.5, color: colors.grey, marginTop: 2 },
  servicePrice: { fontSize: 13.5, fontWeight: '700', color: colors.black },
  reviewCard: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.bg },
  reviewStars: { flexDirection: 'row', gap: 2, marginBottom: 5 },
  reviewComment: { fontSize: 12.5, color: colors.black, lineHeight: 18 },
  ctaBar: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', gap: 10, padding: 16, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.border },
  chatBtn: { flex: 1, borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  chatBtnText: { fontSize: 13.5, fontWeight: '700', color: colors.black },
  requestBtn: { flex: 2, backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  requestBtnText: { fontFamily: fonts.display, fontSize: 13.5, fontWeight: '700', color: colors.black },
});
