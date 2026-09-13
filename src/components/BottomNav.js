import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { colors, fonts } from '../theme';
import { HomeIcon, CommunityIcon, ProfileIcon, CartIcon, ChartIcon } from './Icon';
import { useAppState } from '../state/AppState';

export function CustomerBottomNav({ active }) {
  const navigation = useNavigation();
  const { currentMode } = useAppState();

  const goExploreOrHome = () => {
    if (currentMode === 'merchant') navigation.navigate('ServiceProviderHome');
    else navigation.navigate('Discover');
  };

  return (
    <View style={styles.bar}>
      <TouchableOpacity style={styles.item} onPress={goExploreOrHome}>
        <HomeIcon size={21} color={active === 'explore' ? colors.black : colors.greyLight} />
        <Text style={[styles.label, active === 'explore' && styles.labelOn]}>Explore</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.item} onPress={() => navigation.navigate('Community')}>
        <CommunityIcon size={21} color={active === 'community' ? colors.black : colors.greyLight} />
        <Text style={[styles.label, active === 'community' && styles.labelOn]}>Community</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.item} onPress={() => navigation.navigate('Profile')}>
        <ProfileIcon size={21} color={active === 'profile' ? colors.black : colors.greyLight} />
        <Text style={[styles.label, active === 'profile' && styles.labelOn]}>Profile</Text>
      </TouchableOpacity>
    </View>
  );
}

export function ServiceProviderBottomNav({ active }) {
  const navigation = useNavigation();
  return (
    <View style={styles.bar}>
      <TouchableOpacity style={styles.item} onPress={() => navigation.navigate('Profile')}>
        <ProfileIcon size={21} color={active === 'profile' ? colors.black : colors.greyLight} />
        <Text style={[styles.label, active === 'profile' && styles.labelOn]}>Profile</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.item} onPress={() => navigation.navigate('ServiceProviderHome')}>
        <HomeIcon size={21} color={active === 'home' ? colors.black : colors.greyLight} />
        <Text style={[styles.label, active === 'home' && styles.labelOn]}>Requests</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.item} onPress={() => navigation.navigate('ProviderOrders')}>
        <CartIcon size={21} color={active === 'orders' ? colors.black : colors.greyLight} />
        <Text style={[styles.label, active === 'orders' && styles.labelOn]}>Orders</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.item} onPress={() => navigation.navigate('ServiceBusiness')}>
        <ChartIcon size={21} color={active === 'business' ? colors.black : colors.greyLight} />
        <Text style={[styles.label, active === 'business' && styles.labelOn]}>Business</Text>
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
