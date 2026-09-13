import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, ActivityIndicator, StyleSheet } from 'react-native';
import * as Location from 'expo-location';
import { colors, fonts } from '../../theme';
import { reverseGeocode } from '../../utils/geocoding';
import { PinIcon, SearchIcon, ChevronRight, LockIcon, HandshakeIcon, BellIcon } from '../../components/Icon';
import { CustomerBottomNav } from '../../components/BottomNav';
import { SERVICE_CATEGORIES } from '../../constants/serviceCategories';
import ComingSoonModal from '../../components/ComingSoonModal';
import { subscribeToNotifications } from '../../supabase/data';

export default function DiscoverScreen({ navigation }) {
  const [marketplace, setMarketplace] = useState('services'); // 'services' | 'goods' - Services is the active/primary marketplace today
  const [query, setQuery] = useState('');
  const [locationState, setLocationState] = useState('loading'); // 'loading' | 'granted' | 'denied'
  const [myLocation, setMyLocation] = useState(null);
  const [locationLabel, setLocationLabel] = useState('Finding your location...');
  const [comingSoonVisible, setComingSoonVisible] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const unsub = subscribeToNotifications((list) => setUnreadCount(list.filter((n) => !n.read).length));
    return unsub;
  }, []);

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationState('denied');
        setLocationLabel('Location permission needed');
        return;
      }
      try {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
        setMyLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocationState('granted');
        // Reverse geocode to a human-readable area name, falling back
        // gracefully to coordinates if that lookup fails or is unavailable.
        const readableAddress = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
        setLocationLabel(readableAddress || 'Current location');
      } catch {
        setLocationState('denied');
        setLocationLabel('Could not get your location');
      }
    })();
  }, []);

  const requestLocationAgain = async () => {
    setLocationState('loading');
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status === 'granted') {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      setMyLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setLocationState('granted');
      const readableAddress = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
      setLocationLabel(readableAddress || 'Current location');
    } else {
      setLocationState('denied');
    }
  };

  // Goods data is intentionally not rendered while the marketplace is locked.


  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <TouchableOpacity
            style={styles.locationRow}
            onPress={locationState === 'denied' ? requestLocationAgain : undefined}
          >
            <View style={styles.pinWrap}>
              {locationState === 'loading'
                ? <ActivityIndicator size="small" color={colors.green} />
                : <PinIcon size={15} color={colors.green} />}
            </View>
            <View>
              <Text style={styles.locLabel}>{locationState === 'denied' ? 'Tap to enable location' : 'Your location'}</Text>
              <Text style={styles.locValue}>{locationLabel}</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.bellBtn}
            onPress={() => navigation.navigate('Notifications')}
            accessibilityLabel="Notifications"
            accessibilityRole="button"
          >
            <BellIcon size={19} color={colors.black} />
            {unreadCount > 0 && <View style={styles.bellBadge} />}
          </TouchableOpacity>
        </View>
        <View style={styles.searchBar}>
          <SearchIcon size={16} />
          <TextInput
            style={styles.searchInput}
            placeholder="What do you need?"
            placeholderTextColor={colors.greyLight}
            value={query}
            onChangeText={setQuery}
          />
        </View>

        <View style={styles.marketplaceSwitch}>
          <TouchableOpacity
            style={[styles.marketTab, marketplace === 'services' && styles.marketTabOn]}
            onPress={() => setMarketplace('services')}
          >
            <Text style={[styles.marketTabText, marketplace === 'services' && styles.marketTabTextOn]}>Services</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.marketTab, marketplace === 'goods' && styles.marketTabOnLocked]}
            onPress={() => setMarketplace('goods')}
          >
            <LockIcon size={11} color={marketplace === 'goods' ? colors.grey : colors.greyLight} />
            <Text style={[styles.marketTabText, marketplace === 'goods' && styles.marketTabTextLocked]}>Goods</Text>
          </TouchableOpacity>
        </View>
      </View>

      {marketplace === 'services' ? (
        <FlatList
          data={SERVICE_CATEGORIES.filter((c) => c.label.toLowerCase().includes(query.toLowerCase()))}
          keyExtractor={(c) => c.key}
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{ padding: 18, paddingBottom: 24, gap: 12 }}
          ListHeaderComponent={
            <>
              <TouchableOpacity style={styles.requestBanner} onPress={() => navigation.navigate('PostRequest')}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.requestBannerTitle}>Find trusted professionals near you</Text>
                  <Text style={styles.requestBannerSub}>Post a request and get quotes from nearby providers</Text>
                </View>
                <ChevronRight size={16} color={colors.black} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.myRequestsLink} onPress={() => navigation.navigate('MyRequests')}>
                <HandshakeIcon size={14} color={colors.tealDeep} />
                <Text style={styles.myRequestsLinkText}>View my requests and quotes</Text>
                <ChevronRight size={13} color={colors.tealDeep} />
              </TouchableOpacity>
              <Text style={styles.sectionLabel}>Browse by category</Text>
            </>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.catCard}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('ProviderList', { category: item.key })}
            >
              <Text style={styles.catCardText}>{item.label}</Text>
              <ChevronRight size={14} color={colors.black} />
            </TouchableOpacity>
          )}
        />
      ) : (
        <View style={styles.goodsLockedScreen}>
          <View style={styles.comingSoonBanner}>
            <LockIcon size={14} color={colors.black} />
            <Text style={styles.comingSoonBannerText}>Goods are coming soon. Services are live now.</Text>
          </View>
          <View style={styles.emptyState}>
            <View style={styles.lockedIcon}><LockIcon size={28} color={colors.black} /></View>
            <Text style={styles.emptyTitle}>Goods Coming Soon</Text>
            <Text style={styles.emptyText}>We're currently onboarding service providers first. Goods browsing, carts and checkout will be available in a future launch.</Text>
            <TouchableOpacity style={styles.emptyExploreBtn} onPress={() => { setMarketplace('services'); setQuery(''); }}>
              <Text style={styles.emptyExploreBtnText}>Explore Services</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <ComingSoonModal
        visible={comingSoonVisible}
        onClose={() => setComingSoonVisible(false)}
        onExploreServices={() => setMarketplace('services')}
      />

      <CustomerBottomNav active="explore" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { backgroundColor: colors.white, padding: 18, paddingTop: 50, borderBottomWidth: 1, borderBottomColor: colors.border },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  locationRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  bellBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.border, justifyContent: 'center', alignItems: 'center', position: 'relative' },
  bellBadge: { position: 'absolute', top: 8, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.red, borderWidth: 1.5, borderColor: colors.white },
  pinWrap: { width: 30, height: 30, borderRadius: 9, backgroundColor: colors.greenSoft, justifyContent: 'center', alignItems: 'center' },
  locLabel: { fontSize: 9.5, color: colors.grey, fontWeight: '600', textTransform: 'uppercase' },
  locValue: { fontSize: 13.5, fontWeight: '700', color: colors.black },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.bg,
    borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12,
    marginBottom: 14,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: colors.black },

  marketplaceSwitch: { flexDirection: 'row', gap: 8 },
  marketTab: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingVertical: 11, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.border },
  marketTabOn: { backgroundColor: colors.teal, borderColor: colors.teal },
  marketTabOnLocked: { backgroundColor: colors.white, borderColor: colors.border },
  marketTabText: { fontSize: 13, fontWeight: '700', color: colors.greyLight },
  marketTabTextOn: { color: colors.black },
  marketTabTextLocked: { color: colors.grey },

  requestBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.teal, padding: 16, borderRadius: 16, gap: 10, marginBottom: 12 },
  requestBannerTitle: { fontFamily: fonts.display, fontSize: 14, color: colors.black, marginBottom: 3 },
  requestBannerSub: { fontSize: 11.5, color: colors.black, opacity: 0.7 },
  myRequestsLink: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, padding: 13, borderRadius: 14, marginBottom: 18 },
  myRequestsLinkText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: colors.black },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginBottom: 4 },
  catCard: { flex: 1, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  catCardText: { fontSize: 12.5, fontWeight: '700', color: colors.black, flex: 1 },

  comingSoonBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.goldSoft, padding: 12, marginHorizontal: 18, marginTop: 14, borderRadius: 12 },
  comingSoonBannerText: { fontSize: 11.5, color: colors.gold, fontWeight: '600', flex: 1 },
  deniedBanner: { backgroundColor: colors.goldSoft, padding: 12, marginHorizontal: 18, marginTop: 12, borderRadius: 12 },
  deniedText: { fontSize: 11.5, color: colors.gold, lineHeight: 16 },
  emptyState: { padding: 40, alignItems: 'center' },
  emptyTitle: { fontFamily: fonts.display, fontSize: 16, color: colors.black, marginBottom: 8 },
  emptyText: { color: colors.grey, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyExploreBtn: { backgroundColor: colors.teal, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 12, marginTop: 16 },
  emptyExploreBtnText: { fontSize: 12.5, fontWeight: '700', color: colors.black },
  goodsLockedScreen: { flex: 1 },
  lockedIcon: { width: 72, height: 72, borderRadius: 22, backgroundColor: colors.teal, justifyContent: 'center', alignItems: 'center', marginBottom: 18 },
  storeCard: {
    backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 18,
    padding: 15, flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 12,
  },
  storeIconWrap: { width: 52, height: 52, borderRadius: 16, justifyContent: 'center', alignItems: 'center', position: 'relative' },
  lockBadge: { position: 'absolute', bottom: -3, right: -3, width: 20, height: 20, borderRadius: 7, backgroundColor: colors.black, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: colors.white },
  catTag: { fontSize: 10, fontWeight: '700', color: colors.grey, textTransform: 'uppercase' },
  storeName: { fontFamily: fonts.display, fontSize: 14, color: colors.black, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  distText: { fontSize: 11, color: colors.grey },
});
