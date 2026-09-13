import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { supabase } from '../../supabase/config';
import { getCustomerById } from '../../supabase/data';
import { useAppState } from '../../state/AppState';

export default function SplashScreen({ navigation }) {
  const { setMerchantId, setPhone, setCurrentMode, setCustomerProfile } = useAppState();

  useEffect(() => {
    let mounted = true;
    const timer = setTimeout(async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!mounted || !session?.user) {
          navigation.replace('Welcome');
          return;
        }

        const user = session.user;
        const { data: merchant } = await supabase
          .from('merchants')
          .select('id, provider_type, verification_status, must_change_password, setup_complete')
          .eq('id', user.id)
          .maybeSingle();

        if (merchant) {
          if (merchant.verification_status === 'rejected') {
            await supabase.auth.signOut();
            navigation.replace('Login');
            return;
          }
          setMerchantId(user.id);
          setCurrentMode('merchant');
          if (merchant.must_change_password) {
            navigation.replace('ForcePassword', { merchantId: user.id });
          } else if (!merchant.setup_complete) {
            navigation.replace('SetupServices', { merchantId: user.id });
          } else {
            navigation.replace('ServiceProviderHome');
          }
          return;
        }

        const customer = await getCustomerById(user.id);
        if (customer) {
          setPhone(customer.phone || user.phone?.replace(/^\+91/, '') || null);
          setCurrentMode('customer');
          setCustomerProfile({ name: customer.name || '', phone: customer.phone || '', savedAddress: customer.savedAddress || '' });
          if (!customer.name?.trim()) {
            navigation.replace('EnterName', { userId: user.id });
          } else {
            navigation.replace('Discover');
          }
          return;
        }

        if (user.phone) {
          const phone = user.phone.replace(/^\+91/, '');
          setPhone(phone);
          setCurrentMode('customer');
          setCustomerProfile({ name: '', phone, savedAddress: '' });
          navigation.replace('Discover');
          return;
        }

        await supabase.auth.signOut();
        navigation.replace('Welcome');
      } catch {
        if (mounted) navigation.replace('Login');
      }
    }, 700);
    return () => { mounted = false; clearTimeout(timer); };
  }, [navigation, setCurrentMode, setCustomerProfile, setMerchantId, setPhone]);

  return (
    <View style={styles.container}>
      <Text style={styles.logo}>
        <Text style={{ color: colors.teal }}>at</Text>
        <Text style={{ color: colors.white }}>peek</Text>
      </Text>
      <Text style={styles.tagline}>All you need is at peek.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.black, justifyContent: 'center', alignItems: 'center' },
  logo: { fontFamily: fonts.display, fontSize: 34, fontWeight: '800' },
  tagline: { fontSize: 12.5, color: 'rgba(255,255,255,0.6)', marginTop: 8 },
});
