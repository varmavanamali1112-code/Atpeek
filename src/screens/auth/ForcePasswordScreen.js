import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { supabase } from '../../supabase/config';
import { translateError } from '../../supabase/data';
import { useAppState } from '../../state/AppState';

// Mirrors Atpeek Hub's forced-password-change screen exactly - a merchant's
// Field-Agent-generated temporary password only ever works once. This
// screen is the only way through to the rest of the app on that first login.
export default function ForcePasswordScreen({ navigation, route }) {
  const { merchantId } = route.params;
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const { setMerchantId, setCurrentMode } = useAppState();

  const handleSetPassword = async () => {
    setError('');
    if (newPassword.length < 6) { setError('Password must be at least 6 characters.'); return; }
    if (newPassword !== confirmPassword) { setError('Passwords do not match.'); return; }
    setSaving(true);
    try {
      const { error: pwErr } = await supabase.auth.updateUser({ password: newPassword });
      if (pwErr) { setError(pwErr.message || 'Could not set password - try logging in again.'); return; }
      const { data: merchant, error: dbErr } = await supabase.rpc('finish_provider_password_change', { p_provider_id: merchantId });
      if (dbErr) { setError(dbErr.message || 'Could not update provider account.'); return; }
      setMerchantId(merchantId);
      setCurrentMode('merchant');
      // Setup is mandatory before reaching Home - this is genuinely the
      // very first login for a brand new merchant, so it always routes
      // here next, never straight to MerchantHome. Goods and Services have
      // genuinely different setup flows.
      const setupScreen = 'SetupServices';
      navigation.reset({ index: 0, routes: [{ name: setupScreen, params: { merchantId } }] });
    } catch (err) {
      setError(translateError(err.message) || 'Could not set password - try logging in again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View><Text style={styles.title}>Create Your Password</Text></View>
        <View style={{ marginTop: 4 }}><Text style={styles.sub}>This is your first time logging in — set a permanent password to continue.</Text></View>
        <View style={{ position: 'relative' }}>
          <TextInput
            style={styles.input}
            placeholder="New Password"
            placeholderTextColor={colors.greyLight}
            secureTextEntry={!showPassword}
            value={newPassword}
            onChangeText={setNewPassword}
          />
          <TouchableOpacity
            style={{ position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center' }}
            onPress={() => setShowPassword((s) => !s)}
          >
            <Text style={{ fontSize: 16 }}>{showPassword ? '🙈' : '👁'}</Text>
          </TouchableOpacity>
        </View>
        <View style={{ position: 'relative' }}>
          <TextInput
            style={styles.input}
            placeholder="Confirm New Password"
            placeholderTextColor={colors.greyLight}
            secureTextEntry={!showPassword}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />
          <TouchableOpacity
            style={{ position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center' }}
            onPress={() => setShowPassword((s) => !s)}
          >
            <Text style={{ fontSize: 16 }}>{showPassword ? '🙈' : '👁'}</Text>
          </TouchableOpacity>
        </View>
        {!!error && <Text style={styles.error}>{error}</Text>}
        <TouchableOpacity style={styles.button} onPress={handleSetPassword} disabled={saving}>
          <Text style={styles.buttonText}>{saving ? 'Saving...' : 'Set Password & Continue'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.navy, justifyContent: 'center', padding: 24 },
  card: { backgroundColor: colors.white, borderRadius: 20, padding: 26 },
  title: { fontFamily: fonts.display, fontSize: 18, color: colors.black, marginBottom: 6 },
  sub: { fontSize: 13, color: colors.grey, marginBottom: 18, lineHeight: 19 },
  input: {
    borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg,
    borderRadius: 14, paddingHorizontal: 15, paddingVertical: 14, fontSize: 15, color: colors.black, marginBottom: 12,
  },
  error: { color: colors.red, fontSize: 12.5, marginBottom: 12 },
  button: { backgroundColor: colors.teal, borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { fontFamily: fonts.display, fontSize: 15, color: colors.black },
});
