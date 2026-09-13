import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, FlatList, ActivityIndicator, StyleSheet, Modal, TextInput } from 'react-native';
import { colors, fonts } from '../../theme';
import { ServiceProviderBottomNav } from '../../components/BottomNav';
import { useToast } from '../../components/Toast';
import BookingTracker from '../../components/BookingTracker';
import { useAppState } from '../../state/AppState';
import { subscribeToMyQuotes, nextBookingStage, updateBookingStatus, fetchProviderBusinessSummary } from '../../supabase/data';

const statusLabel = {
  pending: { text: 'Waiting on customer', color: colors.gold, bg: colors.goldSoft },
  accepted: { text: 'Accepted', color: colors.green, bg: colors.greenSoft },
  rejected: { text: 'Declined', color: colors.red, bg: colors.redSoft },
  cancelled: { text: 'Cancelled', color: colors.red, bg: colors.redSoft },
};

export default function ServiceProviderOrdersScreen() {
  const { merchantId } = useAppState();
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);
  const [business, setBusiness] = useState({ business_given: 0, completed_services: 0, average_job_value: 0 });
  const [businessError, setBusinessError] = useState(null);
  const [busyId, setBusyId] = useState(null); // quote id currently being advanced/cancelled - guards against duplicate taps per-row
  const [cancellingQuoteId, setCancellingQuoteId] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const showToast = useToast();

  useEffect(() => {
    if (!merchantId) return undefined;
    setLoadError(null);
    const unsub = subscribeToMyQuotes(merchantId, (list) => {
      setQuotes(list);
      setLoading(false);
    }, (msg) => { setLoadError(msg); setLoading(false); });
    setBusinessError(null);
    fetchProviderBusinessSummary(merchantId).then(setBusiness).catch((err) => setBusinessError(err.message || 'Could not load your business summary.'));
    return unsub;
  }, [merchantId, retryKey]);

  const advance = async (quote) => {
    const next = nextBookingStage(quote.bookingStatus);
    if (!next || busyId) return;
    setBusyId(quote.id);
    try {
      await updateBookingStatus(quote.id, next);
      if (next === 'completed') fetchProviderBusinessSummary(merchantId).then(setBusiness).catch(() => {});
    } catch (err) {
      showToast(err.message || 'Could not update booking status');
    } finally {
      setBusyId(null);
    }
  };

  const cancelBooking = (quoteId) => {
    setCancellingQuoteId(quoteId);
    setCancelReason('');
  };

  const confirmCancel = async () => {
    const trimmed = cancelReason.trim();
    if (!trimmed) { showToast('Please enter a reason for cancelling'); return; }
    if (trimmed.length > 500) { showToast('Reason is too long'); return; }
    setCancelling(true);
    try {
      await updateBookingStatus(cancellingQuoteId, 'cancelled', trimmed);
      showToast('Booking cancelled');
      setCancellingQuoteId(null);
    } catch (err) {
      showToast(err.message || 'Could not cancel booking');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Orders</Text>
        <Text style={styles.sub}>Every quote you've sent, in one place</Text>
        {businessError ? (
          <View style={styles.businessErrorCard}>
            <Text style={styles.businessErrorText}>{businessError}</Text>
            <TouchableOpacity onPress={() => setRetryKey((k) => k + 1)}><Text style={styles.businessErrorRetry}>Retry</Text></TouchableOpacity>
          </View>
        ) : (
        <View style={styles.businessCard}>
          <View style={styles.businessMetric}>
            <Text style={styles.businessLabel}>Business Given</Text>
            <Text style={styles.businessValue}>₹{Number(business.business_given || 0).toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.businessMetric}>
            <Text style={styles.businessLabel}>Completed</Text>
            <Text style={styles.businessValue}>{business.completed_services || 0}</Text>
          </View>
          <View style={styles.businessMetric}>
            <Text style={styles.businessLabel}>Avg. Job</Text>
            <Text style={styles.businessValue}>₹{Math.round(Number(business.average_job_value || 0)).toLocaleString('en-IN')}</Text>
          </View>
        </View>
        )}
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
          data={quotes}
          keyExtractor={(q) => q.id}
          contentContainerStyle={{ padding: 18, paddingBottom: 24 }}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>You haven't sent any quotes yet. Head to Home to see nearby requests.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const st = statusLabel[item.bookingStatus === 'cancelled' ? 'cancelled' : item.status] || statusLabel.pending;
            const nextStage = item.status === 'accepted' ? nextBookingStage(item.bookingStatus) : null;
            return (
              <View style={styles.card}>
                <Text style={styles.reqDesc} numberOfLines={2}>{item.request?.description || 'Request no longer available'}</Text>
                <View style={styles.bottomRow}>
                  <Text style={styles.price}>₹{item.price}</Text>
                  <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                    <Text style={[styles.statusText, { color: st.color }]}>{st.text}</Text>
                  </View>
                </View>
                {!!item.message && <Text style={styles.message}>"{item.message}"</Text>}
                {item.status === 'accepted' && (
                  <View style={styles.bookingRow}>
                    <BookingTracker
                      stage={item.bookingStatus}
                      onAdvance={nextStage ? () => advance(item) : null}
                      advancing={busyId === item.id}
                    />
                    {item.bookingStatus !== 'completed' && item.bookingStatus !== 'cancelled' && (
                      <TouchableOpacity
                        style={[styles.cancelBtn, busyId && { opacity: 0.6 }]}
                        onPress={() => cancelBooking(item.id)}
                        disabled={!!busyId}
                      >
                        <Text style={styles.cancelBtnText}>Cancel</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            );
          }}
        />
      )}

      <Modal visible={!!cancellingQuoteId} transparent animationType="slide">
        <View style={styles.cancelOverlay}>
          <View style={styles.cancelSheet}>
            <Text style={styles.cancelTitle}>Cancel this booking?</Text>
            <Text style={styles.cancelSub}>This notifies the customer and ends the booking. Please tell us why.</Text>
            <TextInput
              style={styles.cancelInput}
              placeholder="Reason for cancelling (required)"
              value={cancelReason}
              onChangeText={setCancelReason}
              multiline
              numberOfLines={3}
              autoFocus
            />
            <TouchableOpacity style={[styles.cancelConfirmBtn, cancelling && { opacity: 0.6 }]} onPress={confirmCancel} disabled={cancelling}>
              <Text style={styles.cancelConfirmBtnText}>{cancelling ? 'Cancelling...' : 'Cancel Booking'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setCancellingQuoteId(null)} disabled={cancelling}>
              <Text style={styles.cancelDismissText}>Keep Booking</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ServiceProviderBottomNav active="orders" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { backgroundColor: colors.white, padding: 20, paddingTop: 50, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { fontFamily: fonts.display, fontSize: 19, color: colors.black },
  sub: { fontSize: 12, color: colors.grey, marginTop: 2 },
  businessCard: { flexDirection: 'row', backgroundColor: colors.bg, borderRadius: 14, marginTop: 14, padding: 12, borderWidth: 1, borderColor: colors.border },
  businessMetric: { flex: 1 },
  businessLabel: { fontSize: 9.5, color: colors.grey, fontWeight: '600' },
  businessValue: { fontFamily: fonts.display, fontSize: 14, color: colors.black, marginTop: 3 },
  businessErrorCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.goldSoft, borderRadius: 14, marginTop: 14, padding: 14 },
  businessErrorText: { flex: 1, fontSize: 12, color: colors.gold, marginRight: 10 },
  businessErrorRetry: { fontSize: 12, fontWeight: '700', color: colors.gold, textDecorationLine: 'underline' },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  errorWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  errorText: { fontSize: 13.5, color: colors.grey, textAlign: 'center', lineHeight: 20, marginBottom: 18 },
  retryBtn: { backgroundColor: colors.teal, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 13 },
  retryBtnText: { fontSize: 13, fontWeight: '700', color: colors.black },
  emptyState: { padding: 40, alignItems: 'center' },
  emptyText: { color: colors.grey, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  card: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 18, padding: 16, marginBottom: 12 },
  reqDesc: { fontSize: 13.5, color: colors.black, lineHeight: 19, marginBottom: 10 },
  bottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  price: { fontFamily: fonts.display, fontSize: 16, color: colors.black },
  statusPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  statusText: { fontSize: 10.5, fontWeight: '700' },
  message: { fontSize: 11.5, color: colors.grey, marginTop: 8, fontStyle: 'italic' },
  bookingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.bg },
  bookingStage: { fontSize: 12, fontWeight: '700', color: colors.tealDeep },
  advanceBtn: { backgroundColor: colors.black, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  advanceBtnText: { fontSize: 11, fontWeight: '700', color: colors.white },
  bookingActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cancelBtn: { borderWidth: 1.5, borderColor: colors.red, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9 },
  cancelBtnText: { fontSize: 10.5, fontWeight: '700', color: colors.red },
  cancelOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  cancelSheet: { backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 22 },
  cancelTitle: { fontFamily: fonts.display, fontSize: 18, color: colors.black, marginBottom: 6 },
  cancelSub: { fontSize: 13, color: colors.grey, lineHeight: 19, marginBottom: 16 },
  cancelInput: {
    borderWidth: 1.5, borderColor: colors.border, borderRadius: 12, padding: 14,
    fontSize: 14, textAlignVertical: 'top', marginBottom: 16, minHeight: 80,
  },
  cancelConfirmBtn: { backgroundColor: colors.red, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginBottom: 10 },
  cancelConfirmBtnText: { color: '#fff', fontFamily: fonts.display, fontWeight: '700', fontSize: 14 },
  cancelDismissText: { textAlign: 'center', color: colors.grey, fontWeight: '700', fontSize: 13 },
});
