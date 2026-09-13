import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { ChevronLeft, ChevronRight, LogoutIcon } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { useAppState } from '../../state/AppState';
import { supabase } from '../../supabase/config';

export default function SettingsScreen({ navigation }) {
  const { customerProfile } = useAppState();
  const showToast = useToast();

  const logout = async () => {
    await supabase.auth.signOut();
    showToast('Logged out ✓');
    navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityLabel="Go back" accessibilityRole="button"><ChevronLeft /></TouchableOpacity>
        <Text style={styles.title}>Settings</Text>
        <View style={{ width: 17 }} />
      </View>

      <View style={{ padding: 18 }}>
        <Text style={styles.sectionLabel}>Account</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Phone Number</Text>
            <Text style={styles.rowValue}>+91 {customerProfile?.phone}</Text>
          </View>
        </View>

        <Text style={[styles.sectionLabel, { marginTop: 20 }]}>About</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.row} onPress={() => navigation.navigate('HelpSupport')}>
            <Text style={styles.rowLabel}>Help &amp; Support</Text>
            <ChevronRight size={15} />
          </TouchableOpacity>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>App Version</Text>
            <Text style={styles.rowValue}>1.0.0</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
          <LogoutIcon size={16} />
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, paddingTop: 50, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { fontFamily: fonts.display, fontSize: 16, color: colors.black },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginBottom: 10 },
  card: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: colors.bg },
  rowLabel: { fontSize: 13.5, fontWeight: '600', color: colors.black },
  rowValue: { fontSize: 13, color: colors.grey },
  logoutBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 24, padding: 15 },
  logoutText: { fontSize: 13.5, fontWeight: '700', color: colors.red },
});
