// Archived from src/components/BottomNav.js - the Goods merchant's bottom
// nav bar. Depends on the MerchantHome/Sales/Inventory/Overview screens and
// routes also archived in this same folder. See ../README.md.
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { colors, fonts } from '../../theme';
import { HomeIcon, CommunityIcon, CartIcon, InventoryIcon, ChartIcon } from '../../components/Icon';

export function MerchantBottomNav({ active }) {
  const navigation = useNavigation();
  return (
    <View style={styles.bar}>
      <TouchableOpacity style={styles.item} onPress={() => navigation.navigate('MerchantHome')}>
        <HomeIcon size={21} color={active === 'home' ? colors.black : colors.greyLight} />
        <Text style={[styles.label, active === 'home' && styles.labelOn]}>Home</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.item} onPress={() => navigation.navigate('Sales')}>
        <CartIcon size={21} color={active === 'sales' ? colors.black : colors.greyLight} />
        <Text style={[styles.label, active === 'sales' && styles.labelOn]}>Sales</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.item} onPress={() => navigation.navigate('Inventory')}>
        <InventoryIcon size={21} color={active === 'stock' ? colors.black : colors.greyLight} />
        <Text style={[styles.label, active === 'stock' && styles.labelOn]}>Stock</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.item} onPress={() => navigation.navigate('Overview')}>
        <ChartIcon size={21} color={active === 'reports' ? colors.black : colors.greyLight} />
        <Text style={[styles.label, active === 'reports' && styles.labelOn]}>Reports</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.item} onPress={() => navigation.navigate('Community')}>
        <CommunityIcon size={21} color={active === 'community' ? colors.black : colors.greyLight} />
        <Text style={[styles.label, active === 'community' && styles.labelOn]}>Community</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.border,
    paddingTop: 10, paddingBottom: 14,
  },
  item: { flex: 1, alignItems: 'center', gap: 4 },
  label: { fontSize: 10.5, fontWeight: '600', color: colors.greyLight },
  labelOn: { color: colors.black, fontWeight: '700' },
});
