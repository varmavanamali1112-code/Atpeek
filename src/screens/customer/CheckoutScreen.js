import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { ChevronLeft, LockIcon } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { useAppState } from '../../state/AppState';

// The totals shown here BEFORE placing the order are an ESTIMATE for the
// customer's convenience only - the real, authoritative total is computed
// server-side in the createOrder Cloud Function and returned after placing.
// If a price or stock changed since the cart was built, the estimate below
// may not exactly match what the server actually charges.
export default function CheckoutScreen({ navigation, route }) {
  const { storeId, cart, items } = route.params;
  const { customerProfile, placeOrder, stores } = useAppState();
  const [deliveryType, setDeliveryType] = useState('delivery');
  const [address, setAddress] = useState(customerProfile.savedAddress || '');
  const [placing, setPlacing] = useState(false);
  const showToast = useToast();

  // Same deny-by-default guard as StoreDetailScreen: Goods checkout must
  // never be reachable right now, regardless of how this screen was
  // reached. Structurally this shouldn't happen anymore (StoreDetail no
  // longer lets a goods cart proceed this far), but an order-placement
  // screen is exactly the place a "should never happen" isn't good enough.
  const store = stores.find((s) => s.id === storeId);
  if (store?.providerType !== 'service') {
    return (
      <View style={styles.lockedContainer}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Go back" accessibilityRole="button">
            <ChevronLeft size={17} color={colors.black} />
          </TouchableOpacity>
          <Text style={styles.title}>Your Order</Text>
        </View>
        <View style={styles.lockedBody}>
          <View style={styles.lockCircle}><LockIcon size={26} color={colors.black} /></View>
          <Text style={styles.lockedTitle}>Goods Coming Soon</Text>
          <Text style={styles.lockedSub}>Goods orders aren't available yet. Services are live right now.</Text>
          <TouchableOpacity style={styles.lockedBtn} onPress={() => navigation.navigate('Discover')}>
            <Text style={styles.lockedBtnText}>Explore Services</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const estimatedSubtotal = Object.entries(cart).reduce((sum, [id, qty]) => {
    const it = items.find((x) => x.id === id);
    return sum + it.price * qty;
  }, 0);
  const estDelivery = deliveryType === 'pickup' ? 0 : (estimatedSubtotal < 99 ? 25 : 10);
  const estPlatform = estimatedSubtotal < 99 ? 10 : 5;
  const estGrandTotal = estimatedSubtotal + estDelivery + estPlatform;

  const handlePlaceOrder = async () => {
    if (deliveryType === 'delivery' && !address.trim()) {
      showToast('Enter a delivery address');
      return;
    }
    setPlacing(true);
    try {
      const orderItems = Object.entries(cart).map(([id, qty]) => ({ itemId: id, qty }));
      const result = await placeOrder(
        storeId, customerProfile.name || 'Customer', orderItems, deliveryType,
        deliveryType === 'delivery' ? address.trim() : null,
      );
      showToast(`Order placed ✓ Total: ₹${result.total}`);
      navigation.navigate('Discover');
    } catch (err) {
      // Cloud Function errors (out of stock, store closed, price changed, etc.)
      // arrive here with a real, specific message - not a generic failure.
      showToast(err.message || 'Could not place order — please try again');
    } finally {
      setPlacing(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Go back" accessibilityRole="button">
          <ChevronLeft size={17} color={colors.black} />
        </TouchableOpacity>
        <Text style={styles.title}>Your Order</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18 }}>
        {Object.entries(cart).map(([id, qty]) => {
          const it = items.find((x) => x.id === id);
          return (
            <View key={id} style={styles.row}>
              <Text style={styles.emoji}>{it.emoji}</Text>
              <Text style={styles.rowName}>{it.name} × {qty}</Text>
              <Text style={styles.rowAmt}>₹{it.price * qty}</Text>
            </View>
          );
        })}

        <View style={styles.block}>
          <Text style={styles.blockLabel}>Delivery or Pickup?</Text>
          <View style={styles.toggleRow}>
            <TouchableOpacity
              style={[styles.toggleBtn, deliveryType === 'delivery' && styles.toggleBtnOn]}
              onPress={() => setDeliveryType('delivery')}
            >
              <Text style={[styles.toggleText, deliveryType === 'delivery' && styles.toggleTextOn]}>Delivery</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggleBtn, deliveryType === 'pickup' && styles.toggleBtnOn]}
              onPress={() => setDeliveryType('pickup')}
            >
              <Text style={[styles.toggleText, deliveryType === 'pickup' && styles.toggleTextOn]}>Pickup</Text>
            </TouchableOpacity>
          </View>
        </View>

        {deliveryType === 'delivery' && (
          <View style={styles.block}>
            <Text style={styles.blockLabel}>Deliver To</Text>
            <TextInput style={styles.input} placeholder="Your address" value={address} onChangeText={setAddress} />
          </View>
        )}

        <View style={styles.totalRow}><Text>Item Total</Text><Text>₹{estimatedSubtotal}</Text></View>
        {deliveryType === 'delivery' && (
          <View style={styles.totalRow}><Text>Delivery</Text><Text>₹{estDelivery}</Text></View>
        )}
        <View style={styles.totalRow}><Text>Platform Fee</Text><Text>₹{estPlatform}</Text></View>
        <View style={[styles.totalRow, styles.grandRow]}>
          <Text style={styles.grandLabel}>Estimated Total</Text>
          <Text style={styles.grandLabel}>₹{estGrandTotal}</Text>
        </View>
        <Text style={styles.estimateNote}>Final total is confirmed by the store when your order is placed.</Text>

        <TouchableOpacity style={styles.placeBtn} onPress={handlePlaceOrder} disabled={placing}>
          <Text style={styles.placeBtnText}>{placing ? 'Placing Order...' : 'Place Order'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18, paddingTop: 50, backgroundColor: colors.white },
  backBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center' },
  title: { fontFamily: fonts.display, fontSize: 16, color: colors.black },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: 14, padding: 11, marginBottom: 9, borderWidth: 1, borderColor: colors.border },
  emoji: { fontSize: 22, width: 30, textAlign: 'center' },
  rowName: { flex: 1, fontSize: 12.5, fontWeight: '600' },
  rowAmt: { fontSize: 12.5, fontWeight: '700' },
  block: { backgroundColor: colors.white, borderRadius: 16, padding: 16, marginVertical: 8, borderWidth: 1, borderColor: colors.border },
  blockLabel: { fontSize: 11.5, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginBottom: 8 },
  toggleRow: { flexDirection: 'row', gap: 8 },
  toggleBtn: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, borderWidth: 1.5, borderColor: colors.border },
  toggleBtnOn: { backgroundColor: colors.black, borderColor: colors.black },
  toggleText: { fontSize: 12.5, fontWeight: '700', color: colors.black },
  toggleTextOn: { color: '#fff' },
  input: { borderWidth: 1.5, borderColor: colors.border, borderRadius: 10, padding: 10, fontSize: 12.5 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, paddingHorizontal: 4 },
  grandRow: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 4, paddingTop: 12 },
  grandLabel: { fontFamily: fonts.display, fontSize: 16, fontWeight: '700' },
  estimateNote: { fontSize: 10.5, color: colors.grey, textAlign: 'center', marginTop: 8, marginBottom: 4 },
  placeBtn: { backgroundColor: colors.green, borderRadius: 16, padding: 16, alignItems: 'center', marginTop: 12 },
  placeBtnText: { color: '#fff', fontFamily: fonts.display, fontWeight: '700', fontSize: 15 },

  lockedContainer: { flex: 1, backgroundColor: colors.bg },
  lockedBody: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  lockCircle: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.teal, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  lockedTitle: { fontFamily: fonts.display, fontSize: 20, color: colors.black, marginBottom: 12 },
  lockedSub: { fontSize: 13, color: colors.grey, textAlign: 'center', lineHeight: 19, marginBottom: 28 },
  lockedBtn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 15, paddingHorizontal: 32 },
  lockedBtnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 14, color: colors.black },
});
