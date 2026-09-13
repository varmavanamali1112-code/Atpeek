import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, Modal, StyleSheet, Alert,
} from 'react-native';
import { colors, fonts } from '../../theme';
import { ServiceProviderBottomNav } from '../../components/BottomNav';
import ToggleSwitch from '../../components/ToggleSwitch';
import { useToast } from '../../components/Toast';
import { useAppState } from '../../state/AppState';
import { subscribeToServices, addServiceListing, updateServiceListing, deleteServiceListing } from '../../supabase/data';

export default function MyServicesScreen() {
  const { merchantId } = useAppState();
  const showToast = useToast();
  const [services, setServices] = useState([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', pricingType: 'per_project', price: '', description: '' });
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!merchantId) return undefined;
    setLoadError(null);
    const unsubscribe = subscribeToServices(merchantId, setServices, setLoadError);
    return unsubscribe;
  }, [merchantId, retryKey]);

  const openAdd = () => {
    setEditingId(null);
    setForm({ name: '', pricingType: 'per_project', price: '', description: '' });
    setModalVisible(true);
  };

  const openEdit = (service) => {
    setEditingId(service.id);
    setForm({ name: service.name, pricingType: service.pricingType, price: String(service.price), description: service.description || '' });
    setModalVisible(true);
  };

  const save = async () => {
    if (!form.name.trim() || !form.price || !form.description.trim()) {
      showToast('Fill in the service name, price, and description');
      return;
    }
    setSaving(true);
    try {
      const payload = { name: form.name.trim(), pricingType: form.pricingType, price: parseFloat(form.price), description: form.description.trim() };
      if (editingId) {
        await updateServiceListing(merchantId, editingId, payload);
        showToast('Service updated ✓');
      } else {
        await addServiceListing(merchantId, payload);
        showToast('Service added ✓');
      }
      setModalVisible(false);
    } catch (err) {
      showToast(err.message || 'Could not save this service');
    } finally {
      setSaving(false);
    }
  };

  const toggleAvailability = async (service, value) => {
    try {
      await updateServiceListing(merchantId, service.id, { isAvailable: value });
    } catch (err) {
      showToast(err.message || 'Could not update this service');
    }
  };

  const confirmDelete = (service) => {
    Alert.alert('Remove this service?', `"${service.name}" will no longer be shown to customers.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => deleteServiceListing(merchantId, service.id).catch((err) => showToast(err.message || 'Could not remove this service')) },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Services</Text>
        <TouchableOpacity style={styles.addBtn} onPress={openAdd}>
          <Text style={styles.addBtnText}>+ Add Service</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 24 }}>
        {loadError ? (
          <View style={styles.errorWrap}>
            <Text style={styles.errorText}>{loadError}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={() => setRetryKey((k) => k + 1)}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : services.length === 0 ? (
          <Text style={styles.emptyText}>You haven't added any services yet. Tap "+ Add Service" to get started.</Text>
        ) : (
          services.map((s) => (
            <View key={s.id} style={styles.serviceCard}>
              <View style={styles.serviceCardTop}>
                <TouchableOpacity style={{ flex: 1 }} onPress={() => openEdit(s)}>
                  <Text style={styles.itemName}>{s.name}</Text>
                  <Text style={styles.itemUnit}>₹{s.price} {s.pricingType === 'per_hour' ? 'per hour' : 'per project'}</Text>
                  <Text style={styles.itemDesc}>{s.description}</Text>
                </TouchableOpacity>
                <ToggleSwitch value={s.isAvailable} onValueChange={(v) => toggleAvailability(s, v)} onColor={colors.teal} />
              </View>
              <View style={styles.serviceCardActions}>
                <TouchableOpacity onPress={() => openEdit(s)}><Text style={styles.actionText}>Edit</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => confirmDelete(s)}><Text style={styles.removeText}>Remove</Text></TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <ServiceProviderBottomNav active="services" />

      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <ScrollView>
              <Text style={styles.sheetTitle}>{editingId ? 'Edit Service' : 'Add Service'}</Text>
              <TextInput style={styles.input} placeholder="Service name" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} />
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
              <TextInput style={[styles.input, styles.textArea]} placeholder="Detailed description" multiline numberOfLines={3} value={form.description} onChangeText={(v) => setForm({ ...form, description: v })} />
              <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={saving}>
                <Text style={styles.saveBtnText}>{saving ? 'Saving...' : (editingId ? 'Save Changes' : 'Add Service')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 46, paddingHorizontal: 18, paddingBottom: 14 },
  headerTitle: { fontFamily: fonts.display, fontSize: 18, color: colors.black },
  addBtn: { backgroundColor: colors.teal, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12 },
  addBtnText: { fontWeight: '700', fontSize: 12.5, color: colors.black },
  emptyText: { color: colors.grey, fontSize: 13, textAlign: 'center', marginTop: 40, lineHeight: 20 },
  errorWrap: { alignItems: 'center', marginTop: 40 },
  errorText: { fontSize: 13.5, color: colors.grey, textAlign: 'center', lineHeight: 20, marginBottom: 18 },
  retryBtn: { backgroundColor: colors.teal, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 13 },
  retryBtnText: { fontSize: 13, fontWeight: '700', color: colors.black },
  serviceCard: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 16, padding: 14, marginBottom: 10 },
  serviceCardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  itemName: { fontWeight: '700', fontSize: 13.5, color: colors.black },
  itemUnit: { fontSize: 11.5, color: colors.teal, fontWeight: '700', marginTop: 2 },
  itemDesc: { fontSize: 11.5, color: colors.grey, marginTop: 4, lineHeight: 16 },
  serviceCardActions: { flexDirection: 'row', gap: 16, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  actionText: { color: colors.teal, fontSize: 12, fontWeight: '700' },
  removeText: { color: colors.red, fontSize: 12, fontWeight: '700' },
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(10,12,14,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, maxHeight: '85%' },
  sheetTitle: { fontFamily: fonts.display, fontSize: 15, fontWeight: '700', marginBottom: 16 },
  input: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: 12, padding: 11, fontSize: 13.5, marginBottom: 12 },
  textArea: { height: 80, textAlignVertical: 'top' },
  inlineLabel: { fontSize: 9.5, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginBottom: 6 },
  pricingToggleRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  pricingToggleBtn: { flex: 1, borderWidth: 1.5, borderColor: colors.border, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  pricingToggleBtnActive: { backgroundColor: colors.teal, borderColor: colors.teal },
  pricingToggleText: { fontWeight: '700', fontSize: 12.5, color: colors.grey },
  pricingToggleTextActive: { color: '#fff' },
  saveBtn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginBottom: 8 },
  saveBtnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 15 },
  cancelText: { textAlign: 'center', color: colors.grey, fontSize: 12.5, fontWeight: '700', padding: 4 },
});
