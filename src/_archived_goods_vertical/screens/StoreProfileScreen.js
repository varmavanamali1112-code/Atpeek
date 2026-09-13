import React from 'react';
import { View, Text, TouchableOpacity, Share, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import QRCode from 'react-native-qrcode-svg';
import { colors, fonts } from '../../theme';
import { ChevronLeft, StoreIcon } from '../../components/Icon';
import { MerchantBottomNav } from '../../components/BottomNav';
import { useAppState } from '../../state/AppState';
import { useToast } from '../../components/Toast';
import { getStoreUrl } from '../../config/appConfig';

export default function StoreProfileScreen({ navigation }) {
  const { merchantId, stores } = useAppState();
  const showToast = useToast();
  const myStore = stores.find((s) => s.id === merchantId);
  const storeUrl = getStoreUrl(myStore);

  const copyLink = async () => {
    try {
      await Share.share({ message: storeUrl, url: storeUrl });
    } catch {
      showToast('Could not share the store link');
    }
  };

  const shareLink = async () => {
    try {
      await Share.share({
        message: `Shop from our store on Atpeek 👇\n${storeUrl}`,
        url: storeUrl,
      });
    } catch (err) {
      showToast('Could not open share sheet');
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={[colors.teal, colors.tealDeep]} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn} accessibilityLabel="Go back" accessibilityRole="button">
          <ChevronLeft size={18} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Your Store, Online</Text>
        <View style={{ width: 38 }} />
      </LinearGradient>

      <View style={styles.body}>
        <View style={styles.identityCard}>
          <View style={styles.avatar}><StoreIcon size={26} color={colors.teal} /></View>
          <Text style={styles.storeName}>{myStore?.name || 'Your Store'}</Text>
          <Text style={styles.storeAddr}>{myStore?.address}</Text>
          <View style={[styles.statusPill, { backgroundColor: myStore?.online ? colors.greenSoft : colors.border }]}>
            <Text style={[styles.statusText, { color: myStore?.online ? colors.green : colors.grey }]}>
              {myStore?.online === false ? 'CLOSED' : 'OPEN'}
            </Text>
          </View>
        </View>

        <View style={styles.qrCard}>
          <Text style={styles.qrLabel}>SCAN TO ORDER</Text>
          <View style={styles.qrWrap}>
            <QRCode value={storeUrl} size={170} color={colors.black} backgroundColor="#fff" />
          </View>
          <Text style={styles.qrUrl}>{storeUrl}</Text>
        </View>

        <TouchableOpacity style={styles.actionBtn} onPress={copyLink}>
          <Text style={styles.actionText}>Share Link</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionBtn, styles.actionPrimary]} onPress={shareLink}>
          <Text style={[styles.actionText, styles.actionTextPrimary]}>Share via WhatsApp / Others</Text>
        </TouchableOpacity>
      </View>

      <MerchantBottomNav active="home" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 46, paddingBottom: 22, paddingHorizontal: 20 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontFamily: fonts.display, fontSize: 16, color: '#fff' },
  body: { flex: 1, padding: 18 },
  identityCard: { backgroundColor: colors.white, borderRadius: 18, padding: 20, alignItems: 'center', marginBottom: 16, borderWidth: 1, borderColor: colors.border },
  avatar: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.greenSoft, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  storeName: { fontFamily: fonts.display, fontSize: 16, color: colors.black },
  storeAddr: { fontSize: 12, color: colors.grey, marginTop: 3 },
  statusPill: { marginTop: 10, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 8 },
  statusText: { fontSize: 10.5, fontWeight: '700' },
  qrCard: { backgroundColor: colors.white, borderRadius: 20, padding: 24, alignItems: 'center', marginBottom: 20, borderWidth: 1, borderColor: colors.border },
  qrLabel: { fontSize: 11, fontWeight: '700', color: colors.grey, letterSpacing: 1, marginBottom: 16 },
  qrWrap: { padding: 12, backgroundColor: '#fff', borderRadius: 14 },
  qrUrl: { fontSize: 11, color: colors.grey, marginTop: 14 },
  actionBtn: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginBottom: 10 },
  actionPrimary: { backgroundColor: colors.green, borderColor: colors.green },
  actionText: { fontFamily: fonts.display, fontSize: 13.5, color: colors.black },
  actionTextPrimary: { color: '#fff' },
});
