import React, { useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, fonts } from '../../theme';
import { ChevronLeft } from '../../components/Icon';
import { MerchantBottomNav } from '../../components/BottomNav';
import { useAppState } from '../../state/AppState';
import { useToast } from '../../components/Toast';

const STATUS_LABEL = {
  pending: 'NEW', accepted: 'ACCEPTED', preparing: 'PREPARING',
  ready: 'READY', out_for_delivery: 'OUT FOR DELIVERY', completed: 'COMPLETED',
  rejected: 'REJECTED', cancelled: 'CANCELLED',
};
const STATUS_COLOR = {
  pending: colors.red, accepted: colors.gold, preparing: '#6A3FBF',
  ready: colors.green, out_for_delivery: colors.teal, completed: colors.grey,
  rejected: colors.red, cancelled: colors.grey,
};
// What action(s) are available from each current status - matches the real
// transitions enforced server-side in functions/orders.js, not a UI guess.
// "ready" branches by deliveryType: pickup orders go straight to Complete,
// delivery orders get an Out for Delivery step first - matching the spec's
// rule that pickup orders should never show delivery-only states.
function getNextActions(order) {
  const base = {
    pending: [{ to: 'accepted', label: 'Accept', primary: true }, { to: 'rejected', label: 'Reject' }],
    accepted: [{ to: 'preparing', label: 'Start Preparing', primary: true }, { to: 'cancelled', label: 'Cancel' }],
    preparing: [{ to: 'ready', label: 'Mark Ready', primary: true }],
    out_for_delivery: [{ to: 'completed', label: 'Mark Delivered', primary: true }],
  };
  if (order.status === 'ready') {
    return order.deliveryType === 'delivery'
      ? [{ to: 'out_for_delivery', label: 'Out for Delivery', primary: true }, { to: 'completed', label: 'Complete Order' }]
      : [{ to: 'completed', label: 'Complete Order', primary: true }];
  }
  return base[order.status];
}

export default function MerchantOrdersScreen({ navigation }) {
  const { merchantOrders, updateOrderStatus, merchantDataError, retryMerchantData } = useAppState();
  const [busyId, setBusyId] = useState(null);
  const showToast = useToast();

  const active = merchantOrders.filter((o) => !['completed', 'rejected', 'cancelled'].includes(o.status));
  const past = merchantOrders.filter((o) => ['completed', 'rejected', 'cancelled'].includes(o.status));
  const sorted = [...active, ...past];

  const handleAction = async (orderId, nextStatus) => {
    setBusyId(orderId);
    try {
      await updateOrderStatus(orderId, nextStatus);
      showToast(nextStatus === 'completed' ? 'Order completed — sale recorded ✓' : `Order marked ${nextStatus}`);
    } catch (err) {
      showToast(err.message || 'Could not update order');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={[colors.teal, colors.tealDeep]} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn} accessibilityLabel="Go back" accessibilityRole="button">
          <ChevronLeft size={18} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Orders</Text>
        <View style={{ width: 38 }} />
      </LinearGradient>

      {merchantDataError ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>{merchantDataError}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={retryMerchantData}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : sorted.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Your orders will appear here.</Text>
        </View>
      ) : (
        <FlatList
          data={sorted}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ padding: 18, paddingBottom: 100 }}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.topRow}>
                <View>
                  <Text style={styles.custName}>{item.customerName}</Text>
                  <Text style={styles.address}>{item.address}</Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: STATUS_COLOR[item.status] }]}>
                  <Text style={styles.statusText}>{STATUS_LABEL[item.status] || item.status}</Text>
                </View>
              </View>
              {item.items.map((line, i) => (
                <Text key={i} style={styles.lineItem}>{line.name} × {line.qty}</Text>
              ))}
              <Text style={styles.total}>₹{item.total}</Text>
              {getNextActions(item) && (
                <View style={styles.actionsRow}>
                  {getNextActions(item).map((action) => (
                    <TouchableOpacity
                      key={action.to}
                      style={[styles.actionBtn, action.primary ? styles.actionPrimary : styles.actionSecondary]}
                      disabled={busyId === item.id}
                      onPress={() => handleAction(item.id, action.to)}
                    >
                      <Text style={[styles.actionText, action.primary && styles.actionTextPrimary]}>
                        {busyId === item.id ? '...' : action.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          )}
        />
      )}
      <MerchantBottomNav active="home" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 46, paddingBottom: 22, paddingHorizontal: 20 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontFamily: fonts.display, fontSize: 16, color: '#fff' },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  emptyText: { color: colors.grey, fontSize: 13, textAlign: 'center', marginBottom: 18 },
  retryBtn: { backgroundColor: colors.teal, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 13 },
  retryBtnText: { fontSize: 13, fontWeight: '700', color: colors.black },
  card: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 16, padding: 14, marginBottom: 12 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  custName: { fontWeight: '700', fontSize: 13.5, color: colors.black },
  address: { fontSize: 11, color: colors.grey, marginTop: 2, maxWidth: 200 },
  statusPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7 },
  statusText: { color: '#fff', fontSize: 9.5, fontWeight: '700' },
  lineItem: { fontSize: 12, color: colors.black, marginTop: 2 },
  total: { fontFamily: fonts.display, fontSize: 15, marginTop: 8 },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  actionBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  actionPrimary: { backgroundColor: colors.black },
  actionSecondary: { backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.border },
  actionText: { fontSize: 12, fontWeight: '700', color: colors.black },
  actionTextPrimary: { color: '#fff' },
});
