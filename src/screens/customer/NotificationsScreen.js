import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, FlatList, ActivityIndicator, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { ChevronLeft } from '../../components/Icon';
import { subscribeToNotifications, markNotificationRead } from '../../supabase/data';

export default function NotificationsScreen({ navigation }) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeToNotifications((list) => {
      setNotifications(list);
      setLoading(false);
    }, (msg) => {
      setLoadError(msg);
      setLoading(false);
    });
    return unsub;
  }, [retryKey]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityLabel="Go back" accessibilityRole="button"><ChevronLeft /></TouchableOpacity>
        <Text style={styles.title}>Notifications</Text>
        <View style={{ width: 17 }} />
      </View>

      {loading ? (
        <View style={styles.loadingWrap}><ActivityIndicator color={colors.teal} /></View>
      ) : loadError ? (
        <View style={styles.errorWrap}>
          <Text style={styles.errorText}>{loadError}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => setRetryKey((k) => k + 1)}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(n) => n.id}
          contentContainerStyle={{ padding: 18 }}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>Nothing here yet. You'll see updates about your requests and quotes here.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, !item.read && styles.cardUnread]}
              onPress={() => !item.read && markNotificationRead(item.id)}
            >
              {!item.read && <View style={styles.unreadDot} />}
              <View style={{ flex: 1 }}>
                <Text style={styles.notifTitle}>{item.title}</Text>
                <Text style={styles.notifBody}>{item.body}</Text>
                <Text style={styles.notifTime}>{new Date(item.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</Text>
              </View>
            </TouchableOpacity>
          )}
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
  errorWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  errorText: { fontSize: 13.5, color: colors.grey, textAlign: 'center', lineHeight: 20, marginBottom: 18 },
  retryBtn: { backgroundColor: colors.teal, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 13 },
  retryBtnText: { fontSize: 13, fontWeight: '700', color: colors.black },
  emptyState: { padding: 40, alignItems: 'center' },
  emptyText: { color: colors.grey, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  card: { flexDirection: 'row', gap: 10, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, padding: 14, marginBottom: 10 },
  cardUnread: { borderColor: colors.teal },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.teal, marginTop: 5 },
  notifTitle: { fontSize: 13.5, fontWeight: '700', color: colors.black },
  notifBody: { fontSize: 12.5, color: colors.grey, marginTop: 3, lineHeight: 18 },
  notifTime: { fontSize: 10.5, color: colors.greyLight, marginTop: 6 },
});
