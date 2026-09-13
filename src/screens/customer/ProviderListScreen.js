import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, FlatList, ActivityIndicator, StyleSheet } from 'react-native';
import * as Location from 'expo-location';
import { colors, fonts } from '../../theme';
import { ChevronLeft, ChevronRight, StoreIcon, StarIcon, CheckDocIcon, ClockIcon } from '../../components/Icon';
import { useAppState } from '../../state/AppState';
import { distanceKm, formatDistance } from '../../utils/distance';
import {
  subscribeToProvidersByCategory, fetchStartingPrices, fetchProviderRatingsSummary,
} from '../../supabase/data';
import { SERVICE_CATEGORIES } from '../../constants/serviceCategories';

export default function ProviderListScreen({ navigation, route }) {
  const { category } = route.params;
  const categoryLabel = SERVICE_CATEGORIES.find((c) => c.key === category)?.label || category;

  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [startingPrices, setStartingPrices] = useState({});
  const [ratings, setRatings] = useState({});
  const [locationState, setLocationState] = useState('loading'); // 'loading' | 'granted' | 'denied'
  const [myLocation, setMyLocation] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [dataRetryKey, setDataRetryKey] = useState(0);

  const requestLocation = useCallback(async () => {
    setLocationState('loading');
    setLoading(true);
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      setLocationState('denied');
      setLoading(false);
      return;
    }
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      setMyLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setLocationState('granted');
    } catch {
      setLocationState('denied');
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!cancelled) await requestLocation();
    })();
    return () => { cancelled = true; };
  }, [requestLocation]);

  useEffect(() => {
    if (!myLocation) return undefined;
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeToProvidersByCategory(category, myLocation.lat, myLocation.lng, (list) => {
      setProviders(list);
      setLoading(false);
    }, (msg) => { setLoadError(msg); setLoading(false); });
    return unsub;
  }, [category, myLocation, dataRetryKey]);

  // Batched lookups - one query for every visible provider's cheapest
  // service and rating summary, not one query per card.
  useEffect(() => {
    if (!providers.length) return;
    const ids = providers.map((p) => p.id);
    fetchStartingPrices(ids).then(setStartingPrices);
    fetchProviderRatingsSummary(ids).then(setRatings);
  }, [providers]);

  const withDistance = providers.map((p) => ({
    ...p,
    distanceKm: myLocation && p.lat != null && p.lng != null ? distanceKm(myLocation.lat, myLocation.lng, p.lat, p.lng) : null,
  })).filter((p) => p.distanceKm == null || p.distanceKm <= 2).sort((a, b) => {
    if (a.distanceKm == null) return 1;
    if (b.distanceKm == null) return -1;
    return a.distanceKm - b.distanceKm;
  });

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityLabel="Go back" accessibilityRole="button"><ChevronLeft /></TouchableOpacity>
        <Text style={styles.title}>{categoryLabel}</Text>
        <View style={{ width: 17 }} />
      </View>

      {loading ? (
        <View style={styles.loadingWrap}><ActivityIndicator color={colors.teal} /></View>
      ) : locationState === 'denied' ? (
        <View style={styles.deniedWrap}>
          <Text style={styles.deniedTitle}>We need your location</Text>
          <Text style={styles.deniedText}>
            Finding providers near you requires location access. Without it, we can't show who's actually nearby.
          </Text>
          <TouchableOpacity style={styles.deniedRetryBtn} onPress={requestLocation}>
            <Text style={styles.deniedRetryBtnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : loadError ? (
        <View style={styles.deniedWrap}>
          <Text style={styles.deniedTitle}>Couldn't load providers</Text>
          <Text style={styles.deniedText}>{loadError}</Text>
          <TouchableOpacity style={styles.deniedRetryBtn} onPress={() => setDataRetryKey((k) => k + 1)}>
            <Text style={styles.deniedRetryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={withDistance}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: 18, paddingBottom: 24 }}
          ListHeaderComponent={
            <TouchableOpacity style={styles.postBanner} onPress={() => navigation.navigate('PostRequest', { category })}>
              <Text style={styles.postBannerText}>Don't want to browse? Post a request and let providers come to you</Text>
              <ChevronRight size={14} color={colors.black} />
            </TouchableOpacity>
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              {!myLocation ? (
                <Text style={styles.emptyText}>Enable location to see verified providers within 2 km of you.</Text>
              ) : (
                <Text style={styles.emptyText}>No verified providers within 2 km for this service yet. Post a request and we'll notify eligible providers as they join.</Text>
              )}
            </View>
          }
          renderItem={({ item }) => {
            const rating = ratings[item.id];
            const startingPrice = startingPrices[item.id];
            return (
              <View style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.avatar}><StoreIcon size={22} color={colors.black} /></View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text style={styles.name}>{item.name}</Text>
                      {item.verificationStatus === 'verified' && (
                        <View style={styles.verifiedBadge}>
                          <CheckDocIcon size={11} color={colors.green} />
                        </View>
                      )}
                    </View>
                    <View style={styles.metaRow}>
                      {rating?.count > 0 ? (
                        <View style={styles.metaItem}>
                          <StarIcon size={11} color={colors.gold} filled />
                          <Text style={styles.metaText}>{rating.avg.toFixed(1)} ({rating.count})</Text>
                        </View>
                      ) : (
                        <Text style={styles.metaTextMuted}>No reviews yet</Text>
                      )}
                      {item.distanceKm != null && (
                        <View style={styles.metaItem}>
                          <ClockIcon size={10} />
                          <Text style={styles.metaText}>{formatDistance(item.distanceKm)}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>
                {startingPrice != null && (
                  <Text style={styles.startingPrice}>Starting at ₹{startingPrice}</Text>
                )}
                <View style={styles.actionsRow}>
                  <TouchableOpacity style={styles.viewProfileBtn} onPress={() => navigation.navigate('ProviderProfile', { providerId: item.id, category })}>
                    <Text style={styles.viewProfileBtnText}>View Profile</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.requestBtn} onPress={() => navigation.navigate('PostRequest', { category })}>
                    <Text style={styles.requestBtnText}>Request Service</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, paddingTop: 50, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { fontFamily: fonts.display, fontSize: 16, color: colors.black },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  deniedWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  deniedTitle: { fontFamily: fonts.display, fontSize: 17, color: colors.black, marginBottom: 10 },
  deniedText: { fontSize: 13, color: colors.grey, textAlign: 'center', lineHeight: 19, marginBottom: 22 },
  deniedRetryBtn: { backgroundColor: colors.teal, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 13 },
  deniedRetryBtnText: { fontSize: 13, fontWeight: '700', color: colors.black },
  postBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.teal, padding: 14, borderRadius: 14, marginBottom: 14 },
  postBannerText: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.black },
  emptyState: { padding: 30, alignItems: 'center' },
  emptyText: { color: colors.grey, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  card: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 18, padding: 15, marginBottom: 12 },
  cardTop: { flexDirection: 'row', gap: 12, marginBottom: 10 },
  avatar: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontFamily: fonts.display, fontSize: 14.5, color: colors.black },
  verifiedBadge: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.greenSoft, justifyContent: 'center', alignItems: 'center' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 5 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 11, color: colors.grey, fontWeight: '600' },
  metaTextMuted: { fontSize: 11, color: colors.greyLight },
  startingPrice: { fontSize: 12.5, fontWeight: '700', color: colors.black, marginBottom: 12 },
  actionsRow: { flexDirection: 'row', gap: 8 },
  viewProfileBtn: { flex: 1, borderWidth: 1.5, borderColor: colors.border, borderRadius: 11, paddingVertical: 10, alignItems: 'center' },
  viewProfileBtnText: { fontSize: 12, fontWeight: '700', color: colors.black },
  requestBtn: { flex: 1, backgroundColor: colors.teal, borderRadius: 11, paddingVertical: 10, alignItems: 'center' },
  requestBtnText: { fontSize: 12, fontWeight: '700', color: colors.black },
});
