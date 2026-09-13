import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { ServiceProviderBottomNav } from '../../components/BottomNav';
import { useAppState } from '../../state/AppState';
import { fetchProviderBusinessSummary } from '../../supabase/data';

export default function ServiceBusinessScreen() {
  const { merchantId } = useAppState();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!merchantId) return undefined;
    setLoading(true);
    fetchProviderBusinessSummary(merchantId)
      .then((data) => { if (active) setSummary(data); })
      .catch(() => { if (active) setSummary(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [merchantId]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Business</Text>
        <Text style={styles.sub}>Completed service business facilitated through Atpeek</Text>
      </View>
      {loading ? (
        <View style={styles.loading}><ActivityIndicator color={colors.teal} /></View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 30 }}>
          <View style={styles.hero}>
            <Text style={styles.label}>BUSINESS GIVEN</Text>
            <Text style={styles.value}>₹{Number(summary?.business_given || 0).toLocaleString('en-IN')}</Text>
            <Text style={styles.note}>Value of accepted quotes for services you have completed.</Text>
          </View>
          <View style={styles.grid}>
            <View style={styles.card}>
              <Text style={styles.label}>COMPLETED SERVICES</Text>
              <Text style={styles.metric}>{summary?.completed_services || 0}</Text>
            </View>
            <View style={styles.card}>
              <Text style={styles.label}>AVERAGE JOB</Text>
              <Text style={styles.metric}>₹{Math.round(Number(summary?.average_job_value || 0)).toLocaleString('en-IN')}</Text>
            </View>
          </View>
          <View style={styles.info}>
            <Text style={styles.infoTitle}>How this is calculated</Text>
            <Text style={styles.infoText}>Customer accepts your quote → you complete the service → the accepted quote amount is recorded as Business Given.</Text>
            <Text style={styles.infoText}>This is not Atpeek revenue. The actual service payment remains between you and the customer.</Text>
          </View>
        </ScrollView>
      )}
      <ServiceProviderBottomNav active="business" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { backgroundColor: colors.white, padding: 20, paddingTop: 50, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { fontFamily: fonts.display, fontSize: 19, color: colors.black },
  sub: { fontSize: 12, color: colors.grey, marginTop: 3 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  hero: { backgroundColor: colors.teal, borderRadius: 20, padding: 20, marginBottom: 12 },
  label: { fontSize: 9.5, color: colors.grey, fontWeight: '800', letterSpacing: 0.5 },
  value: { fontFamily: fonts.display, fontSize: 32, color: colors.black, marginTop: 5 },
  note: { fontSize: 11.5, color: colors.black, opacity: 0.72, lineHeight: 17, marginTop: 5 },
  grid: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  card: { flex: 1, backgroundColor: colors.white, borderRadius: 16, padding: 16, borderWidth: 1.5, borderColor: colors.border },
  metric: { fontFamily: fonts.display, fontSize: 20, color: colors.black, marginTop: 6 },
  info: { backgroundColor: colors.white, borderRadius: 16, padding: 16, borderWidth: 1.5, borderColor: colors.border },
  infoTitle: { fontFamily: fonts.display, fontSize: 14, color: colors.black, marginBottom: 7 },
  infoText: { fontSize: 12, color: colors.grey, lineHeight: 18, marginBottom: 7 },
});
