import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Linking, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { ChevronLeft } from '../../components/Icon';

const FAQS = [
  { q: 'How do I request a service?', a: "Go to the Services tab on Home, pick a category (or tap Post a Request), describe what you need, and submit. Nearby verified providers will send you quotes." },
  { q: 'How do I know a provider is trustworthy?', a: 'Every provider on Atpeek goes through a real verification check before they can quote on any request. Look for the verified badge on their profile.' },
  { q: "Why can't I buy from a Goods shop yet?", a: "Atpeek is currently focused on launching Services first. Goods is coming soon and is locked until that launch." },
  { q: 'How do I cancel or change a request?', a: "Once you've posted a request, open My Requests to see its status. If you've already accepted a quote, contact the provider directly to reschedule or cancel." },
  { q: 'Is there a fee to post a request?', a: 'No - posting a request and receiving quotes is free. You only pay the provider directly for the work agreed.' },
];

export default function HelpSupportScreen({ navigation }) {
  const [openIdx, setOpenIdx] = useState(null);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityLabel="Go back" accessibilityRole="button"><ChevronLeft /></TouchableOpacity>
        <Text style={styles.title}>Help &amp; Support</Text>
        <View style={{ width: 17 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 40 }}>
        <Text style={styles.sectionLabel}>Frequently Asked Questions</Text>
        {FAQS.map((item, i) => (
          <TouchableOpacity key={i} style={styles.faqCard} onPress={() => setOpenIdx(openIdx === i ? null : i)}>
            <Text style={styles.faqQ}>{item.q}</Text>
            {openIdx === i && <Text style={styles.faqA}>{item.a}</Text>}
          </TouchableOpacity>
        ))}

        <Text style={[styles.sectionLabel, { marginTop: 24 }]}>Still need help?</Text>
        <TouchableOpacity style={styles.contactCard} onPress={() => Linking.openURL('mailto:info@atpeek.com')}>
          <Text style={styles.contactLabel}>Email us</Text>
          <Text style={styles.contactValue}>info@atpeek.com</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, paddingTop: 50, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { fontFamily: fonts.display, fontSize: 16, color: colors.black },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginBottom: 12 },
  faqCard: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, padding: 14, marginBottom: 10 },
  faqQ: { fontSize: 13.5, fontWeight: '700', color: colors.black },
  faqA: { fontSize: 12.5, color: colors.grey, marginTop: 8, lineHeight: 19 },
  contactCard: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, padding: 16 },
  contactLabel: { fontSize: 11, color: colors.grey, fontWeight: '700', textTransform: 'uppercase', marginBottom: 4 },
  contactValue: { fontSize: 14, fontWeight: '700', color: colors.tealDeep },
});
