import React, { useState, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { ChevronLeft, ChevronRight } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { confirmOtp, sendOtp } from '../../supabase/phoneAuth';
import { getCustomerById, createCustomerProfile } from '../../supabase/data';
import { useAppState } from '../../state/AppState';

export default function OtpScreen({ navigation, route }) {
  const { phone } = route.params;
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [verifying, setVerifying] = useState(false);
  const inputs = useRef([]);
  const showToast = useToast();
  const { setPhone: setAppPhone, setCurrentMode, setCustomerProfile } = useAppState();

  const handleChange = (val, idx) => {
    const next = [...digits];
    next[idx] = val;
    setDigits(next);
    if (val && idx < digits.length - 1) inputs.current[idx + 1]?.focus();
  };

  const handleVerify = async () => {
    const code = digits.join('');
    if (code.length < 6) { showToast('Enter the full 6-digit code'); return; }
    setVerifying(true);
    try {
      const user = await confirmOtp(phone, code);
      setAppPhone(phone);

      // Phone/OTP is now customer-only - merchants log in via email/password
      // on a completely separate tab (Field-Agent-issued credentials, not
      // phone-linked). There is deliberately no merchant check here anymore:
      // a phone-authenticated session can never legitimately access merchant
      // data, since merchant rows are keyed by a different Auth UID entirely
      // (enforced by RLS). Routing a customer into MerchantHome from here
      // would only produce a broken screen where every read/write fails
      // permission checks.
      const customer = await getCustomerById(user.id);

      if (customer) {
        setCurrentMode('customer');
        setCustomerProfile({ name: customer.name, phone: customer.phone, savedAddress: customer.savedAddress || '' });
        if (!customer.name?.trim()) {
          navigation.reset({ index: 0, routes: [{ name: 'EnterName', params: { userId: user.id } }] });
        } else {
          navigation.reset({ index: 0, routes: [{ name: 'Discover' }] });
        }
      } else {
        // First-ever login on this number - self-serve customer signup.
        const created = await createCustomerProfile(user.id, phone, '');
        setCurrentMode('customer');
        setCustomerProfile({ name: created?.name || '', phone, savedAddress: '' });
        navigation.reset({ index: 0, routes: [{ name: 'EnterName', params: { userId: user.id } }] });
      }
    } catch (err) {
      showToast(err.message || 'Incorrect code — try again');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    showToast('Resending OTP...');
    try {
      await sendOtp(phone);
      showToast('Code resent ✓');
    } catch (err) {
      showToast(err.message || 'Could not resend - try again');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} accessibilityLabel="Go back" accessibilityRole="button">
          <ChevronLeft size={17} color={colors.black} />
        </TouchableOpacity>
        <Text style={styles.title}>Verify Your Number</Text>
        <Text style={styles.sub}>Code sent to +91 {phone}</Text>
      </View>

      <View style={styles.otpRow}>
        {digits.map((d, i) => (
          <TextInput
            key={i}
            ref={(el) => (inputs.current[i] = el)}
            style={styles.otpBox}
            maxLength={1}
            keyboardType="number-pad"
            value={d}
            onChangeText={(val) => handleChange(val, i)}
          />
        ))}
      </View>

      <TouchableOpacity onPress={handleResend}>
        <Text style={styles.resend}>Didn't get it? <Text style={styles.resendBold}>Resend OTP</Text></Text>
      </TouchableOpacity>

      <View style={{ padding: 24 }}>
        <TouchableOpacity style={styles.primaryBtn} onPress={handleVerify} activeOpacity={0.9} disabled={verifying}>
          <Text style={styles.primaryBtnText}>{verifying ? 'Verifying...' : 'Verify & Continue'}</Text>
          {!verifying && <ChevronRight size={16} color={colors.black} />}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white },
  header: { padding: 22, paddingTop: 40 },
  backBtn: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.border, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  title: { fontFamily: fonts.display, fontSize: 18, color: colors.black, marginBottom: 4 },
  sub: { fontSize: 12.5, color: colors.grey },
  otpRow: { flexDirection: 'row', gap: 8, justifyContent: 'center', marginVertical: 26 },
  otpBox: {
    width: 42, height: 54, borderWidth: 1.5, borderColor: colors.border, borderRadius: 14,
    textAlign: 'center', fontSize: 19, fontWeight: '700', color: colors.black, backgroundColor: colors.bg,
  },
  resend: { textAlign: 'center', fontSize: 12.5, color: colors.grey },
  resendBold: { color: colors.teal, fontWeight: '700' },
  primaryBtn: {
    backgroundColor: colors.teal, borderRadius: 16, paddingVertical: 16, flexDirection: 'row',
    justifyContent: 'center', alignItems: 'center', gap: 8,
  },
  primaryBtnText: { fontFamily: fonts.display, fontSize: 15, color: colors.black },
});
