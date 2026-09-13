import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, FlatList, ActivityIndicator, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, fonts } from '../../theme';
import { ChevronLeft, StoreIcon, ClockIcon, PlusIcon, MinusIcon, LockIcon } from '../../components/Icon';
import { useAppState } from '../../state/AppState';
import { subscribeToInventory } from '../../supabase/data';

export default function StoreDetailScreen({ navigation, route }) {
  const { storeId } = route.params;
  const { stores } = useAppState();
  const store = stores.find((s) => s.id === storeId);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);
  const [cart, setCart] = useState({});

  useEffect(() => {
    setLoadError(null);
    const unsub = subscribeToInventory(storeId, (list) => {
      setItems(list);
      setLoading(false);
    }, (msg) => { setLoadError(msg); setLoading(false); });
    return unsub;
  }, [storeId, retryKey]);

  const inc = (id) => setCart((c) => ({ ...c, [id]: (c[id] || 0) + 1 }));
  const dec = (id) => setCart((c) => {
    const next = { ...c, [id]: (c[id] || 0) - 1 };
    if (next[id] <= 0) delete next[id];
    return next;
  });

  const totalCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const totalPrice = Object.entries(cart).reduce((sum, [id, qty]) => {
    const it = items.find((x) => x.id === id);
    return sum + (it ? it.price * qty : 0);
  }, 0);

  // Goods is locked platform-wide right now (Atpeek is only onboarding
  // service providers) - this is a deliberate second line of defense.
  // Discover no longer navigates here for a goods store at all, but if
  // this screen is ever reached some other way, it must never show a
  // working cart/checkout. Deny-by-default: anything that isn't
  // explicitly a service provider is treated as locked.
  if (store?.providerType !== 'service') {
    return (
      <View style={styles.lockedContainer}>
        <View style={styles.lockedHeader}>
          <TouchableOpacity style={styles.iconBtnLight} onPress={() => navigation.goBack()} accessibilityLabel="Go back" accessibilityRole="button">
            <ChevronLeft size={18} color={colors.black} />
          </TouchableOpacity>
        </View>
        <View style={styles.lockedBody}>
          <View style={styles.lockCircle}><LockIcon size={26} color={colors.black} /></View>
          <Text style={styles.lockedTitle}>Goods Coming Soon</Text>
          <Text style={styles.lockedText}>We're getting local goods ready for Atpeek.</Text>
          <Text style={styles.lockedSub}>Services are available now. Discover trusted professionals near you.</Text>
          <TouchableOpacity style={styles.lockedBtn} onPress={() => navigation.navigate('Discover')}>
            <Text style={styles.lockedBtnText}>Explore Services</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <LinearGradient colors={[colors.teal, colors.tealDeep]} style={styles.header}>
        <View style={styles.topRow}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()} accessibilityLabel="Go back" accessibilityRole="button">
            <ChevronLeft size={18} color="#fff" />
          </TouchableOpacity>
        </View>
        <View style={styles.identity}>
          <View style={styles.avatar}><StoreIcon size={26} /></View>
          <View>
            <Text style={styles.shopName}>{store?.name}</Text>
            <View style={styles.metaRow}>
              <ClockIcon size={12} color="#fff" />
              <Text style={styles.metaText}>{store?.dist} · 20 min</Text>
            </View>
          </View>
        </View>
      </LinearGradient>

      {loading ? (
        <View style={styles.loadingWrap}><ActivityIndicator color={colors.teal} /></View>
      ) : loadError ? (
        <View style={styles.loadingWrap}>
          <Text style={{ color: colors.grey, textAlign: 'center', marginBottom: 14 }}>{loadError}</Text>
          <TouchableOpacity onPress={() => setRetryKey((k) => k + 1)}>
            <Text style={{ color: colors.teal, fontWeight: '700' }}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : items.length === 0 ? (
        <View style={styles.loadingWrap}><Text style={{ color: colors.grey }}>This shop hasn't listed any items yet.</Text></View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
          numColumns={2}
          contentContainerStyle={{ padding: 18, paddingBottom: 110 }}
          columnWrapperStyle={{ gap: 12 }}
          renderItem={({ item }) => {
            const qty = cart[item.id] || 0;
            const outOfStock = item.stock <= 0;
            return (
              <View style={[styles.itemCard, outOfStock && { opacity: 0.5 }]}>
                <Text style={styles.itemEmoji}>{item.emoji}</Text>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemUnit}>per {item.unit}</Text>
                <View style={styles.itemBottom}>
                  <Text style={styles.itemPrice}>₹{item.price}</Text>
                  {outOfStock ? (
                    <Text style={{ fontSize: 10, color: colors.red, fontWeight: '700' }}>Out of stock</Text>
                  ) : qty === 0 ? (
                    <TouchableOpacity style={styles.addBtn} onPress={() => inc(item.id)} accessibilityLabel="Add to cart" accessibilityRole="button">
                      <PlusIcon size={15} />
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.stepper}>
                      <TouchableOpacity onPress={() => dec(item.id)} style={styles.stepBtn} accessibilityLabel="Decrease quantity" accessibilityRole="button"><MinusIcon size={13} /></TouchableOpacity>
                      <Text style={styles.stepVal}>{qty}</Text>
                      <TouchableOpacity onPress={() => inc(item.id)} style={styles.stepBtn} accessibilityLabel="Increase quantity" accessibilityRole="button"><PlusIcon size={13} /></TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}

      {totalCount > 0 && (
        <TouchableOpacity
          style={styles.cartBar}
          onPress={() => navigation.navigate('Checkout', { storeId, cart, items })}
        >
          <View>
            <Text style={styles.cartTotal}>₹{totalPrice}</Text>
            <Text style={styles.cartSub}>{totalCount} item{totalCount !== 1 ? 's' : ''}</Text>
          </View>
          <Text style={styles.cartArrow}>View Cart →</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { paddingTop: 46, paddingBottom: 22, paddingHorizontal: 20 },
  topRow: { marginBottom: 18 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)', justifyContent: 'center', alignItems: 'center' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 56, height: 56, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.18)', justifyContent: 'center', alignItems: 'center' },
  shopName: { fontFamily: fonts.display, fontSize: 18, color: '#fff' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 },
  metaText: { fontSize: 12, color: 'rgba(255,255,255,0.85)' },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  itemCard: { flex: 1, backgroundColor: colors.white, borderRadius: 18, padding: 13, borderWidth: 1, borderColor: colors.border, marginBottom: 12 },
  itemEmoji: { fontSize: 32, textAlign: 'center', marginBottom: 8 },
  itemName: { fontSize: 13, fontWeight: '700', color: colors.black },
  itemUnit: { fontSize: 10.5, color: colors.grey, marginTop: 1 },
  itemBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 9 },
  itemPrice: { fontSize: 14, fontWeight: '700', color: colors.black },
  addBtn: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.black, justifyContent: 'center', alignItems: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: colors.black, borderRadius: 10, padding: 2 },
  stepBtn: { width: 26, height: 26, justifyContent: 'center', alignItems: 'center' },
  stepVal: { color: '#fff', fontWeight: '700', fontSize: 12.5, minWidth: 18, textAlign: 'center' },
  cartBar: {
    position: 'absolute', left: 16, right: 16, bottom: 16, backgroundColor: colors.black, borderRadius: 18,
    padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  cartTotal: { color: '#fff', fontFamily: fonts.display, fontSize: 15 },
  cartSub: { color: 'rgba(255,255,255,0.6)', fontSize: 10.5 },
  cartArrow: { color: colors.teal, fontFamily: fonts.display, fontSize: 13, fontWeight: '700' },

  lockedContainer: { flex: 1, backgroundColor: colors.bg },
  lockedHeader: { paddingTop: 46, paddingHorizontal: 20, paddingBottom: 10 },
  iconBtnLight: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, justifyContent: 'center', alignItems: 'center' },
  lockedBody: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  lockCircle: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.teal, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  lockedTitle: { fontFamily: fonts.display, fontSize: 20, color: colors.black, marginBottom: 12 },
  lockedText: { fontSize: 14.5, color: colors.black, textAlign: 'center', marginBottom: 6, fontWeight: '600' },
  lockedSub: { fontSize: 13, color: colors.grey, textAlign: 'center', lineHeight: 19, marginBottom: 28 },
  lockedBtn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 15, paddingHorizontal: 32 },
  lockedBtnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 14, color: colors.black },
});
