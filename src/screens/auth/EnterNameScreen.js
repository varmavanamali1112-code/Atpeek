import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { ChevronRight } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { updateCustomerProfile } from '../../supabase/data';
import { useAppState } from '../../state/AppState';

/**
 * Shown once, right after a customer's first successful OTP verification
 * (or any later login where their name is still blank - createCustomerProfile
 * previously had no way to collect this at all, so every existing customer
 * signed up before this screen existed will also land here once, not just
 * brand-new ones).
 */
export default function EnterNameScreen({ navigation, route }) {
  const { userId } = route.params;
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const showToast = useToast();
  const { setCustomerProfile, phone } = useAppState();

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) { showToast('Please enter your name'); return; }
    if (trimmed.length > 100) { showToast('Name is too long'); return; }
    setSaving(true);
    try {
      await updateCustomerProfile(userId, { name: trimmed });
      setCustomerProfile({ name: trimmed, phone, savedAddress: '' });
      navigation.reset({ index: 0, routes: [{ name: 'Discover' }] });
    } catch (err) {
      showToast(err.message || 'Could not save your name');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>What should we call you?</Text>
      <Text style={styles.sub}>This is the name service providers will see when you post a request.</Text>
      <TextInput
        style={styles.input}
        placeholder="Your name"
        value={name}
        onChangeText={setName}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={save}
      />
      <TouchableOpacity style={[styles.btn, saving && styles.btnBusy]} onPress={save} disabled={saving}>
        <Text style={styles.btnText}>{saving ? 'Saving...' : 'Continue'}</Text>
        {!saving && <ChevronRight size={16} color={colors.black} />}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 24, justifyContent: 'center' },
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.black, marginBottom: 8 },
  sub: { fontSize: 13.5, color: colors.grey, lineHeight: 20, marginBottom: 28 },
  input: {
    borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white,
    borderRadius: 14, padding: 16, fontSize: 16, marginBottom: 20,
  },
  btn: {
    backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  btnBusy: { opacity: 0.6 },
  btnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 15, color: colors.black },
});
