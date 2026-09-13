import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, fonts } from '../../theme';
import { ChevronLeft } from '../../components/Icon';
import ToggleSwitch from '../../components/ToggleSwitch';
import { useAppState } from '../../state/AppState';
import { useToast } from '../../components/Toast';
import { catalogCategories, catalogItems, catalogIconBg } from '../../data/starterCatalogues';
import { shopCategoryCatalogs } from '../../data/shopCategoryCatalogs';

export default function CatalogScreen({ navigation }) {
  const { merchantInventory, addInventoryItem, merchantId, stores } = useAppState();
  const myStore = stores.find((s) => s.id === merchantId);
  // 'general' shops keep the full 101-item kirana catalog with its own
  // category chips (Staples, Spices, etc.) - every other shop category
  // gets its own dedicated starter list instead, matching what Setup Store
  // shows on first login. Previously this screen ALWAYS showed the kirana
  // list regardless of the merchant's real category - a Medical or
  // Electronics shop's "Add Stock" would show Rice and Spices.
  const isGeneral = !myStore || myStore.cat === 'general';
  const categoryItems = isGeneral ? catalogItems : (shopCategoryCatalogs[myStore.cat] || []).map((it, i) => ({ id: `sc-${myStore.cat}-${i}`, cat: myStore.catLabel, ...it }));
  const [activeCat, setActiveCat] = useState('All');
  const [toggled, setToggled] = useState({}); // { itemId: { price, stock } }
  const showToast = useToast();

  const alreadyStocked = new Set(merchantInventory.map((it) => it.name.toLowerCase()));
  const items = !isGeneral || activeCat === 'All' ? categoryItems : categoryItems.filter((i) => i.cat === activeCat);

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

  const count = Object.keys(toggled).length;

  const [saving, setSaving] = useState(false);

  const saveAll = async () => {
    setSaving(true);
    try {
      const toAdd = Object.entries(toggled).filter(([id]) => {
        const it = categoryItems.find((x) => x.id === id);
        return !merchantInventory.some((m) => m.name.toLowerCase() === it.name.toLowerCase());
      });
      await Promise.all(
        toAdd.map(([id, vals]) => {
          const it = categoryItems.find((x) => x.id === id);
          return addInventoryItem({
            emoji: it.emoji, name: it.name,
            price: parseFloat(vals.price) || it.price, unit: it.unit,
            stock: parseFloat(vals.stock) || 10,
            threshold: Math.max(2, Math.round((parseFloat(vals.stock) || 10) * 0.25)),
          });
        })
      );
      setToggled({});
      showToast(`${toAdd.length} item${toAdd.length !== 1 ? 's' : ''} added to your Inventory ✓`);
      navigation.navigate('Inventory');
    } catch (err) {
      showToast(err.message || 'Could not save items — check your connection');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={[colors.teal, colors.tealDeep]} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn} accessibilityLabel="Go back" accessibilityRole="button">
          <ChevronLeft size={18} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Add Stock</Text>
        <View style={{ width: 38 }} />
      </LinearGradient>

      {isGeneral && (
        <FlatList
          horizontal
          data={catalogCategories}
          keyExtractor={(c) => c}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 18, paddingVertical: 12, gap: 8 }}
          renderItem={({ item: cat }) => (
            <TouchableOpacity
              style={[styles.chip, activeCat === cat && styles.chipOn]}
              onPress={() => setActiveCat(cat)}
            >
              <Text style={[styles.chipText, activeCat === cat && styles.chipTextOn]}>{cat}</Text>
            </TouchableOpacity>
          )}
        />
      )}

      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 18, paddingBottom: 100 }}
        renderItem={({ item }) => {
          const isOn = !!toggled[item.id];
          const already = alreadyStocked.has(item.name.toLowerCase());
          return (
            <View style={styles.row}>
              <View style={styles.rowTop}>
                <View style={[styles.imgWrap, { backgroundColor: catalogIconBg[item.cat] || colors.bg }]}>
                  <Text style={{ fontSize: 22 }}>{item.emoji}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemUnit}>Sold per {item.unit}{already ? ' · Already in your inventory' : ''}</Text>
                </View>
                <ToggleSwitch value={isOn} onValueChange={(v) => toggleItem(item, v)} onColor={colors.black} />
              </View>
              {isOn && (
                <View style={styles.inlineForm}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inlineLabel}>Price (₹)</Text>
                    <TextInput
                      style={styles.inlineInput}
                      keyboardType="numeric"
                      value={String(toggled[item.id].price)}
                      onChangeText={(v) => setField(item.id, 'price', v)}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inlineLabel}>Stock Qty</Text>
                    <TextInput
                      style={styles.inlineInput}
                      keyboardType="numeric"
                      value={String(toggled[item.id].stock)}
                      onChangeText={(v) => setField(item.id, 'stock', v)}
                    />
                  </View>
                </View>
              )}
            </View>
          );
        }}
      />

      {count > 0 && (
        <TouchableOpacity style={styles.saveBar} onPress={saveAll} disabled={saving}>
          <Text style={styles.saveBarText}>{saving ? 'Saving...' : `Add ${count} item${count !== 1 ? 's' : ''} to Inventory`}</Text>
          <Text style={{ color: colors.teal, fontWeight: '700' }}>→</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 46, paddingBottom: 14, paddingHorizontal: 20 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontFamily: fonts.display, fontSize: 16, color: '#fff' },
  chip: { paddingHorizontal: 15, paddingVertical: 8, borderRadius: 11, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border },
  chipOn: { backgroundColor: colors.black, borderColor: colors.black },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.black },
  chipTextOn: { color: '#fff' },
  row: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 16, padding: 12, marginBottom: 9 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  imgWrap: { width: 44, height: 44, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
  itemName: { fontWeight: '700', fontSize: 13, color: colors.black },
  itemUnit: { fontSize: 10.5, color: colors.grey, marginTop: 1 },
  inlineForm: { flexDirection: 'row', gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  inlineLabel: { fontSize: 9.5, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginBottom: 4 },
  inlineInput: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: 10, padding: 9, fontSize: 12.5 },
  saveBar: { position: 'absolute', left: 16, right: 16, bottom: 16, backgroundColor: colors.black, borderRadius: 16, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  saveBarText: { color: '#fff', fontFamily: fonts.display, fontSize: 13.5, fontWeight: '700' },
});
