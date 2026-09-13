import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';

export default function WelcomeScreen({ navigation }) {
  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.eyebrow}>LOCAL SERVICES FIRST</Text>
        <Text style={styles.title}>Trusted local professionals, right at peek.</Text>
        <Text style={styles.sub}>Get help from verified local professionals today. Goods are coming soon.</Text>
      </View>
      <TouchableOpacity style={styles.btn} onPress={() => navigation.replace('Location')}>
        <Text style={styles.btnText}>Get Started</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.teal, justifyContent: 'space-between', padding: 28, paddingTop: 90, paddingBottom: 50 },
  content: {},
  eyebrow: { fontSize: 11.5, fontWeight: '700', color: colors.black, letterSpacing: 0.6, marginBottom: 16 },
  title: { fontFamily: fonts.display, fontSize: 32, color: colors.white, lineHeight: 40, marginBottom: 16 },
  sub: { fontSize: 15, color: colors.black, opacity: 0.75, lineHeight: 22 },
  btn: { backgroundColor: colors.black, borderRadius: 16, paddingVertical: 18, alignItems: 'center' },
  btnText: { fontFamily: fonts.display, fontSize: 15, color: colors.white, fontWeight: '700' },
});
