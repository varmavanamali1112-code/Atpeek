import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, Modal, ScrollView, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, fonts } from '../../theme';
import { ChevronLeft, PlusIcon } from '../../components/Icon';
import { MerchantBottomNav } from '../../components/BottomNav';
import { useAppState } from '../../state/AppState';
import { useToast } from '../../components/Toast';

export default function InventoryScreen({ navigation }) {
  const { merchantInventory, updateInventoryItem, deleteInventoryItem, merchantDataError, retryMerchantData } = useAppState();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [restocking, setRestocking] = useState(null); // item id currently mid-restock, to disable the button and avoid double-taps
  const showToast = useToast();

  const openEdit = (item) => {
    setEditing(item.id);
    setForm({ ...item });
  };

  // The single most common action on this whole screen - new stock came in,
  // add it to what's already here. No modal, no retyping the existing
  // number, just one tap per common quantity.
  const quickRestock = async (item, amount) => {
    setRestocking(item.id);
    try {
      await updateInventoryItem(item.id, { stock: item.stock + amount });
      showToast(`+${amount} ${item.unit} added ✓`);
    } catch (err) {
      showToast(err.message || 'Could not update stock — check your connection');
    } finally {
      setRestocking(null);
    }
  };

  const save = async () => {
    try {
      await updateInventoryItem(editing, {
        ...form,
        price: parseFloat(form.price) || 0,
        stock: parseFloat(form.stock) || 0,
        threshold: parseFloat(form.threshold) || 5,
      });
      setEditing(null);
      showToast('Item saved ✓');
    } catch (err) {
      showToast(err.message || 'Could not save item — check your connection');
    }
  };

  const remove = async () => {
    try {
      await deleteInventoryItem(editing);
      setEditing(null);
      showToast('Item deleted');
    } catch (err) {
      showToast(err.message || 'Could not delete item — check your connection');
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={[colors.teal, colors.tealDeep]} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn} accessibilityLabel="Go back" accessibilityRole="button">
          <ChevronLeft size={18} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Inventory</Text>
        <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.navigate('Catalog')} accessibilityLabel="Add a new item" accessibilityRole="button">
          <PlusIcon size={18} />
        </TouchableOpacity>
      </LinearGradient>

      {merchantDataError ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>{merchantDataError}</Text>
          <TouchableOpacity style={styles.emptyAddBtn} onPress={retryMerchantData}>
            <Text style={styles.emptyAddBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
      <FlatList
        data={merchantInventory}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 18, paddingBottom: 24 }}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>No items yet</Text>
            <Text style={styles.emptyText}>Add your first product to start tracking stock and taking orders.</Text>
            <TouchableOpacity style={styles.emptyAddBtn} onPress={() => navigation.navigate('Catalog')}>
              <Text style={styles.emptyAddBtnText}>+ Add Your First Item</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => {
          const low = item.stock <= item.threshold;
          return (
            <View style={styles.row}>
              <TouchableOpacity style={styles.rowMain} onPress={() => openEdit(item)}>
                <Text style={styles.emoji}>{item.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{item.name}</Text>
                  <Text style={styles.meta}>{item.stock} {item.unit} left · ₹{item.price}/{item.unit}</Text>
                  {low && <View style={styles.lowTag}><Text style={styles.lowTagText}>⚠ Reorder soon</Text></View>}
                </View>
              </TouchableOpacity>
              <View style={styles.restockRow}>
                {[1, 5, 10].map((amt) => (
                  <TouchableOpacity
                    key={amt}
                    style={styles.restockBtn}
                    disabled={restocking === item.id}
                    onPress={() => quickRestock(item, amt)}
                  >
                    <Text style={styles.restockBtnText}>+{amt}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          );
        }}
      />
      )}

      <Modal visible={!!editing} transparent animationType="slide">
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <ScrollView>
              <Text style={styles.sheetTitle}>Edit Item</Text>
              <View style={styles.formRow}>
                <TextInput style={[styles.input, { flex: 0.5 }]} value={form.emoji} onChangeText={(v) => setForm({ ...form, emoji: v })} />
                <TextInput style={[styles.input, { flex: 1 }]} value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} placeholder="Item name" />
              </View>
              <View style={styles.formRow}>
                <TextInput style={styles.input} value={String(form.price ?? '')} onChangeText={(v) => setForm({ ...form, price: v })} keyboardType="numeric" placeholder="Price" />
                <TextInput style={styles.input} value={form.unit} onChangeText={(v) => setForm({ ...form, unit: v })} placeholder="Unit" />
              </View>
              <View style={styles.formRow}>
                <TextInput style={styles.input} value={String(form.stock ?? '')} onChangeText={(v) => setForm({ ...form, stock: v })} keyboardType="numeric" placeholder="Stock" />
                <TextInput style={styles.input} value={String(form.threshold ?? '')} onChangeText={(v) => setForm({ ...form, threshold: v })} keyboardType="numeric" placeholder="Low stock at" />
              </View>
              <TouchableOpacity style={styles.saveBtn} onPress={save}><Text style={styles.saveBtnText}>Save Item</Text></TouchableOpacity>
              <TouchableOpacity onPress={remove}><Text style={styles.deleteText}>Delete this item</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => setEditing(null)}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <MerchantBottomNav active="stock" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 46, paddingBottom: 22, paddingHorizontal: 20 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)', justifyContent: 'center', alignItems: 'center' },
  emptyState: { padding: 40, alignItems: 'center' },
  emptyTitle: { fontFamily: fonts.display, fontSize: 17, color: colors.black, marginBottom: 8 },
  emptyText: { fontSize: 13, color: colors.grey, textAlign: 'center', lineHeight: 19, marginBottom: 22 },
  emptyAddBtn: { backgroundColor: colors.teal, borderRadius: 12, paddingHorizontal: 22, paddingVertical: 13 },
  emptyAddBtnText: { fontSize: 13, fontWeight: '700', color: colors.black },
  headerTitle: { fontFamily: fonts.display, fontSize: 16, color: '#fff' },
  row: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 16, padding: 12, marginBottom: 10 },
  rowMain: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  restockRow: { flexDirection: 'row', gap: 8, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  restockBtn: { flex: 1, backgroundColor: colors.bg, borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  restockBtnText: { fontWeight: '700', fontSize: 12.5, color: colors.tealDark },
  emoji: { fontSize: 26, width: 36, textAlign: 'center' },
  name: { fontWeight: '700', fontSize: 13.5, color: colors.black },
  meta: { fontSize: 11.5, color: colors.grey, marginTop: 1 },
  lowTag: { backgroundColor: colors.redSoft, alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7, marginTop: 4 },
  lowTagText: { fontSize: 9.5, fontWeight: '700', color: colors.red },
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(10,12,14,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, maxHeight: '80%' },
  sheetTitle: { fontFamily: fonts.display, fontSize: 15, fontWeight: '700', marginBottom: 16 },
  formRow: { flexDirection: 'row', gap: 10, marginBottom: 13 },
  input: { flex: 1, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: 12, padding: 11, fontSize: 13.5 },
  saveBtn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginBottom: 8 },
  saveBtnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 15 },
  deleteText: { textAlign: 'center', color: colors.red, fontSize: 12.5, fontWeight: '700', padding: 8 },
  cancelText: { textAlign: 'center', color: colors.grey, fontSize: 12.5, fontWeight: '700', padding: 4 },
});
