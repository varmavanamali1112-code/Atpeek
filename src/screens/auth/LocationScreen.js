import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import * as Location from 'expo-location';
import { colors, fonts } from '../../theme';
import { PinIcon } from '../../components/Icon';

export default function LocationScreen({ navigation }) {
  const [requesting, setRequesting] = useState(false);

  const allow = async () => {
    setRequesting(true);
    try {
      await Location.requestForegroundPermissionsAsync();
      // Whether granted or denied, move on - Discover already asks again
      // and handles a "denied" state gracefully, so this screen doesn't
      // need to block the whole app on one decision here.
    } finally {
      setRequesting(false);
      navigation.replace('Login');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.iconCircle}><PinIcon size={30} color={colors.black} /></View>
      <Text style={styles.title}>Find what's near you</Text>
      <Text style={styles.sub}>Atpeek uses your location to show real distances to nearby service providers, and to match you with providers who actually serve your area.</Text>
      <TouchableOpacity style={styles.btn} onPress={allow} disabled={requesting}>
        <Text style={styles.btnText}>{requesting ? 'Requesting...' : 'Allow Location'}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => navigation.replace('Login')}>
        <Text style={styles.skipText}>Skip for now</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center', padding: 32 },
  iconCircle: { width: 72, height: 72, borderRadius: 22, backgroundColor: colors.teal, justifyContent: 'center', alignItems: 'center', marginBottom: 24 },
  title: { fontFamily: fonts.display, fontSize: 20, color: colors.black, marginBottom: 12, textAlign: 'center' },
  sub: { fontSize: 14, color: colors.grey, textAlign: 'center', lineHeight: 21, marginBottom: 32 },
  btn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 16, paddingHorizontal: 40, marginBottom: 14 },
  btnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 14.5, color: colors.black },
  skipText: { fontSize: 13, color: colors.grey, fontWeight: '600' },
});
