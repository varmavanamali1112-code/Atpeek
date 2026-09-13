import React from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { ChevronLeft } from '../../components/Icon';
import { useAppState } from '../../state/AppState';

const DELIVERY_STAGES = ['pending', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'completed'];
const PICKUP_STAGES = ['pending', 'accepted', 'preparing', 'ready', 'completed'];
const STAGE_LABEL = {
  pending: 'Confirmed', accepted: 'Accepted', preparing: 'Preparing',
  ready: 'Ready', out_for_delivery: 'Out for Delivery', completed: 'Completed',
  rejected: 'Rejected', cancelled: 'Cancelled',
};

export default function CustomerOrdersScreen({ navigation }) {
  const { customerOrders, customerOrdersError, retryCustomerOrders } = useAppState();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Go back" accessibilityRole="button">
          <ChevronLeft size={17} color={colors.black} />
        </TouchableOpacity>
        <Text style={styles.title}>My Orders</Text>
      </View>

      {customerOrdersError ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>{customerOrdersError}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={retryCustomerOrders}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : customerOrders.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Your orders will appear here.</Text>
        </View>
      ) : (
        <FlatList
          data={customerOrders}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ padding: 18 }}
          renderItem={({ item }) => {
            const isFailed = item.status === 'rejected' || item.status === 'cancelled';
            const stages = item.deliveryType === 'delivery' ? DELIVERY_STAGES : PICKUP_STAGES;
            const stageIndex = stages.indexOf(item.status);
            return (
              <View style={styles.card}>
                <View style={styles.topRow}>
                  <Text style={styles.orderTotal}>₹{item.total}</Text>
                  <Text style={[styles.statusText, isFailed && { color: colors.red }]}>
                    {STAGE_LABEL[item.status] || item.status}
                  </Text>
                </View>
                {item.items.map((line, i) => (
                  <Text key={i} style={styles.lineItem}>{line.name} × {line.qty}</Text>
                ))}
                {!isFailed && (
                  <View style={styles.progressRow}>
                    {stages.map((s, i) => (
                      <View key={s} style={[styles.dot, i <= stageIndex && styles.dotActive]} />
                    ))}
                  </View>
                )}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18, paddingTop: 50, backgroundColor: colors.white },
  backBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center' },
  title: { fontFamily: fonts.display, fontSize: 16, color: colors.black },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyText: { color: colors.grey, fontSize: 13, textAlign: 'center', marginBottom: 18 },
  retryBtn: { backgroundColor: colors.teal, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 13 },
  retryBtnText: { fontSize: 13, fontWeight: '700', color: colors.black },
  card: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 16, padding: 14, marginBottom: 12 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  orderTotal: { fontFamily: fonts.display, fontSize: 15 },
  statusText: { fontSize: 11.5, fontWeight: '700', color: colors.green },
  lineItem: { fontSize: 12, color: colors.black, marginTop: 2 },
  progressRow: { flexDirection: 'row', gap: 6, marginTop: 12 },
  dot: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
  dotActive: { backgroundColor: colors.teal },
});
