import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { CustomerBottomNav, ServiceProviderBottomNav } from '../../components/BottomNav';
import { useAppState } from '../../state/AppState';
import { useToast } from '../../components/Toast';
import { StoreIcon, BagIcon, ChevronRight, LogoutIcon, CheckDocIcon, PhoneCallIcon, CommunityIcon, InventoryIcon, HandshakeIcon, ChartIcon } from '../../components/Icon';
import { supabase } from '../../supabase/config';

export default function ProfileScreen({ navigation }) {
  const { currentMode, customerProfile, stores, merchantId } = useAppState();
  const showToast = useToast();
  const isMerchant = currentMode === 'merchant';
  const myStore = stores.find((s) => s.id === merchantId);

  const logout = async () => {
    // Both provider (email/password) and customer (phone/OTP) sessions are
    // Supabase sessions. One sign-out call clears either session.
    await supabase.auth.signOut();
    showToast('Logged out ✓');
    navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.avatarBig}><Text style={styles.avatarText}>{(isMerchant ? myStore?.name : customerProfile.name)?.charAt(0) || '?'}</Text></View>
        <View>
          <Text style={styles.name}>{isMerchant ? (myStore?.name || 'Your Business') : customerProfile.name}</Text>
          <Text style={styles.phone}>{isMerchant ? (myStore?.phone || '') : `+91 ${customerProfile.phone}`}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 24 }}>
        {isMerchant && !!myStore && (
          <>
            <Text style={styles.sectionLabel}>Your Services</Text>
            <View style={styles.menuCard}>
              <TouchableOpacity style={styles.menuRow} onPress={() => navigation.navigate('MyServices')}>
                <View style={styles.menuIcon}><InventoryIcon size={17} color={colors.black} /></View>
                <Text style={styles.menuText}>Manage My Services</Text>
                <ChevronRight size={15} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.menuRow} onPress={() => navigation.navigate('EditProviderProfile')}>
                <View style={styles.menuIcon}><CheckDocIcon size={17} color={colors.black} /></View>
                <Text style={styles.menuText}>Edit My Profile</Text>
                <ChevronRight size={15} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.menuRow} onPress={() => navigation.navigate('ServiceBusiness')}>
                <View style={styles.menuIcon}><ChartIcon size={17} color={colors.black} /></View>
                <Text style={styles.menuText}>Business Given</Text>
                <ChevronRight size={15} />
              </TouchableOpacity>
            </View>
          </>
        )}

        {!isMerchant && (
          <>
            <Text style={styles.sectionLabel}>Orders & Addresses</Text>
            <View style={styles.menuCard}>
              <TouchableOpacity style={styles.menuRow} onPress={() => navigation.navigate('CustomerOrders')}>
                <View style={styles.menuIcon}><BagIcon size={17} color={colors.black} /></View>
                <Text style={styles.menuText}>My Orders</Text>
                <ChevronRight size={15} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.menuRow} onPress={() => navigation.navigate('MyRequests')}>
                <View style={styles.menuIcon}><HandshakeIcon size={17} color={colors.black} /></View>
                <Text style={styles.menuText}>My Service Requests</Text>
                <ChevronRight size={15} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.menuRow} onPress={() => navigation.navigate('SavedLocations')}>
                <View style={styles.menuIcon}><StoreIcon size={17} color={colors.black} /></View>
                <Text style={styles.menuText}>Saved Locations</Text>
                <ChevronRight size={15} />
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionLabel}>General</Text>
            <View style={styles.menuCard}>
              <TouchableOpacity style={styles.menuRow} onPress={() => navigation.navigate('Notifications')}>
                <View style={styles.menuIcon}><CommunityIcon size={17} color={colors.black} /></View>
                <Text style={styles.menuText}>Notifications</Text>
                <ChevronRight size={15} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.menuRow} onPress={() => navigation.navigate('HelpSupport')}>
                <View style={styles.menuIcon}><PhoneCallIcon size={17} color={colors.black} /></View>
                <Text style={styles.menuText}>Help &amp; Support</Text>
                <ChevronRight size={15} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.menuRow} onPress={() => navigation.navigate('Settings')}>
                <View style={styles.menuIcon}><CheckDocIcon size={17} color={colors.black} /></View>
                <Text style={styles.menuText}>Settings</Text>
                <ChevronRight size={15} />
              </TouchableOpacity>
            </View>
          </>
        )}

        <Text style={styles.sectionLabel}>Account</Text>
        <View style={styles.menuCard}>
          <TouchableOpacity style={styles.menuRow} onPress={() => showToast('Opening Manage Profile (preview)')}>
            <Text style={styles.menuText}>Manage Profile</Text>
            <ChevronRight size={15} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.menuRow} onPress={() => showToast('Opening Terms & Conditions (preview)')}>
            <Text style={styles.menuText}>Terms & Conditions</Text>
            <ChevronRight size={15} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.menuRow} onPress={logout}>
            <View style={styles.menuIcon}><LogoutIcon size={17} /></View>
            <Text style={[styles.menuText, { color: colors.red }]}>Log Out</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {isMerchant ? <ServiceProviderBottomNav active="profile" /> : <CustomerBottomNav active="profile" />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { backgroundColor: colors.white, padding: 20, paddingTop: 54, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  avatarBig: { width: 58, height: 58, borderRadius: 18, backgroundColor: colors.teal, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#fff', fontFamily: fonts.display, fontSize: 22 },
  name: { fontFamily: fonts.display, fontSize: 16, color: colors.black },
  phone: { fontSize: 12, color: colors.grey, marginTop: 2 },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginTop: 16, marginBottom: 8 },
  exclCard: { backgroundColor: colors.navy, borderRadius: 18, padding: 18 },
  exclTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  exclTitle: { fontFamily: fonts.display, fontSize: 13.5, color: '#fff' },
  statusBadge: { backgroundColor: colors.teal, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  statusBadgeOff: { backgroundColor: 'rgba(255,255,255,0.15)' },
  statusBadgeText: { color: colors.black, fontSize: 10, fontWeight: '700' },
  exclFoot: { fontSize: 11, color: 'rgba(255,255,255,0.75)', lineHeight: 16 },
  menuCard: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 16, overflow: 'hidden' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  menuIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center' },
  menuText: { flex: 1, fontSize: 13.5, fontWeight: '600', color: colors.black },
  lockedBadge: { backgroundColor: colors.bg, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  lockedBadgeText: { fontSize: 10.5, fontWeight: '700', color: colors.grey },
  docStatus: { fontSize: 10, fontWeight: '700', marginTop: 2 },
  signedBadge: { backgroundColor: colors.green, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, marginRight: 6 },
  signedText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  kamCard: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 18, padding: 16 },
  kamTop: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 14 },
  kamAvatar: { width: 46, height: 46, borderRadius: 14, backgroundColor: colors.teal, justifyContent: 'center', alignItems: 'center' },
  kamAvatarText: { color: '#fff', fontFamily: fonts.display, fontSize: 17 },
  kamName: { fontFamily: fonts.display, fontSize: 13.5, color: colors.black },
  kamRole: { fontSize: 10.5, color: colors.grey, marginTop: 1 },
  kamActions: { flexDirection: 'row', gap: 8 },
  kamBtn: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, padding: 10, borderRadius: 11 },
  kamCall: { backgroundColor: colors.green },
  kamCallText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  kamMsg: { backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.border },
  kamMsgText: { color: colors.black, fontSize: 12, fontWeight: '700' },
});
