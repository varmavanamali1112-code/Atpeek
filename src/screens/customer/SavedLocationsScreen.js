import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, ActivityIndicator, Modal, StyleSheet } from 'react-native';
import * as Location from 'expo-location';
import { colors, fonts } from '../../theme';
import { reverseGeocode } from '../../utils/geocoding';
import { ChevronLeft, PinIcon, PlusIcon } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { subscribeToSavedLocations, addSavedLocation, deleteSavedLocation } from '../../supabase/data';

export default function SavedLocationsScreen({ navigation }) {
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addVisible, setAddVisible] = useState(false);
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');
  const [locating, setLocating] = useState(false);
  const [coords, setCoords] = useState(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);
  const showToast = useToast();

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeToSavedLocations((list) => {
      setLocations(list);
      setLoading(false);
    }, (msg) => { setLoadError(msg); setLoading(false); });
    return unsub;
  }, [retryKey]);

  const attachLocation = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { showToast('Location permission denied'); return; }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      const readableAddress = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
      if (readableAddress) setAddress(readableAddress);
    } catch {
      showToast('Could not get your location');
    } finally {
      setLocating(false);
    }
  };

  const save = async () => {
    if (!label.trim() || !address.trim()) { showToast('Add a label and address'); return; }
    setSaving(true);
    try {
      await addSavedLocation(label.trim(), address.trim(), coords?.lat, coords?.lng);
      setLabel(''); setAddress(''); setCoords(null);
      setAddVisible(false);
      showToast('Location saved ✓');
    } catch (err) {
      showToast(err.message || 'Could not save this location');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    try {
      await deleteSavedLocation(id);
      showToast('Removed');
    } catch (err) {
      showToast(err.message || 'Could not remove this location');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityLabel="Go back" accessibilityRole="button"><ChevronLeft /></TouchableOpacity>
        <Text style={styles.title}>Saved Locations</Text>
        <TouchableOpacity onPress={() => setAddVisible(true)} accessibilityLabel="Add a location" accessibilityRole="button"><PlusIcon size={18} color={colors.black} /></TouchableOpacity>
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
          data={locations}
          keyExtractor={(l) => l.id}
          contentContainerStyle={{ padding: 18 }}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>No saved locations yet. Add one so you don't have to type your address every time.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.pinWrap}><PinIcon size={14} color={colors.green} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>{item.label}</Text>
                <Text style={styles.address}>{item.address}</Text>
              </View>
              <TouchableOpacity onPress={() => remove(item.id)}>
                <Text style={styles.removeText}>Remove</Text>
              </TouchableOpacity>
            </View>
          )}
        />
      )}

      <Modal visible={addVisible} transparent animationType="slide">
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Add a Location</Text>
            <TextInput style={styles.input} placeholder="Label (e.g. Home, Work)" value={label} onChangeText={setLabel} />
            <TextInput style={[styles.input, { marginTop: 10 }]} placeholder="Address" value={address} onChangeText={setAddress} />
            <TouchableOpacity style={styles.locBtn} onPress={attachLocation} disabled={locating}>
              {locating ? <ActivityIndicator size="small" color={colors.teal} /> : <Text style={styles.locBtnText}>📍 Use my current location</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={saving}>
              <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Location'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setAddVisible(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 16, padding: 14, marginBottom: 10 },
  pinWrap: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.greenSoft, justifyContent: 'center', alignItems: 'center' },
  label: { fontSize: 13.5, fontWeight: '700', color: colors.black },
  address: { fontSize: 11.5, color: colors.grey, marginTop: 2 },
  removeText: { fontSize: 11.5, fontWeight: '700', color: colors.red },
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(10,12,14,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22 },
  sheetTitle: { fontFamily: fonts.display, fontSize: 15, fontWeight: '700', marginBottom: 16 },
  input: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: 12, padding: 12, fontSize: 13 },
  locBtn: { alignSelf: 'flex-start', marginTop: 12, marginBottom: 20 },
  locBtnText: { fontSize: 13, fontWeight: '700', color: colors.teal },
  saveBtn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginBottom: 8 },
  saveBtnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 14 },
  cancelText: { textAlign: 'center', color: colors.grey, fontSize: 12.5, fontWeight: '700', padding: 4 },
});
