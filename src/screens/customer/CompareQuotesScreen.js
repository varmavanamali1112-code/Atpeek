import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { ChevronLeft, StarIcon, CheckDocIcon, HandshakeIcon } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { fetchQuotesForComparison, respondToQuote } from '../../supabase/data';
import { distanceKm, formatDistance } from '../../utils/distance';

export default function CompareQuotesScreen({ navigation, route }) {
  const { requestId } = route.params;
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState(null);
  const showToast = useToast();

  const load = () => {
    setLoading(true);
    fetchQuotesForComparison(requestId).then((list) => {
      setQuotes(list);
      setLoading(false);
    });
  };

  useEffect(() => { load(); }, [requestId]);

  const accept = async (quoteId) => {
    if (acceptingId) return; // already accepting a quote - ignore any further taps until it resolves
    setAcceptingId(quoteId);
    try {
      await respondToQuote(quoteId, 'accepted');
      showToast('Quote accepted ✓');
      load();
    } catch (err) {
      showToast(err.message || 'Could not accept this quote');
    } finally {
      setAcceptingId(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityLabel="Go back" accessibilityRole="button"><ChevronLeft /></TouchableOpacity>
        <Text style={styles.title}>Compare Quotes</Text>
        <View style={{ width: 17 }} />
      </View>

      {loading ? (
        <View style={styles.loadingWrap}><ActivityIndicator color={colors.teal} /></View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 24 }}>
          <Text style={styles.sortNote}>Sorted lowest price first</Text>
          {quotes.map((q) => (
            <View key={q.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text style={styles.providerName}>{q.provider?.name || 'Provider'}</Text>
                    {q.provider?.verificationStatus === 'verified' && <CheckDocIcon size={13} color={colors.green} />}
                  </View>
                  <View style={styles.metaRow}>
                    {q.rating?.count > 0 ? (
                      <View style={styles.metaItem}>
                        <StarIcon size={11} color={colors.gold} filled />
                        <Text style={styles.metaText}>{q.rating.avg.toFixed(1)} ({q.rating.count})</Text>
                      </View>
                    ) : (
                      <Text style={styles.metaTextMuted}>No reviews yet</Text>
                    )}
                  </View>
                </View>
                <Text style={styles.price}>₹{q.price}</Text>
              </View>
              {!!q.message && <Text style={styles.message}>"{q.message}"</Text>}
              {q.status === 'pending' ? (
                <TouchableOpacity
                  style={[styles.acceptBtn, acceptingId && { opacity: 0.6 }]}
                  onPress={() => accept(q.id)}
                  disabled={!!acceptingId}
                >
                  <HandshakeIcon size={14} color={colors.black} />
                  <Text style={styles.acceptBtnText}>{acceptingId === q.id ? 'Accepting...' : 'Accept This Quote'}</Text>
                </TouchableOpacity>
              ) : (
                <Text style={[styles.statusText, { color: q.status === 'accepted' ? colors.tealDeep : colors.grey }]}>
                  {q.status === 'accepted' ? '✓ Accepted' : 'Declined'}
                </Text>
              )}
            </View>
          ))}
          {quotes.length === 0 && <Text style={styles.emptyText}>No quotes to compare yet.</Text>}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, paddingTop: 50, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { fontFamily: fonts.display, fontSize: 16, color: colors.black },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  sortNote: { fontSize: 11.5, color: colors.grey, marginBottom: 12, fontWeight: '600' },
  emptyText: { color: colors.grey, fontSize: 13, textAlign: 'center', marginTop: 30 },
  card: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 18, padding: 16, marginBottom: 12 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  providerName: { fontFamily: fonts.display, fontSize: 14.5, color: colors.black },
  metaRow: { flexDirection: 'row', marginTop: 4 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 11, color: colors.grey, fontWeight: '600' },
  metaTextMuted: { fontSize: 11, color: colors.greyLight },
  price: { fontFamily: fonts.display, fontSize: 19, color: colors.black },
  message: { fontSize: 12.5, color: colors.grey, fontStyle: 'italic', marginBottom: 12 },
  acceptBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, backgroundColor: colors.teal, paddingVertical: 11, borderRadius: 12 },
  acceptBtnText: { fontSize: 12.5, fontWeight: '700', color: colors.black },
  statusText: { fontSize: 12.5, fontWeight: '700' },
});
