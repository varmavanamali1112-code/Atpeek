import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, ActivityIndicator, StyleSheet, Modal, Image, ScrollView } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { colors, fonts } from '../../theme';
import { ChevronLeft, HandshakeIcon, StarIcon, CheckDocIcon } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import BookingTracker from '../../components/BookingTracker';
import { subscribeToCustomerRequests, subscribeToQuotesForRequest, respondToQuote, submitReview, cancelServiceBooking, createDispute, uploadDisputePhoto } from '../../supabase/data';

const DISPUTE_REASONS = [
  { key: 'not_completed', label: 'Service not completed' },
  { key: 'quality_issue', label: 'Quality issue' },
  { key: 'provider_issue', label: 'Provider issue' },
  { key: 'incorrect_completion', label: 'Incorrect completion' },
  { key: 'quote_mismatch', label: 'Quote/service mismatch' },
  { key: 'other', label: 'Other' },
];

const statusLabel = {
  open: { text: 'Waiting for quotes', color: colors.grey, bg: colors.bg },
  quoted: { text: 'Quotes received', color: colors.teal, bg: 'rgba(38,213,205,0.12)' },
  booked: { text: 'Booking confirmed', color: colors.green, bg: colors.greenSoft },
  completed: { text: 'Service completed', color: colors.green, bg: colors.greenSoft },
  cancelled: { text: 'Cancelled', color: colors.red, bg: colors.redSoft },
  disputed: { text: 'Disputed', color: colors.gold, bg: colors.goldSoft },
  closed: { text: 'Closed', color: colors.grey, bg: colors.bg },
};

function ReviewForm({ requestId, providerId, onDone }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const showToast = useToast();

  const submit = async () => {
    if (rating === 0) { showToast('Tap a star to rate this provider'); return; }
    setSubmitting(true);
    try {
      await submitReview(requestId, providerId, rating, comment.trim());
      showToast('Thanks for your review ✓');
      onDone();
    } catch (err) {
      showToast(err.message || 'Could not submit your review');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.reviewForm}>
      <Text style={styles.reviewFormLabel}>Rate this provider</Text>
      <View style={styles.starRow}>
        {[1, 2, 3, 4, 5].map((n) => (
          <TouchableOpacity key={n} onPress={() => setRating(n)}>
            <StarIcon size={26} color={n <= rating ? colors.gold : colors.border} filled={n <= rating} />
          </TouchableOpacity>
        ))}
      </View>
      <TextInput
        style={styles.reviewInput}
        placeholder="Add a comment (optional)"
        value={comment}
        onChangeText={setComment}
        multiline
      />
      <TouchableOpacity style={styles.reviewSubmitBtn} onPress={submit} disabled={submitting}>
        <Text style={styles.reviewSubmitBtnText}>{submitting ? 'Submitting...' : 'Submit Review'}</Text>
      </TouchableOpacity>
    </View>
  );
}

function RequestCard({ request, navigation }) {
  const [expanded, setExpanded] = useState(false);
  const [quotes, setQuotes] = useState([]);
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [quotesError, setQuotesError] = useState(null);
  const [quotesRetryKey, setQuotesRetryKey] = useState(0);
  const [reviewingQuoteId, setReviewingQuoteId] = useState(null);
  const [reviewedQuoteIds, setReviewedQuoteIds] = useState(new Set());
  const showToast = useToast();

  useEffect(() => {
    if (!expanded) return undefined;
    setLoadingQuotes(true);
    setQuotesError(null);
    const unsub = subscribeToQuotesForRequest(request.id, (list) => {
      setQuotes(list);
      setLoadingQuotes(false);
    }, (msg) => { setQuotesError(msg); setLoadingQuotes(false); });
    return unsub;
  }, [expanded, request.id, quotesRetryKey]);

  const [respondingId, setRespondingId] = useState(null);
  const [cancellingQuoteId, setCancellingQuoteId] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [disputingQuoteId, setDisputingQuoteId] = useState(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeDescription, setDisputeDescription] = useState('');
  const [disputePhotos, setDisputePhotos] = useState([]);
  const [uploadingDisputePhoto, setUploadingDisputePhoto] = useState(false);
  const [submittingDispute, setSubmittingDispute] = useState(false);

  const accept = async (quoteId) => {
    if (respondingId) return;
    setRespondingId(quoteId);
    try {
      await respondToQuote(quoteId, 'accepted');
      showToast('Quote accepted ✓');
    } catch (err) {
      showToast(err.message || 'Could not accept this quote');
    } finally {
      setRespondingId(null);
    }
  };

  const cancel = (quoteId) => {
    setCancellingQuoteId(quoteId);
    setCancelReason('');
  };

  const confirmCancel = async () => {
    const trimmed = cancelReason.trim();
    if (!trimmed) { showToast('Please enter a reason for cancelling'); return; }
    if (trimmed.length > 500) { showToast('Reason is too long'); return; }
    setCancelling(true);
    try {
      await cancelServiceBooking(cancellingQuoteId, trimmed);
      showToast('Booking cancelled');
      setCancellingQuoteId(null);
    } catch (err) {
      showToast(err.message || 'Could not cancel this booking');
    } finally {
      setCancelling(false);
    }
  };

  const openDispute = (quoteId) => {
    setDisputingQuoteId(quoteId);
    setDisputeReason('');
    setDisputeDescription('');
    setDisputePhotos([]);
  };

  const pickDisputePhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { showToast('Photo library permission denied'); return; }
    if (disputePhotos.length >= 5) { showToast('Maximum 5 photos allowed'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7 });
    if (result.canceled) return;
    setUploadingDisputePhoto(true);
    try {
      const path = await uploadDisputePhoto(result.assets[0].uri);
      setDisputePhotos((prev) => [...prev, path]);
    } catch (err) {
      showToast(err.message || 'Could not upload photo');
    } finally {
      setUploadingDisputePhoto(false);
    }
  };

  const submitDispute = async () => {
    if (!disputeReason) { showToast('Please select a reason'); return; }
    if (!disputeDescription.trim()) { showToast('Please describe the problem'); return; }
    setSubmittingDispute(true);
    try {
      await createDispute(disputingQuoteId, disputeReason, disputeDescription.trim(), disputePhotos);
      showToast('Reported — our team will review this');
      setDisputingQuoteId(null);
    } catch (err) {
      showToast(err.message || 'Could not submit your report');
    } finally {
      setSubmittingDispute(false);
    }
  };

  const reject = async (quoteId) => {
    if (respondingId) return;
    setRespondingId(quoteId);
    try {
      await respondToQuote(quoteId, 'rejected');
      showToast('Quote declined');
    } catch (err) {
      showToast(err.message || 'Could not decline this quote');
    } finally {
      setRespondingId(null);
    }
  };

  const st = statusLabel[request.status] || statusLabel.open;

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.9} onPress={() => setExpanded((e) => !e)}>
      <View style={styles.cardTop}>
        <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
          <Text style={[styles.statusText, { color: st.color }]}>{st.text}</Text>
        </View>
      </View>
      <Text style={styles.desc} numberOfLines={expanded ? undefined : 2}>{request.description}</Text>

      {expanded && (
        <View style={styles.quotesWrap}>
          {loadingQuotes ? (
            <ActivityIndicator size="small" color={colors.teal} style={{ marginTop: 12 }} />
          ) : quotesError ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.emptyQuotes}>{quotesError}</Text>
              <TouchableOpacity onPress={(e) => { e.stopPropagation(); setQuotesRetryKey((k) => k + 1); }}>
                <Text style={styles.rateBtnText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : quotes.length === 0 ? (
            <Text style={styles.emptyQuotes}>No quotes yet - nearby providers have been notified.</Text>
          ) : (
            <>
              {quotes.filter((q) => q.status === 'pending').length > 1 && (
                <TouchableOpacity
                  style={styles.compareBtn}
                  onPress={(e) => { e.stopPropagation(); navigation.navigate('CompareQuotes', { requestId: request.id }); }}
                >
                  <Text style={styles.compareBtnText}>Compare all {quotes.length} quotes side by side →</Text>
                </TouchableOpacity>
              )}
              {quotes.map((q) => (
              <View key={q.id} style={styles.quoteRow}>
                <View style={{ flex: 1 }}>
                  <View style={styles.providerRow}>
                    <Text style={styles.providerName}>{q.providerName || 'Service Provider'}</Text>
                    <TouchableOpacity onPress={() => navigation.navigate('ProviderProfile', { providerId: q.providerId, category: q.providerCatLabel, hideRequestCta: true })}>
                      <Text style={styles.viewProfileLink}>View Profile</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.quotePrice}>₹{q.price}</Text>
                  {!!q.message && <Text style={styles.quoteMessage}>"{q.message}"</Text>}
                  {q.status === 'accepted' && (
                    <>
                      <BookingTracker stage={q.bookingStatus} />
                      <Text style={styles.agreedAmount}>Agreed service amount: ₹{Number(q.price || 0).toLocaleString('en-IN')}</Text>
                      {(!!q.providerPhone || !!q.providerAddress) && (
                        <View style={styles.contactBox}>
                          <Text style={styles.contactBoxTitle}>Provider's Contact Details</Text>
                          {!!q.providerPhone && <Text style={styles.contactLine}>📞 {q.providerPhone}</Text>}
                          {!!q.providerAddress && <Text style={styles.contactLine}>📍 {q.providerAddress}</Text>}
                        </View>
                      )}
                    </>
                  )}
                  {q.status === 'accepted' && reviewingQuoteId === q.id && (
                    <ReviewForm
                      requestId={request.id}
                      providerId={q.providerId}
                      onDone={() => {
                        setReviewingQuoteId(null);
                        setReviewedQuoteIds((prev) => new Set(prev).add(q.id));
                      }}
                    />
                  )}
                </View>
                {q.status === 'pending' ? (
                  <View style={styles.quoteActions}>
                    <TouchableOpacity style={[styles.acceptBtn, respondingId && { opacity: 0.6 }]} onPress={() => accept(q.id)} disabled={!!respondingId}>
                      <HandshakeIcon size={13} color={colors.black} />
                      <Text style={styles.acceptBtnText}>{respondingId === q.id ? 'Accepting...' : 'Accept'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.rejectBtn, respondingId && { opacity: 0.6 }]} onPress={() => reject(q.id)} disabled={!!respondingId}>
                      <Text style={styles.rejectBtnText}>{respondingId === q.id ? 'Declining...' : 'Decline'}</Text>
                    </TouchableOpacity>
                  </View>
                ) : q.status === 'accepted' && q.bookingStatus !== 'completed' && q.bookingStatus !== 'cancelled' && q.bookingStatus !== 'disputed' ? (
                  <>
                    <TouchableOpacity style={styles.cancelBtn} onPress={() => cancel(q.id)}>
                      <Text style={styles.cancelBtnText}>Cancel Booking</Text>
                    </TouchableOpacity>
                    {q.bookingStatus === 'in_progress' && (
                      <TouchableOpacity onPress={() => openDispute(q.id)}>
                        <Text style={styles.disputeLink}>Report a Problem</Text>
                      </TouchableOpacity>
                    )}
                  </>
                ) : q.status === 'accepted' && q.bookingStatus === 'completed' && !reviewedQuoteIds.has(q.id) && reviewingQuoteId !== q.id ? (
                  <>
                    <TouchableOpacity style={styles.rateBtn} onPress={(e) => { e.stopPropagation(); setReviewingQuoteId(q.id); }}>
                      <Text style={styles.rateBtnText}>Rate &amp; Review</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => openDispute(q.id)}>
                      <Text style={styles.disputeLink}>Report a Problem</Text>
                    </TouchableOpacity>
                  </>
                ) : q.status === 'accepted' && q.bookingStatus === 'disputed' ? (
                  <Text style={styles.disputeFiledText}>Problem reported — under review</Text>
                ) : q.status === 'accepted' && q.bookingStatus === 'completed' && reviewedQuoteIds.has(q.id) ? (
                  <Text style={[styles.quoteStatusDone, { color: colors.teal }]}>Reviewed ✓</Text>
                ) : q.status !== 'accepted' ? (
                  <Text style={[styles.quoteStatusDone, { color: colors.grey }]}>Declined</Text>
                ) : null}
              </View>
            ))}
            </>
          )}
        </View>
      )}

      <Modal visible={!!cancellingQuoteId} transparent animationType="slide">
        <View style={styles.cancelOverlay}>
          <View style={styles.cancelSheet}>
            <Text style={styles.cancelTitle}>Cancel this booking?</Text>
            <Text style={styles.cancelSub}>This notifies the provider and ends the booking. Please tell us why.</Text>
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

      <Modal visible={!!disputingQuoteId} transparent animationType="slide">
        <View style={styles.cancelOverlay}>
          <ScrollView style={styles.cancelSheet} contentContainerStyle={{ paddingBottom: 10 }}>
            <Text style={styles.cancelTitle}>Report a Problem</Text>
            <Text style={styles.cancelSub}>Tell us what went wrong. Our team will review this.</Text>
            <Text style={styles.disputeFieldLabel}>What's the issue?</Text>
            <View style={styles.disputeReasonGrid}>
              {DISPUTE_REASONS.map((r) => (
                <TouchableOpacity
                  key={r.key}
                  style={[styles.disputeReasonPill, disputeReason === r.key && styles.disputeReasonPillOn]}
                  onPress={() => setDisputeReason(r.key)}
                >
                  <Text style={[styles.disputeReasonText, disputeReason === r.key && styles.disputeReasonTextOn]}>{r.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.disputeFieldLabel}>Describe what happened</Text>
            <TextInput
              style={styles.cancelInput}
              placeholder="Please describe the problem (required)"
              value={disputeDescription}
              onChangeText={setDisputeDescription}
              multiline
              numberOfLines={4}
            />
            <Text style={styles.disputeFieldLabel}>Photos (optional)</Text>
            <View style={styles.disputePhotoRow}>
              {disputePhotos.map((path) => (
                <View key={path} style={styles.disputePhotoThumb}><CheckDocIcon size={20} color={colors.teal} /></View>
              ))}
              {disputePhotos.length < 5 && (
                <TouchableOpacity style={styles.disputeAddPhoto} onPress={pickDisputePhoto} disabled={uploadingDisputePhoto}>
                  <Text style={styles.disputeAddPhotoText}>{uploadingDisputePhoto ? '...' : '+ Add'}</Text>
                </TouchableOpacity>
              )}
            </View>
            <TouchableOpacity style={[styles.cancelConfirmBtn, { backgroundColor: colors.teal }, submittingDispute && { opacity: 0.6 }]} onPress={submitDispute} disabled={submittingDispute}>
              <Text style={[styles.cancelConfirmBtnText, { color: colors.black }]}>{submittingDispute ? 'Submitting...' : 'Submit Report'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setDisputingQuoteId(null)} disabled={submittingDispute}>
              <Text style={styles.cancelDismissText}>Cancel</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    </TouchableOpacity>
  );
}

export default function MyRequestsScreen({ navigation }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeToCustomerRequests((list) => {
      setRequests(list);
      setLoading(false);
    }, (msg) => {
      setLoadError(msg);
      setLoading(false);
    });
    return unsub;
  }, [retryKey]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityLabel="Go back" accessibilityRole="button"><ChevronLeft /></TouchableOpacity>
        <Text style={styles.title}>My Requests</Text>
        <View style={{ width: 17 }} />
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
          data={requests}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: 18, paddingBottom: 24 }}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>You haven't posted any requests yet.</Text>
            </View>
          }
          renderItem={({ item }) => <RequestCard request={item} navigation={navigation} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, paddingTop: 50, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { fontFamily: fonts.display, fontSize: 16, color: colors.black },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  errorWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  errorText: { fontSize: 13.5, color: colors.grey, textAlign: 'center', lineHeight: 20, marginBottom: 18 },
  retryBtn: { backgroundColor: colors.teal, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 13 },
  retryBtnText: { fontSize: 13, fontWeight: '700', color: colors.black },
  emptyState: { padding: 40, alignItems: 'center' },
  emptyText: { color: colors.grey, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  card: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 18, padding: 16, marginBottom: 12 },
  cardTop: { flexDirection: 'row', marginBottom: 10 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  statusText: { fontSize: 10.5, fontWeight: '700' },
  desc: { fontSize: 14, color: colors.black, lineHeight: 20 },
  quotesWrap: { marginTop: 14, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14 },
  emptyQuotes: { fontSize: 12.5, color: colors.grey, fontStyle: 'italic' },
  quoteRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.bg },
  providerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  providerName: { fontSize: 13, fontWeight: '700', color: colors.black },
  viewProfileLink: { fontSize: 11.5, fontWeight: '700', color: colors.tealDeep, textDecorationLine: 'underline' },
  quotePrice: { fontFamily: fonts.display, fontSize: 16, color: colors.black },
  quoteMessage: { fontSize: 12, color: colors.grey, marginTop: 3, fontStyle: 'italic' },
  agreedAmount: { fontSize: 11.5, color: colors.grey, fontWeight: '600', marginTop: 8 },
  contactBox: { backgroundColor: colors.bg, borderRadius: 12, padding: 12, marginTop: 10 },
  contactBoxTitle: { fontSize: 11, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', letterSpacing: 0.3, marginBottom: 4 },
  contactLine: { fontSize: 13, color: colors.black, fontWeight: '600', marginTop: 4 },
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
  disputeLink: { fontSize: 11.5, fontWeight: '700', color: colors.grey, textDecorationLine: 'underline', marginTop: 6 },
  disputeFiledText: { fontSize: 12, fontWeight: '700', color: colors.gold },
  disputeFieldLabel: { fontSize: 12, fontWeight: '700', color: colors.grey, marginTop: 14, marginBottom: 8 },
  disputeReasonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  disputeReasonPill: { borderWidth: 1.5, borderColor: colors.border, borderRadius: 100, paddingVertical: 8, paddingHorizontal: 14 },
  disputeReasonPillOn: { borderColor: colors.teal, backgroundColor: 'rgba(38,213,205,0.12)' },
  disputeReasonText: { fontSize: 12.5, color: colors.grey, fontWeight: '600' },
  disputeReasonTextOn: { color: colors.black },
  disputePhotoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  disputePhotoThumb: { width: 44, height: 44, borderRadius: 10, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  disputeAddPhoto: { width: 44, height: 44, borderRadius: 10, borderWidth: 1.5, borderColor: colors.border, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  disputeAddPhotoText: { fontSize: 10, color: colors.grey, fontWeight: '700' },
  quoteActions: { flexDirection: 'row', gap: 8 },
  acceptBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.teal, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  acceptBtnText: { fontSize: 12, fontWeight: '700', color: colors.black },
  rejectBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1.5, borderColor: colors.border },
  rejectBtnText: { fontSize: 12, fontWeight: '700', color: colors.grey },
  quoteStatusDone: { fontSize: 12, fontWeight: '700' },
  rateBtn: { borderWidth: 1.5, borderColor: colors.teal, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  rateBtnText: { fontSize: 11.5, fontWeight: '700', color: colors.tealDeep },
  acceptedActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cancelBtn: { borderWidth: 1.5, borderColor: colors.red, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  cancelBtnText: { fontSize: 11.5, fontWeight: '700', color: colors.red },
  reviewForm: { marginTop: 10, backgroundColor: colors.bg, borderRadius: 12, padding: 12 },
  reviewFormLabel: { fontSize: 11, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginBottom: 8 },
  starRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  reviewInput: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 10, padding: 10, fontSize: 12.5, minHeight: 50, textAlignVertical: 'top', marginBottom: 10 },
  reviewSubmitBtn: { backgroundColor: colors.teal, borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
  reviewSubmitBtnText: { fontSize: 12.5, fontWeight: '700', color: colors.black },
  tracker: { flexDirection: 'row', marginTop: 10, marginBottom: 4 },
  trackerStep: { flex: 1, alignItems: 'center' },
  trackerDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.border, marginBottom: 4 },
  trackerDotOn: { backgroundColor: colors.teal },
  trackerLabel: { fontSize: 8.5, color: colors.greyLight, fontWeight: '700', textAlign: 'center' },
  trackerLabelOn: { color: colors.tealDeep },
  compareBtn: { backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.teal, borderRadius: 10, padding: 10, marginBottom: 10, alignItems: 'center' },
  compareBtnText: { fontSize: 11.5, fontWeight: '700', color: colors.tealDeep },
});
