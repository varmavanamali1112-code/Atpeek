import React, { useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, Modal, Image, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, fonts } from '../../theme';
import { ChevronLeft, PlusIcon, MinusIcon } from '../../components/Icon';
import { MerchantBottomNav } from '../../components/BottomNav';
import { useAppState } from '../../state/AppState';
import { useToast } from '../../components/Toast';
import { getMerchantPaymentQrUrl } from '../../supabase/data';

export default function SalesScreen({ navigation }) {
  const { merchantInventory, recordSale, stores, merchantId } = useAppState();
  const myStore = stores.find((s) => s.id === merchantId);
  const [cart, setCart] = useState({});
  const [billVisible, setBillVisible] = useState(false);
  const [billTotal, setBillTotal] = useState(0);
  const [paymentQrUrl, setPaymentQrUrl] = useState(null);
  const showToast = useToast();

  const inc = (id) => setCart((c) => ({ ...c, [id]: (c[id] || 0) + 1 }));
  const dec = (id) => setCart((c) => {
    const next = { ...c, [id]: (c[id] || 0) - 1 };
    if (next[id] <= 0) delete next[id];
    return next;
  });

  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const cartTotal = Object.entries(cart).reduce((sum, [id, qty]) => {
    const it = merchantInventory.find((x) => x.id === id);
    return sum + it.price * qty;
  }, 0);

  const [generatingBill, setGeneratingBill] = useState(false);

  const generateBill = async () => {
    if (generatingBill) return;
    setGeneratingBill(true);
    const billItems = Object.entries(cart).map(([id, qty]) => {
      const it = merchantInventory.find((x) => x.id === id);
      return { itemId: id, name: it.name, qty, price: it.price };
    });
    try {
      await recordSale(billItems, cartTotal);
      setBillTotal(cartTotal);
      if (myStore?.paymentQrPath) {
        try { setPaymentQrUrl(await getMerchantPaymentQrUrl(merchantId, myStore.paymentQrPath)); }
        catch { setPaymentQrUrl(null); }
      } else setPaymentQrUrl(null);
      setBillVisible(true);
    } catch (err) {
      showToast(err.message || 'Could not save the bill — try again');
    } finally {
      setGeneratingBill(false);
    }
  };

  const closeBill = () => {
    setBillVisible(false);
    setCart({});
    showToast('Bill saved ✓ Stock updated');
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={[colors.teal, colors.tealDeep]} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn} accessibilityLabel="Go back" accessibilityRole="button">
          <ChevronLeft size={18} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Billing</Text>
        <View style={{ width: 38 }} />
      </LinearGradient>

      <FlatList
        data={merchantInventory}
        keyExtractor={(i) => i.id}
        numColumns={3}
        contentContainerStyle={{ padding: 18, paddingBottom: 100 }}
        columnWrapperStyle={{ gap: 10 }}
        renderItem={({ item }) => {
          const qty = cart[item.id] || 0;
          const outOfStock = item.stock <= 0;
          return (
            <TouchableOpacity
              style={[styles.item, outOfStock && { opacity: 0.4 }]}
              disabled={outOfStock}
              onPress={() => inc(item.id)}
              activeOpacity={0.85}
            >
              {qty > 0 && (
                <TouchableOpacity style={styles.badge} onPress={(e) => { e.stopPropagation(); dec(item.id); }}>
                  <Text style={styles.badgeText}>{qty}</Text>
                  <Text style={styles.badgeMinus}>−</Text>
                </TouchableOpacity>
              )}
              <Text style={styles.emoji}>{item.emoji}</Text>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.price}>₹{item.price}</Text>
              {outOfStock && <Text style={styles.outOfStock}>Out of stock</Text>}
            </TouchableOpacity>
          );
        }}
      />

      {cartCount > 0 && (
        <View style={styles.cartBar}>
          <View>
            <Text style={styles.cartTotal}>₹{cartTotal}</Text>
            <Text style={styles.cartSub}>{cartCount} item{cartCount !== 1 ? 's' : ''} in cart</Text>
          </View>
          <TouchableOpacity style={[styles.billBtn, generatingBill && { opacity: 0.6 }]} onPress={generateBill} disabled={generatingBill}>
            <Text style={styles.billBtnText}>{generatingBill ? 'Generating...' : 'Generate Bill'}</Text>
          </TouchableOpacity>
        </View>
      )}

      <Modal visible={billVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalLabel}>Bill Total</Text>
            <Text style={styles.modalAmount}>₹{billTotal}</Text>
            {myStore?.paymentQrPath ? (
              <Image
                source={{ uri: paymentQrUrl }}
                style={styles.qrImage}
                resizeMode="contain"
              />
            ) : (
              <View style={styles.qrPlaceholder}>
                <Text style={{ fontSize: 11, color: colors.grey, textAlign: 'center', paddingHorizontal: 10 }}>
                  No payment QR added yet — add one from Setup so customers can scan to pay
                </Text>
              </View>
            )}
            <Text style={styles.qrCaption}>Customer scans to pay via any UPI app</Text>
            <TouchableOpacity style={styles.doneBtn} onPress={closeBill}>
              <Text style={styles.doneBtnText}>Done — Bill Saved</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <MerchantBottomNav active="sales" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 46, paddingBottom: 22, paddingHorizontal: 20 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontFamily: fonts.display, fontSize: 16, color: '#fff' },
  item: { flex: 1, backgroundColor: colors.white, borderRadius: 16, padding: 10, alignItems: 'center', borderWidth: 1.5, borderColor: colors.border, marginBottom: 10, position: 'relative' },
  emoji: { fontSize: 28 },
  name: { fontSize: 10.5, fontWeight: '600', color: colors.black, marginTop: 6, textAlign: 'center', minHeight: 28 },
  price: { fontSize: 10.5, color: colors.grey, marginTop: 2 },
  outOfStock: { fontSize: 9.5, color: colors.red, fontWeight: '700', marginTop: 2 },
  badge: { position: 'absolute', top: -6, right: -6, backgroundColor: colors.black, borderRadius: 12, minWidth: 34, height: 24, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  badgeMinus: { color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '700', marginTop: -2 },
  cartBar: { position: 'absolute', left: 16, right: 16, bottom: 16, backgroundColor: colors.black, borderRadius: 18, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cartTotal: { color: '#fff', fontFamily: fonts.display, fontSize: 16 },
  cartSub: { color: 'rgba(255,255,255,0.6)', fontSize: 11 },
  billBtn: { backgroundColor: colors.teal, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 11 },
  billBtnText: { color: colors.black, fontFamily: fonts.display, fontWeight: '700', fontSize: 13 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(10,12,14,0.55)', justifyContent: 'center', alignItems: 'center' },
  modalCard: { backgroundColor: colors.white, borderRadius: 22, padding: 26, width: '82%', alignItems: 'center' },
  modalLabel: { fontFamily: fonts.display, fontSize: 15, fontWeight: '700' },
  modalAmount: { fontFamily: fonts.display, fontSize: 26, marginTop: 6 },
  qrPlaceholder: { width: 150, height: 150, backgroundColor: colors.bg, borderRadius: 14, marginVertical: 16, justifyContent: 'center', alignItems: 'center' },
  qrImage: { width: 150, height: 150, borderRadius: 14, marginVertical: 16 },
  qrCaption: { fontSize: 11, color: colors.grey, marginBottom: 16 },
  doneBtn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 14, width: '100%', alignItems: 'center' },
  doneBtnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 14, color: colors.black },
});
