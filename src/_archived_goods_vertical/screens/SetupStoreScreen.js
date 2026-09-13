import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList, Image, ScrollView, Modal, StyleSheet, Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { colors, fonts } from '../../theme';
import ToggleSwitch from '../../components/ToggleSwitch';
import { useToast } from '../../components/Toast';
import { supabase } from '../../supabase/config';
import { addInventoryItem, uploadPaymentQr, completeStoreSetup, translateError } from '../../supabase/data';
import { catalogItems } from '../../data/starterCatalogues';
import { shopCategoryCatalogs } from '../../data/shopCategoryCatalogs';
import { useAppState } from '../../state/AppState';

async function pickImage() {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) { Alert.alert('Permission needed', 'Allow photo access to add an image.'); return null; }
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7 });
  if (result.canceled) return null;
  return result.assets[0];
}

// Converts a picked image asset into a real File-like blob the Supabase
// Storage client can upload - RN's fetch supports file:// URIs directly.
async function assetToUploadable(asset) {
  const response = await fetch(asset.uri);
  return await response.blob();
}

export default function SetupStoreScreen({ navigation, route }) {
  const { merchantId } = route.params;
  const { stores, setCurrentMode } = useAppState();
  const myStore = stores.find((s) => s.id === merchantId);
  const showToast = useToast();

  const isGeneral = !myStore || myStore.cat === 'general';
  const categoryItems = isGeneral
    ? catalogItems
    : (shopCategoryCatalogs[myStore?.cat] || []).map((it, i) => ({ id: `sc-${myStore.cat}-${i}`, ...it }));

  const [toggled, setToggled] = useState({});
  const [customItems, setCustomItems] = useState([]);
  const [customModalVisible, setCustomModalVisible] = useState(false);
  const [customForm, setCustomForm] = useState({ name: '', unit: 'pc', price: '', stock: '' });
  const [customImage, setCustomImage] = useState(null);
  const [qrImage, setQrImage] = useState(null);
  const [saving, setSaving] = useState(false);

  const toggleItem = (item, on) => {
    setToggled((prev) => {
      const next = { ...prev };
      if (on) next[item.id] = { price: item.price, stock: 10 };
      else delete next[item.id];
      return next;
    });
  };
  const setField = (id, field, val) => {
    setToggled((prev) => ({ ...prev, [id]: { ...prev[id], [field]: val } }));
  };

  const openAddCustom = () => {
    setCustomForm({ name: '', unit: 'pc', price: '', stock: '' });
    setCustomImage(null);
    setCustomModalVisible(true);
  };

  const pickCustomImage = async () => {
    const asset = await pickImage();
    if (asset) setCustomImage(asset);
  };

  const saveCustomItem = () => {
    if (!customForm.name.trim() || !customForm.price || !customForm.stock) {
      showToast('Fill in name, price, and stock');
      return;
    }
    if (!customImage) {
      showToast('Add a photo for this item');
      return;
    }
    setCustomItems((prev) => [...prev, { ...customForm, price: parseFloat(customForm.price), stock: parseFloat(customForm.stock), imageAsset: customImage }]);
    setCustomModalVisible(false);
  };

  const pickQr = async () => {
    const asset = await pickImage();
    if (asset) setQrImage(asset);
  };

  const totalSelected = Object.keys(toggled).length + customItems.length;

  const finishSetup = async () => {
    if (totalSelected === 0) {
      showToast('Add at least one item before finishing setup');
      return;
    }
    setSaving(true);
    try {
      for (const [id, vals] of Object.entries(toggled)) {
        const it = categoryItems.find((x) => x.id === id);
        if (!it) continue;
        await addInventoryItem(merchantId, {
          emoji: it.emoji || '📦', name: it.name, unit: it.unit,
          price: parseFloat(vals.price) || it.price,
          stock: parseFloat(vals.stock) || 10,
          threshold: Math.max(2, Math.round((parseFloat(vals.stock) || 10) * 0.25)),
        });
      }
      for (const item of customItems) {
        let imagePath = '';
        try {
          const blob = await assetToUploadable(item.imageAsset);
          const path = `${merchantId}/inventory-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
          const { error: upErr } = await supabase.storage.from('merchant-inventory-images').upload(path, blob);
          if (!upErr) imagePath = path;
        } catch { /* image upload failing shouldn't block the whole item from saving */ }
        await addInventoryItem(merchantId, {
          name: item.name, unit: item.unit, price: item.price, stock: item.stock,
          threshold: Math.max(2, Math.round(item.stock * 0.25)), imagePath,
        });
      }
      if (qrImage) {
        try {
          const blob = await assetToUploadable(qrImage);
          await uploadPaymentQr(merchantId, blob);
        } catch { /* optional - a failed QR upload shouldn't block setup completion */ }
      }

      await completeStoreSetup(merchantId);
      setCurrentMode('merchant');
      showToast('Store setup complete ✓');
      navigation.reset({ index: 0, routes: [{ name: 'MerchantHome' }] });
    } catch (err) {
      showToast(translateError(err.message) || 'Could not finish setup - check your connection and try again');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={[colors.teal, colors.tealDeep]} style={styles.header}>
        <Text style={styles.headerTitle}>Setup Your Store</Text>
        <View style={styles.catBadge}>
          <Text style={styles.catBadgeText}>{myStore?.catLabel || 'Loading...'}</Text>
        </View>
        <Text style={styles.headerSub}>Category was set by your Atpeek representative and can't be changed here.</Text>
      </LinearGradient>

      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 100 }}>
        <Text style={styles.sectionLabel}>Select what you sell</Text>
        <Text style={styles.sectionCaption}>Turn on each item you stock, and set your own price and quantity.</Text>
        {categoryItems.map((item) => {
          const isOn = !!toggled[item.id];
          return (
            <View key={item.id} style={styles.itemRow}>
              <View style={styles.itemRowTop}>
                <Text style={styles.itemEmoji}>{item.emoji || '📦'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemUnit}>Sold per {item.unit} · Suggested ₹{item.price}</Text>
                </View>
                <ToggleSwitch value={isOn} onValueChange={(v) => toggleItem(item, v)} onColor={colors.teal} />
              </View>
              {isOn && (
                <View style={styles.inlineForm}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inlineLabel}>Price (₹)</Text>
                    <TextInput style={styles.inlineInput} keyboardType="numeric" value={String(toggled[item.id].price)} onChangeText={(v) => setField(item.id, 'price', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inlineLabel}>Quantity</Text>
                    <TextInput style={styles.inlineInput} keyboardType="numeric" value={String(toggled[item.id].stock)} onChangeText={(v) => setField(item.id, 'stock', v)} />
                  </View>
                </View>
              )}
            </View>
          );
        })}

        <Text style={styles.sectionLabel}>Don't see something you sell?</Text>
        {customItems.map((item, i) => (
          <View key={i} style={styles.itemRow}>
            <View style={styles.itemRowTop}>
              <Image source={{ uri: item.imageAsset.uri }} style={styles.customThumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemUnit}>₹{item.price}/{item.unit} · {item.stock} in stock</Text>
              </View>
            </View>
          </View>
        ))}
        <TouchableOpacity style={styles.addNewBtn} onPress={openAddCustom}>
          <Text style={styles.addNewBtnText}>+ Add New Item (with photo)</Text>
        </TouchableOpacity>

        <Text style={styles.sectionLabel}>Payment QR <Text style={styles.optionalTag}>(optional - can add later)</Text></Text>
        {qrImage ? (
          <Image source={{ uri: qrImage.uri }} style={styles.qrPreview} />
        ) : (
          <TouchableOpacity style={styles.qrUploadBtn} onPress={pickQr}>
            <Text style={styles.qrUploadBtnText}>📷 Upload Payment QR</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <TouchableOpacity style={styles.finishBar} onPress={finishSetup} disabled={saving}>
        <Text style={styles.finishBarText}>{saving ? 'Setting up your store...' : `Finish Setup (${totalSelected} item${totalSelected !== 1 ? 's' : ''})`}</Text>
      </TouchableOpacity>

      <Modal visible={customModalVisible} transparent animationType="slide">
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <ScrollView>
              <Text style={styles.sheetTitle}>Add New Item</Text>
              <TouchableOpacity style={styles.imagePickBtn} onPress={pickCustomImage}>
                {customImage ? (
                  <Image source={{ uri: customImage.uri }} style={styles.imagePickPreview} />
                ) : (
                  <Text style={styles.imagePickText}>📷 Tap to add a photo (required)</Text>
                )}
              </TouchableOpacity>
              <TextInput style={styles.input} placeholder="Item name" value={customForm.name} onChangeText={(v) => setCustomForm({ ...customForm, name: v })} />
              <View style={styles.formRow}>
                <TextInput style={styles.input} placeholder="Unit (pc/kg/l)" value={customForm.unit} onChangeText={(v) => setCustomForm({ ...customForm, unit: v })} />
                <TextInput style={styles.input} placeholder="Price (₹)" keyboardType="numeric" value={customForm.price} onChangeText={(v) => setCustomForm({ ...customForm, price: v })} />
              </View>
              <TextInput style={styles.input} placeholder="Starting stock quantity" keyboardType="numeric" value={customForm.stock} onChangeText={(v) => setCustomForm({ ...customForm, stock: v })} />
              <TouchableOpacity style={styles.saveBtn} onPress={saveCustomItem}>
                <Text style={styles.saveBtnText}>Add Item</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setCustomModalVisible(false)}>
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
  header: { paddingTop: 46, paddingBottom: 20, paddingHorizontal: 20 },
  headerTitle: { fontFamily: fonts.display, fontSize: 18, color: '#fff', marginBottom: 10 },
  catBadge: { backgroundColor: 'rgba(255,255,255,0.2)', alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, marginBottom: 8 },
  catBadgeText: { color: '#fff', fontWeight: '700', fontSize: 12.5 },
  headerSub: { color: 'rgba(255,255,255,0.8)', fontSize: 11, lineHeight: 16 },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: colors.black, marginTop: 18, marginBottom: 4 },
  sectionCaption: { fontSize: 11, color: colors.grey, marginBottom: 10 },
  optionalTag: { fontSize: 11, color: colors.grey, fontWeight: '400' },
  itemRow: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 16, padding: 12, marginBottom: 9 },
  itemRowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemEmoji: { fontSize: 26, width: 36, textAlign: 'center' },
  itemName: { fontWeight: '700', fontSize: 13, color: colors.black },
  itemUnit: { fontSize: 10.5, color: colors.grey, marginTop: 1 },
  customThumb: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.bg },
  inlineForm: { flexDirection: 'row', gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  inlineLabel: { fontSize: 9.5, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginBottom: 4 },
  inlineInput: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: 10, padding: 9, fontSize: 12.5 },
  addNewBtn: { borderWidth: 1.5, borderColor: colors.border, borderStyle: 'dashed', borderRadius: 14, padding: 14, alignItems: 'center', marginBottom: 6 },
  addNewBtnText: { fontWeight: '700', color: colors.grey, fontSize: 12.5 },
  qrUploadBtn: { borderWidth: 1.5, borderColor: colors.border, borderStyle: 'dashed', borderRadius: 14, padding: 20, alignItems: 'center' },
  qrUploadBtnText: { fontWeight: '700', color: colors.grey, fontSize: 13 },
  qrPreview: { width: 140, height: 140, borderRadius: 14, alignSelf: 'center', backgroundColor: colors.white },
  finishBar: { position: 'absolute', left: 16, right: 16, bottom: 16, backgroundColor: colors.black, borderRadius: 16, padding: 16, alignItems: 'center' },
  finishBarText: { color: '#fff', fontFamily: fonts.display, fontSize: 14, fontWeight: '700' },
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(10,12,14,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, maxHeight: '85%' },
  sheetTitle: { fontFamily: fonts.display, fontSize: 15, fontWeight: '700', marginBottom: 16 },
  imagePickBtn: { height: 120, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center', marginBottom: 14, overflow: 'hidden' },
  imagePickText: { color: colors.grey, fontWeight: '700', fontSize: 12.5 },
  imagePickPreview: { width: '100%', height: '100%' },
  formRow: { flexDirection: 'row', gap: 10, marginBottom: 13 },
  input: { flex: 1, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: 12, padding: 11, fontSize: 13.5, marginBottom: 13 },
  saveBtn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginBottom: 8 },
  saveBtnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 15 },
  cancelText: { textAlign: 'center', color: colors.grey, fontSize: 12.5, fontWeight: '700', padding: 4 },
});
