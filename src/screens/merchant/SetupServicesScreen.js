import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, fonts } from '../../theme';
import { useToast } from '../../components/Toast';
import { completeServiceProviderSetup } from '../../supabase/data';
import { useAppState } from '../../state/AppState';

export default function SetupServicesScreen({ navigation, route }) {
  const { merchantId } = route.params;
  const { stores, setCurrentMode } = useAppState();
  const myStore = stores.find((s) => s.id === merchantId);
  const showToast = useToast();

  const [services, setServices] = useState([]);
  const [form, setForm] = useState({ name: '', pricingType: 'per_project', price: '', description: '' });
  const [saving, setSaving] = useState(false);

  const expiryLabel = myStore?.subscriptionExpiresAt
    ? new Date(myStore.subscriptionExpiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

  const addToList = () => {
    if (!form.name.trim() || !form.price || !form.description.trim()) {
      showToast('Fill in the service name, price, and description');
      return;
    }
    setServices((prev) => [...prev, { ...form, price: parseFloat(form.price) }]);
    setForm({ name: '', pricingType: 'per_project', price: '', description: '' });
  };

  const removeFromList = (index) => {
    setServices((prev) => prev.filter((_, i) => i !== index));
  };

  const finishSetup = async () => {
    if (services.length === 0) {
      showToast('Add at least one service before finishing setup');
      return;
    }
    setSaving(true);
    try {
      await completeServiceProviderSetup(merchantId, services);
      setCurrentMode('merchant');
      showToast('Setup complete ✓');
      navigation.reset({ index: 0, routes: [{ name: 'ServiceProviderHome' }] });
    } catch (err) {
      showToast(err.message || 'Could not finish setup - check your connection and try again');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={[colors.teal, colors.tealDeep]} style={styles.header}>
        <Text style={styles.headerTitle}>Setup Your Services</Text>
        <View style={styles.catBadge}>
          <Text style={styles.catBadgeText}>{myStore?.catLabel || 'Loading...'}</Text>
        </View>
        <View><Text style={styles.headerSub}>Category was set by your Atpeek representative and can't be changed here.</Text></View>
        <View style={{ marginTop: 4 }}><Text style={styles.headerSub}>Membership: ₹999/year, active until {expiryLabel}.</Text></View>
      </LinearGradient>

      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 100 }}>
        <Text style={styles.sectionLabel}>Add each service you offer</Text>
        <Text style={styles.sectionCaption}>Give it a clear name, say how you charge, and describe what's included.</Text>

        {services.map((s, i) => (
          <View key={i} style={styles.serviceRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName}>{s.name}</Text>
              <Text style={styles.itemUnit}>₹{s.price} {s.pricingType === 'per_hour' ? 'per hour' : 'per project'}</Text>
              <Text style={styles.itemDesc}>{s.description}</Text>
            </View>
            <TouchableOpacity onPress={() => removeFromList(i)}>
              <Text style={styles.removeText}>Remove</Text>
            </TouchableOpacity>
          </View>
        ))}

        <View style={styles.formCard}>
          <TextInput style={styles.input} placeholder="Service name (e.g. Pipe Repair)" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} />

          <Text style={styles.inlineLabel}>How do you charge?</Text>
          <View style={styles.pricingToggleRow}>
            <TouchableOpacity
              style={[styles.pricingToggleBtn, form.pricingType === 'per_project' && styles.pricingToggleBtnActive]}
              onPress={() => setForm({ ...form, pricingType: 'per_project' })}
            >
              <Text style={[styles.pricingToggleText, form.pricingType === 'per_project' && styles.pricingToggleTextActive]}>Per Project</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.pricingToggleBtn, form.pricingType === 'per_hour' && styles.pricingToggleBtnActive]}
              onPress={() => setForm({ ...form, pricingType: 'per_hour' })}
            >
              <Text style={[styles.pricingToggleText, form.pricingType === 'per_hour' && styles.pricingToggleTextActive]}>Per Hour</Text>
            </TouchableOpacity>
          </View>

          <TextInput style={styles.input} placeholder="Price (₹)" keyboardType="numeric" value={form.price} onChangeText={(v) => setForm({ ...form, price: v })} />
          <TextInput style={[styles.input, styles.textArea]} placeholder="Detailed description of what this service includes" multiline numberOfLines={3} value={form.description} onChangeText={(v) => setForm({ ...form, description: v })} />

          <TouchableOpacity style={styles.addBtn} onPress={addToList}>
            <Text style={styles.addBtnText}>+ Add This Service</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <TouchableOpacity style={styles.finishBar} onPress={finishSetup} disabled={saving}>
        <Text style={styles.finishBarText}>{saving ? 'Setting up...' : `Finish Setup (${services.length} service${services.length !== 1 ? 's' : ''})`}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { paddingTop: 46, paddingBottom: 20, paddingHorizontal: 20 },
  headerTitle: { fontFamily: fonts.display, fontSize: 18, color: '#fff', marginBottom: 10 },
  catBadge: { backgroundColor: 'rgba(255,255,255,0.2)', alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, marginBottom: 8 },
  catBadgeText: { color: '#fff', fontWeight: '700', fontSize: 12.5 },
  headerSub: { color: 'rgba(255,255,255,0.8)', fontSize: 11, lineHeight: 16 },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: colors.black, marginTop: 8, marginBottom: 4 },
  sectionCaption: { fontSize: 11, color: colors.grey, marginBottom: 14 },
  serviceRow: { flexDirection: 'row', backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 16, padding: 14, marginBottom: 10, alignItems: 'flex-start' },
  itemName: { fontWeight: '700', fontSize: 13.5, color: colors.black },
  itemUnit: { fontSize: 11.5, color: colors.teal, fontWeight: '700', marginTop: 2 },
  itemDesc: { fontSize: 11.5, color: colors.grey, marginTop: 4, lineHeight: 16 },
  removeText: { color: '#C0392B', fontSize: 11.5, fontWeight: '700' },
  formCard: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 16, padding: 16, marginTop: 6 },
  input: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: 12, padding: 11, fontSize: 13.5, marginBottom: 12 },
  textArea: { height: 80, textAlignVertical: 'top' },
  inlineLabel: { fontSize: 9.5, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginBottom: 6 },
  pricingToggleRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  pricingToggleBtn: { flex: 1, borderWidth: 1.5, borderColor: colors.border, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  pricingToggleBtnActive: { backgroundColor: colors.teal, borderColor: colors.teal },
  pricingToggleText: { fontWeight: '700', fontSize: 12.5, color: colors.grey },
  pricingToggleTextActive: { color: '#fff' },
  addBtn: { backgroundColor: colors.black, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  finishBar: { position: 'absolute', left: 16, right: 16, bottom: 16, backgroundColor: colors.black, borderRadius: 16, padding: 16, alignItems: 'center' },
  finishBarText: { color: '#fff', fontFamily: fonts.display, fontSize: 14, fontWeight: '700' },
});
