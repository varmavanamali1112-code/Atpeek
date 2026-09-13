import { supabase } from './config';

/**
 * Sends a real SMS OTP to the given 10-digit Indian phone number, via
 * Supabase Auth's phone provider.
 *
 * REQUIRES an SMS provider to be configured in the Consumer Supabase
 * project first: Dashboard -> Authentication -> Providers -> Phone ->
 * enable it and connect Twilio/MessageBird/Vonage (or Twilio Verify).
 * Without that configured, this call fails with an auth error - it is not
 * a code problem, it's a missing infrastructure setup step, same category
 * as the Zoho SMTP secrets needed earlier for Atpeek Hub's email features.
 *
 * Supabase returns the authenticated user/session directly on successful verification -
 * Supabase's verifyOtp() just needs the phone + code together, so nothing
 * needs to be threaded through navigation params anymore.
 */
export async function sendOtp(phone) {
  const fullNumber = `+91${phone}`;
  const { error } = await supabase.auth.signInWithOtp({ phone: fullNumber });
  if (error) throw error;
}

/**
 * Confirms the OTP code. On success this is a real Supabase session -
 * supabase.auth.getUser() will be populated, and it persists across app
 * restarts via the AsyncStorage-backed client config.
 */
export async function confirmOtp(phone, code) {
  const fullNumber = `+91${phone}`;
  const { data, error } = await supabase.auth.verifyOtp({ phone: fullNumber, token: code, type: 'sms' });
  if (error) throw error;
  return data.user;
}

export async function getCurrentUser() {
  const { data } = await supabase.auth.getUser();
  return data?.user ?? null;
}

export async function signOutUser() {
  await supabase.auth.signOut();
}
