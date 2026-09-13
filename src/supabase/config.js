import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// ============================================================================
// REAL VALUES - Consumer/merchant project (mpzlbuwalmcgzuzudapa)
// Domain corrected: the project ref has an "l", not an "i" - the earlier
// value here (mpzlbuwaimcgzuzudapa) would fail DNS resolution entirely,
// same root cause already found and fixed in Atpeek Hub's edge functions.
// ============================================================================
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://mpzlbuwalmcgzuzudapa.supabase.co';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_JqowuaBEBtc92SbVODSemw_P3rDXpjj';

// AsyncStorage-backed Supabase session persistence. This keeps authenticated
// customer/provider sessions alive across app restarts.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
