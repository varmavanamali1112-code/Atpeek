import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, fonts } from '../../theme';
import { MerchantBottomNav } from '../../components/BottomNav';
import ToggleSwitch from '../../components/ToggleSwitch';
import { useAppState } from '../../state/AppState';
import { useToast } from '../../components/Toast';
import {
  StoreIcon, ProfileIcon, CartIcon, InventoryIcon, ChartIcon, HandshakeIcon, TicketIcon, ChevronRight,
} from '../../components/Icon';

export default function MerchantHomeScreen({ navigation }) {
  const { merchantId, stores, merchantInventory, merchantSales, merchantOrders, merchantOnline, setMerchantOnline } = useAppState();
  const showToast = useToast();

  const myStore = stores.find((s) => s.id === merchantId);
  const lowStock = merchantInventory.filter((it) => it.stock <= it.threshold);
  const pendingOrderCount = merchantOrders.filter((o) => o.status === 'pending').length;

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todaySales = merchantSales
    .filter((s) => s.ts >= todayStart.getTime())
    .reduce((sum, s) => sum + s.total, 0);

  return (
    <View style={styles.container}>
      <LinearGradient colors={[colors.teal, colors.tealDeep]} style={styles.header}>
        <TouchableOpacity style={styles.statusRow} onPress={() => setMerchantOnline(!merchantOnline)}>
          <View style={styles.statusLeft}>
            <View style={[styles.statusDot, !merchantOnline && styles.statusDotOff]} />
            <View>
              <Text style={styles.statusTitle}>{merchantOnline ? 'Online — Accepting Orders' : 'Offline — Paused for Now'}</Text>
              <Text style={styles.statusSub}>
                {myStore?.exclusive ? "Visible to customers since you're Exclusive" : 'Toggle when you can (or can\'t) take new orders'}
              </Text>
            </View>
          </View>
          <ToggleSwitch value={merchantOnline} onValueChange={setMerchantOnline} onColor={colors.green} />
        </TouchableOpacity>

        <View style={styles.topRow}>
          <View style={styles.identity}>
            <View style={styles.avatar}><StoreIcon size={24} /></View>
            <View>
              <Text style={styles.shopName}>{myStore?.name || 'Your Shop'}</Text>
              <Text style={styles.shopAddr}>{myStore?.address || ''}</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.navigate('Profile')}>
            <ProfileIcon size={17} />
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={styles.statRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Today's Sales</Text>
            <Text style={[styles.statValue, { color: colors.green }]}>₹{todaySales.toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Low Stock Items</Text>
            <Text style={[styles.statValue, { color: colors.red }]}>{lowStock.length}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.exclCard}
          onPress={() => showToast(myStore?.exclusive ? 'You hold exclusivity for your category' : 'Not currently exclusive — ask your Atpeek rep to activate it')}
        >
          <View style={styles.exclLeft}>
            <View style={styles.exclIcon}><Text style={{ fontSize: 18 }}>⭐</Text></View>
            <View>
              <Text style={styles.exclTitle}>Regional Exclusivity</Text>
              <Text style={styles.exclSub}>
                {myStore?.exclusive ? 'Only shop customers see nearby in your category' : 'Not active for your shop yet'}
              </Text>
            </View>
          </View>
          <View style={[styles.activePill, !myStore?.exclusive && styles.inactivePill]}>
            <Text style={[styles.activePillText, !myStore?.exclusive && styles.inactivePillText]}>
              {myStore?.exclusive ? 'ACTIVE' : 'NOT ACTIVE'}
            </Text>
          </View>
        </TouchableOpacity>

        <Text style={styles.sectionLabel}>Run Your Shop</Text>
        <View style={styles.tileGrid}>
          <Tile icon={<CartIcon size={19} color={colors.gold} />} bg={colors.goldSoft} label="Sales" caption="Bill a customer" onPress={() => navigation.navigate('Sales')} />
          <Tile icon={<InventoryIcon size={19} />} bg="#CDE4FF" label="Inventory" caption={`${merchantInventory.length} items · ${lowStock.length} low`} badge={lowStock.length} onPress={() => navigation.navigate('Inventory')} />
          <Tile icon={<ChartIcon size={19} />} bg="#E6D9FF" label="Overview" caption="Profit & loss" onPress={() => navigation.navigate('Overview')} />
          <Tile icon={<TicketIcon size={19} />} bg="#FFD3EC" label="Orders" caption="From your store link" badge={pendingOrderCount} onPress={() => navigation.navigate('MerchantOrders')} />
        </View>

        {/* "Grow Your Reach" / Share My Store Link intentionally hidden -
            no public storefront page is being deployed for now. A real
            customer app will replace this later; re-enable by uncommenting
            once that's ready, rather than rebuilding it from scratch. */}
      </ScrollView>

      <MerchantBottomNav active="home" />
    </View>
  );
}

function Tile({ icon, bg, label, caption, badge, onPress }) {
  return (
    <TouchableOpacity style={styles.tile} onPress={onPress} activeOpacity={0.9}>
      {!!badge && <View style={styles.tileBadge}><Text style={styles.tileBadgeText}>{badge}</Text></View>}
      <View style={[styles.tileIconWrap, { backgroundColor: bg }]}>{icon}</View>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileCaption}>{caption}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { paddingTop: 46, paddingHorizontal: 20, paddingBottom: 60 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 14, padding: 11, marginBottom: 16 },
  statusLeft: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1 },
  statusDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#2ECC71' },
  statusDotOff: { backgroundColor: colors.greyLight },
  statusTitle: { color: '#fff', fontSize: 12.5, fontWeight: '700' },
  statusSub: { color: 'rgba(255,255,255,0.7)', fontSize: 9.5, marginTop: 1 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  avatar: { width: 50, height: 50, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.18)', justifyContent: 'center', alignItems: 'center' },
  shopName: { fontFamily: fonts.display, fontSize: 17, color: '#fff' },
  shopAddr: { fontSize: 11.5, color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)', justifyContent: 'center', alignItems: 'center' },
  scroll: { flex: 1, marginTop: -42, paddingHorizontal: 18 },
  statRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  statCard: { flex: 1, backgroundColor: colors.white, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.border },
  statLabel: { fontSize: 10.5, color: colors.grey, fontWeight: '600', marginBottom: 6 },
  statValue: { fontFamily: fonts.display, fontSize: 18 },
  exclCard: { backgroundColor: colors.white, borderRadius: 18, padding: 16, marginBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  exclLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  exclIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.goldSoft, justifyContent: 'center', alignItems: 'center' },
  exclTitle: { fontFamily: fonts.display, fontSize: 13.5, color: colors.black },
  exclSub: { fontSize: 10.5, color: colors.grey, marginTop: 1, maxWidth: 170 },
  activePill: { backgroundColor: colors.greenSoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  activePillText: { color: colors.green, fontSize: 10, fontWeight: '700' },
  inactivePill: { backgroundColor: colors.bg },
  inactivePillText: { color: colors.grey },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginBottom: 10, marginTop: 4 },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 6 },
  tile: { width: '47.5%', backgroundColor: colors.white, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.border, minHeight: 98 },
  tileIconWrap: { width: 38, height: 38, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
  tileLabel: { fontFamily: fonts.display, fontSize: 13.5, color: colors.black, marginTop: 10 },
  tileCaption: { fontSize: 10.5, color: colors.grey, marginTop: 2 },
  tileBadge: { position: 'absolute', top: 12, right: 12, backgroundColor: colors.red, borderRadius: 10, minWidth: 19, height: 19, paddingHorizontal: 5, justifyContent: 'center', alignItems: 'center' },
  tileBadgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  storeLinkBanner: { backgroundColor: colors.green, borderRadius: 18, padding: 17, marginBottom: 20 },
  storeLinkTitle: { fontFamily: fonts.display, fontSize: 14.5, color: '#fff' },
  storeLinkCaption: { fontSize: 11, color: 'rgba(255,255,255,0.85)', marginTop: 5, lineHeight: 16 },
  storeLinkCta: { marginTop: 12, backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 13, paddingVertical: 8, borderRadius: 10, alignSelf: 'flex-start' },
  storeLinkCtaText: { color: '#fff', fontSize: 11.5, fontWeight: '700' },
});
