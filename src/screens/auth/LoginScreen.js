import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, fonts } from '../../theme';
import { StoreIcon, PinIcon, StarIcon, ChevronRight } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { supabase } from '../../supabase/config';
import { translateError } from '../../supabase/data';
import { sendOtp } from '../../supabase/phoneAuth'; // customer/OTP path - now Supabase-native, no reCAPTCHA needed
import { useAppState } from '../../state/AppState';

const { height } = Dimensions.get('window');

const slides = [
  { Icon: StoreIcon, title: 'Your Services,\nFully in Your Hands', sub: 'Manage your services, respond to nearby requests, and turn accepted quotes into completed business.' },
  { Icon: PinIcon, title: 'Discovered by\nCustomers Nearby', sub: 'Get discovered by customers looking for trusted professionals in your neighbourhood.' },
  { Icon: StarIcon, title: 'Be the Only One\nThey See First', sub: 'Build trust with verified profiles, clear quotes, and reliable service updates.' },
];

// Merchant accounts are created only through Atpeek Hub (Field Agent
// onboarding) - never self-signup - so email/password with a forced
// first-login password change is the right model here, matching Hub's
// own employee login exactly. Customer/phone-OTP stays as its own separate
// mode, deliberately deprioritized until the customer-facing launch date
// is actually decided - the code is still real and still here, just not
// the default screen anymore.
//
// The Merchant/Customer toggle is hidden for now (per request) - instead
// this single field auto-detects which flow to show based on what's
// typed: an '@' means email/provider login, all digits means a phone
// number/customer login. Nothing is chosen manually anymore.
export default function LoginScreen({ navigation }) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotPasswordMode, setForgotPasswordMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSending, setForgotSending] = useState(false);
  const [sending, setSending] = useState(false);
  const showToast = useToast();
  const { setMerchantId, setCurrentMode } = useAppState();

  const isEmailLike = inputValue.includes('@');
  const isPhoneLike = /^\d+$/.test(inputValue) && inputValue.length > 0;

  useEffect(() => {
    const iv = setInterval(() => setSlideIdx((i) => (i + 1) % slides.length), 3000);
    return () => clearInterval(iv);
  }, []);

  const handleMerchantLogin = async () => {
    const email = inputValue;
    if (!email.trim() || password.length < 1) {
      showToast('Enter your email and password');
      return;
    }
    setSending(true);
    try {
      const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(), password,
      });
      if (authErr) {
        showToast(authErr.message.includes('Invalid') ? 'Incorrect email or password.' : (translateError(authErr.message) || 'Could not sign in.'));
        return;
      }
      const { data: merchant, error: merchantErr } = await supabase
        .from('merchants').select('*').eq('id', authData.user.id).maybeSingle();
      if (merchantErr || !merchant) {
        await supabase.auth.signOut();
        showToast('This account is not set up as a service provider - contact your Atpeek representative.');
        return;
      }
      if (merchant.verification_status === 'rejected') {
        await supabase.auth.signOut();
        showToast(
          merchant.rejection_reason
            ? `Your account could not be verified: ${merchant.rejection_reason}. Contact your Atpeek representative.`
            : 'Your account could not be verified. Contact your Atpeek representative.'
        );
        return;
      }
      setMerchantId(authData.user.id);
      setCurrentMode('merchant');
      if (merchant.must_change_password) {
        // First login ever on a Field-Agent-created account - the temporary
        // password Hub generated only works exactly once.
        navigation.navigate('ForcePassword', { merchantId: authData.user.id });
      } else if (!merchant.setup_complete) {
        // Setup Store is mandatory before reaching Home - covers the case
        // of a merchant who already changed their password but never
        // finished setup (e.g., closed the app mid-way). Goods and
        // Services have genuinely different setup flows.
        const setupScreen = 'SetupServices';
        navigation.reset({ index: 0, routes: [{ name: setupScreen, params: { merchantId: authData.user.id } }] });
      } else {
        const homeScreen = 'ServiceProviderHome';
        navigation.reset({ index: 0, routes: [{ name: homeScreen }] });
      }
    } catch (err) {
      showToast(translateError(err.message) || 'Could not sign in.');
    } finally {
      setSending(false);
    }
  };

  const handleForgotPasswordSubmit = async () => {
    if (!forgotEmail.trim()) {
      showToast('Enter your email');
      return;
    }
    setForgotSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('request-merchant-password-reset', { body: { email: forgotEmail.trim() } });
      if (error) throw error;
      showToast(data?.message || 'Request submitted.');
      setForgotPasswordMode(false);
      setForgotEmail('');
    } catch (err) {
      showToast(translateError(err.message) || 'Could not submit the request.');
    } finally {
      setForgotSending(false);
    }
  };

  const handleSendOtp = async () => {
    if (inputValue.length !== 10) {
      showToast('Enter a valid 10-digit number');
      return;
    }
    setSending(true);
    try {
      await sendOtp(inputValue);
      navigation.navigate('Otp', { phone: inputValue });
    } catch (err) {
      showToast(translateError(err.message) || 'Could not send OTP — check the SMS provider setup in Supabase Auth');
    } finally {
      setSending(false);
    }
  };

  const Slide = slides[slideIdx].Icon;

  return (
    <View style={styles.container}>
      <LinearGradient colors={[colors.teal, colors.tealDeep, colors.tealDark]} style={styles.carousel}>
        <View style={styles.iconWrap}>
          <Slide size={36} color="#fff" />
        </View>
        <View><Text style={styles.title}>{slides[slideIdx].title}</Text></View>
        <View style={{ marginTop: 4 }}><Text style={styles.sub}>{slides[slideIdx].sub}</Text></View>
        <View style={styles.dotsRow}>
          {slides.map((_, i) => (
            <View key={i} style={[styles.dot, i === slideIdx && styles.dotOn]} />
          ))}
        </View>
      </LinearGradient>

      <View style={styles.authCard}>
        {forgotPasswordMode ? (
          <>
            <Text style={styles.authTitle}>Forgot Password</Text>
            <Text style={styles.authSub}>Enter your email - your Atpeek representative will be notified and can reset your password.</Text>
            <TextInput
              style={[styles.textInput, { marginBottom: 16 }]}
              placeholder="you@merchants.atpeek.in"
              placeholderTextColor={colors.greyLight}
              autoCapitalize="none"
              keyboardType="email-address"
              value={forgotEmail}
              onChangeText={setForgotEmail}
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={handleForgotPasswordSubmit} activeOpacity={0.9} disabled={forgotSending}>
              <Text style={styles.primaryBtnText}>{forgotSending ? 'Submitting...' : 'Submit Request'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={{ marginTop: 14, alignItems: 'center' }} onPress={() => setForgotPasswordMode(false)}>
              <Text style={{ color: colors.grey, fontSize: 13 }}>Back to Sign In</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.authTitle}>Sign In</Text>
            <Text style={styles.authSub}>Service providers, use your email. Customers, use your phone number.</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Email or phone number"
              placeholderTextColor={colors.greyLight}
              autoCapitalize="none"
              keyboardType="default"
              maxLength={isPhoneLike ? 10 : undefined}
              value={inputValue}
              onChangeText={setInputValue}
            />

            {isEmailLike && (
              <View style={{ position: 'relative', marginBottom: 16 }}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Password"
                  placeholderTextColor={colors.greyLight}
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={setPassword}
                />
                <TouchableOpacity
                  style={{ position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center' }}
                  onPress={() => setShowPassword((s) => !s)}
                >
                  <Text style={{ fontSize: 16 }}>{showPassword ? '🙈' : '👁'}</Text>
                </TouchableOpacity>
              </View>
            )}
            {isPhoneLike && (
              <Text style={[styles.noteCaption, { textAlign: 'left', marginBottom: 16 }]}>We'll text a code to +91 {inputValue}</Text>
            )}

            <TouchableOpacity
              style={[styles.primaryBtn, !isEmailLike && !isPhoneLike && { opacity: 0.5 }]}
              onPress={isEmailLike ? handleMerchantLogin : handleSendOtp}
              activeOpacity={0.9}
              disabled={sending || (!isEmailLike && !isPhoneLike)}
            >
              <Text style={styles.primaryBtnText}>
                {sending ? 'Please wait...' : isEmailLike ? 'Sign In' : 'Send OTP'}
              </Text>
              <ChevronRight size={16} color={colors.black} />
            </TouchableOpacity>
            {isEmailLike && (
              <TouchableOpacity style={{ marginTop: 14, alignItems: 'center' }} onPress={() => setForgotPasswordMode(true)}>
                <Text style={{ color: colors.grey, fontSize: 13 }}>Forgot Password?</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white },
  carousel: { height: height * 0.58, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 30 },
  iconWrap: {
    width: 84, height: 84, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.14)',
    justifyContent: 'center', alignItems: 'center', marginBottom: 22,
  },
  title: { fontFamily: fonts.displayExtra, fontSize: 22, color: '#fff', textAlign: 'center', marginBottom: 11, lineHeight: 29 },
  sub: { fontSize: 13.5, color: 'rgba(255,255,255,0.88)', textAlign: 'center', lineHeight: 20, maxWidth: 270 },
  dotsRow: { flexDirection: 'row', gap: 6, position: 'absolute', bottom: 24 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotOn: { width: 20, backgroundColor: '#fff' },
  authCard: {
    flex: 1, backgroundColor: colors.white, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    marginTop: -28, padding: 24, paddingTop: 20,
  },
  modeToggleRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  modeToggleBtn: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 11, borderWidth: 1.5, borderColor: colors.border },
  modeToggleBtnOn: { backgroundColor: colors.black, borderColor: colors.black },
  modeToggleText: { fontSize: 12.5, fontWeight: '700', color: colors.black },
  modeToggleTextOn: { color: '#fff' },
  authTitle: { fontFamily: fonts.display, fontSize: 18, color: colors.black, marginBottom: 4 },
  authSub: { fontSize: 12.5, color: colors.grey, marginBottom: 18 },
  textInput: {
    borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg,
    borderRadius: 14, paddingHorizontal: 15, paddingVertical: 14, fontSize: 15, color: colors.black, marginBottom: 12,
  },
  phoneRow: { flexDirection: 'row', gap: 9, marginBottom: 16 },
  cc: { backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, justifyContent: 'center', paddingHorizontal: 14 },
  ccText: { fontSize: 14, fontWeight: '600', color: colors.black },
  phoneInput: {
    flex: 1, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg,
    borderRadius: 14, paddingHorizontal: 15, paddingVertical: 14, fontSize: 15, color: colors.black,
  },
  primaryBtn: {
    backgroundColor: colors.teal, borderRadius: 16, paddingVertical: 16, flexDirection: 'row',
    justifyContent: 'center', alignItems: 'center', gap: 8, marginBottom: 16,
  },
  primaryBtnText: { fontFamily: fonts.display, fontSize: 15, color: colors.black },
  noteCaption: { fontSize: 10.5, color: colors.greyLight, textAlign: 'center', lineHeight: 15 },
});
