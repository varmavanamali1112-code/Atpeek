import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Modal, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, fonts } from '../../theme';
import { ChevronLeft } from '../../components/Icon';
import { MerchantBottomNav } from '../../components/BottomNav';
import { useAppState } from '../../state/AppState';
import { useToast } from '../../components/Toast';

const PERIOD_MS = { day: 86400000, week: 7 * 86400000, month: 30 * 86400000 };

export default function OverviewScreen({ navigation }) {
  const { merchantSales, merchantExpenses, addExpense } = useAppState();
  const [period, setPeriod] = useState('day');
  const [expenseVisible, setExpenseVisible] = useState(false);
  const [note, setNote] = useState('');
  const [amount, setAmount] = useState('');
  const showToast = useToast();

  const now = Date.now();
  const cutoff = now - PERIOD_MS[period];
  const inflow = merchantSales.filter((s) => s.ts >= cutoff).reduce((sum, s) => sum + s.total, 0);
  const outflow = merchantExpenses.filter((e) => e.ts >= cutoff).reduce((sum, e) => sum + e.amount, 0);
  const profit = inflow - outflow;

  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const start = d.getTime();
    const end = start + 86400000;
    const dayTotal = merchantSales.filter((s) => s.ts >= start && s.ts < end).reduce((sum, s) => sum + s.total, 0);
    days.push({ label: i === 0 ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' }), total: dayTotal });
  }
  const maxVal = Math.max(1, ...days.map((d) => d.total));

  const saveExpense = () => {
    const amt = parseFloat(amount) || 0;
    if (!note.trim() || amt <= 0) { showToast('Enter a note and amount'); return; }
    addExpense(note.trim(), amt);
    setExpenseVisible(false);
    setNote('');
    setAmount('');
    showToast('Expense added ✓');
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={[colors.teal, colors.tealDeep]} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn} accessibilityLabel="Go back" accessibilityRole="button">
          <ChevronLeft size={18} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Business Overview</Text>
        <View style={{ width: 38 }} />
      </LinearGradient>

      <View style={styles.toggleRow}>
        {['day', 'week', 'month'].map((p) => (
          <TouchableOpacity
            key={p}
            style={[styles.toggleItem, period === p && styles.toggleItemOn]}
            onPress={() => setPeriod(p)}
          >
            <Text style={[styles.toggleText, period === p && styles.toggleTextOn]}>
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={styles.card}>
          <View style={styles.cardTop}>
            <View>
              <Text style={styles.cardLabel}>Inflow ({period})</Text>
              <Text style={[styles.cardValue, { color: colors.green }]}>₹{inflow.toLocaleString('en-IN')}</Text>
            </View>
            <View>
              <Text style={styles.cardLabel}>Outflow ({period})</Text>
              <Text style={[styles.cardValue, { color: colors.red }]}>₹{outflow.toLocaleString('en-IN')}</Text>
            </View>
          </View>
          <View style={styles.profitRow}>
            <Text style={styles.profitLabel}>Profit</Text>
            <Text style={[styles.profitValue, { color: profit >= 0 ? colors.green : colors.red }]}>
              {profit >= 0 ? '+' : ''} ₹{profit.toLocaleString('en-IN')}
            </Text>
          </View>
          <View style={styles.barsRow}>
            {days.map((d, i) => (
              <View key={i} style={styles.barCol}>
                <View style={[styles.bar, { height: Math.max(4, (d.total / maxVal) * 70) }]} />
                <Text style={styles.barLabel}>{d.label}</Text>
              </View>
            ))}
          </View>
        </View>

        <TouchableOpacity style={styles.addExpBtn} onPress={() => setExpenseVisible(true)}>
          <Text style={styles.addExpText}>+ Add Expense (Outflow)</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={expenseVisible} transparent animationType="slide">
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Add Expense</Text>
            <TextInput style={styles.input} placeholder="What was it for?" value={note} onChangeText={setNote} />
            <TextInput style={styles.input} placeholder="Amount (₹)" keyboardType="numeric" value={amount} onChangeText={setAmount} />
            <TouchableOpacity style={styles.saveBtn} onPress={saveExpense}>
              <Text style={styles.saveBtnText}>Save Expense</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setExpenseVisible(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <MerchantBottomNav active="reports" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 46, paddingBottom: 22, paddingHorizontal: 20 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontFamily: fonts.display, fontSize: 16, color: '#fff' },
  toggleRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, paddingTop: 14 },
  toggleItem: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 10, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border },
  toggleItemOn: { backgroundColor: colors.black, borderColor: colors.black },
  toggleText: { fontSize: 12, fontWeight: '700', color: colors.black },
  toggleTextOn: { color: '#fff' },
  card: { margin: 18, backgroundColor: colors.white, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.border },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between' },
  cardLabel: { fontSize: 11, color: colors.grey, fontWeight: '600' },
  cardValue: { fontSize: 19, fontWeight: '700', marginTop: 4 },
  profitRow: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.border, borderStyle: 'dashed', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  profitLabel: { fontSize: 12, color: colors.grey, fontWeight: '600' },
  profitValue: { fontFamily: fonts.display, fontSize: 18 },
  barsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 80, marginTop: 16 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 4 },
  bar: { width: '100%', backgroundColor: colors.teal, borderRadius: 5, minHeight: 3 },
  barLabel: { fontSize: 9, color: colors.grey },
  addExpBtn: { marginHorizontal: 18, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, borderStyle: 'dashed', alignItems: 'center' },
  addExpText: { fontSize: 12, fontWeight: '700', color: colors.grey },
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(10,12,14,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22 },
  sheetTitle: { fontFamily: fonts.display, fontSize: 15, fontWeight: '700', marginBottom: 16 },
  input: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: 12, padding: 12, fontSize: 13.5, marginBottom: 13 },
  saveBtn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginBottom: 8 },
  saveBtnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 15 },
  cancelText: { textAlign: 'center', color: colors.grey, fontSize: 12.5, fontWeight: '700', padding: 4 },
});
