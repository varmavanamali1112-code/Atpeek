import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, Modal, StyleSheet } from 'react-native';
import { colors, fonts } from '../../theme';
import { CustomerBottomNav, ServiceProviderBottomNav } from '../../components/BottomNav';
import { PlusIcon } from '../../components/Icon';
import { useAppState } from '../../state/AppState';
import { useToast } from '../../components/Toast';
import { subscribeToCategoryPosts, submitCategoryPost } from '../../supabase/data';

const CATEGORIES = ['Stock Update', 'Blood Needed', 'Animal in Need', 'Road Alert', 'Looking to Play', 'Festival Wishes', 'General'];

export default function CommunityScreen() {
  const { currentMode, communityPosts, communityPostsError, retryCommunity, submitCommunityPost, customerProfile, stores, merchantId } = useAppState();
  const myStore = stores.find((s) => s.id === merchantId);
  const isServiceProvider = currentMode === 'merchant';

  const showToast = useToast();
  const [composeVisible, setComposeVisible] = useState(false);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Service providers get a second feed, scoped to their own category -
  // fellow providers sharing leads, invisible to customers and to any
  // other category. Defaults to that tab since it's the more relevant one
  // day-to-day for a provider.
  const [activeTab, setActiveTab] = useState(isServiceProvider ? 'category' : 'atpeek');
  const [categoryPosts, setCategoryPosts] = useState([]);
  const [categoryPostsError, setCategoryPostsError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!isServiceProvider || !myStore?.cat) return undefined;
    setCategoryPostsError(null);
    const unsub = subscribeToCategoryPosts(myStore.cat, setCategoryPosts, setCategoryPostsError);
    return unsub;
  }, [isServiceProvider, myStore?.cat, retryKey]);

  const submit = async () => {
    if (!text.trim()) { showToast('Write something first'); return; }
    setSubmitting(true);
    try {
      if (activeTab === 'category') {
        await submitCategoryPost(myStore?.name || 'A fellow provider', myStore.cat, text.trim());
      } else {
        await submitCommunityPost(isServiceProvider ? (myStore?.name || 'A provider') : (customerProfile.name || 'Someone nearby'), category, text.trim());
      }
      setText('');
      setComposeVisible(false);
      showToast('Submitted — visible once our team approves it');
    } catch (err) {
      showToast(err.message || 'Could not submit post');
    } finally {
      setSubmitting(false);
    }
  };

  const displayedPosts = activeTab === 'category' ? categoryPosts : communityPosts;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Community</Text>
        <Text style={styles.sub}>
          {activeTab === 'category' ? `${myStore?.catLabel || 'Your category'} — providers only` : "What's happening within 2 km of you"}
        </Text>
        {isServiceProvider && (
          <View style={styles.tabRow}>
            <TouchableOpacity style={[styles.tabBtn, activeTab === 'category' && styles.tabBtnOn]} onPress={() => setActiveTab('category')}>
              <Text style={[styles.tabBtnText, activeTab === 'category' && styles.tabBtnTextOn]}>{myStore?.catLabel || 'My Category'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.tabBtn, activeTab === 'atpeek' && styles.tabBtnOn]} onPress={() => setActiveTab('atpeek')}>
              <Text style={[styles.tabBtnText, activeTab === 'atpeek' && styles.tabBtnTextOn]}>Atpeek Community</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {activeTab === 'category' && categoryPostsError ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyText}>{categoryPostsError}</Text>
          <TouchableOpacity onPress={() => setRetryKey((k) => k + 1)} style={{ marginTop: 14 }}>
            <Text style={styles.retryLinkText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : activeTab === 'atpeek' && communityPostsError ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyText}>{communityPostsError}</Text>
          <TouchableOpacity onPress={retryCommunity} style={{ marginTop: 14 }}>
            <Text style={styles.retryLinkText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : displayedPosts.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyText}>
            {activeTab === 'category'
              ? 'No leads shared yet in your category. Be the first to post one for fellow providers.'
              : 'Nothing here yet. Approved posts from your neighbourhood will show up here.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={displayedPosts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 18, paddingBottom: 24 }}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.topRow}>
                <View style={styles.catIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.author}>{item.authorName}</Text>
                  {activeTab === 'atpeek' && <Text style={styles.meta}>{item.category}</Text>}
                </View>
              </View>
              <Text style={styles.text}>{item.text}</Text>
            </View>
          )}
        />
      )}

      <TouchableOpacity style={styles.fab} onPress={() => setComposeVisible(true)} accessibilityLabel="Write a new post" accessibilityRole="button">
        <PlusIcon size={22} />
      </TouchableOpacity>

      <Modal visible={composeVisible} transparent animationType="slide">
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{activeTab === 'category' ? 'Share a Lead' : 'Create a Post'}</Text>
            {activeTab === 'atpeek' && (
              <>
                <Text style={styles.fieldLabel}>Category</Text>
                <View style={styles.catRow}>
                  {CATEGORIES.map((c) => (
                    <TouchableOpacity
                      key={c}
                      style={[styles.catChip, category === c && styles.catChipOn]}
                      onPress={() => setCategory(c)}
                    >
                      <Text style={[styles.catChipText, category === c && styles.catChipTextOn]}>{c}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}
            <Text style={styles.fieldLabel}>{activeTab === 'category' ? 'What\u2019s the lead?' : "What's happening?"}</Text>
            <TextInput
              style={styles.textArea}
              multiline
              numberOfLines={4}
              value={text}
              onChangeText={setText}
              placeholder={activeTab === 'category' ? 'e.g. Customer near XYZ needs a plumber tomorrow morning...' : 'Share what\'s on your mind...'}
            />
            <Text style={styles.moderationNote}>Your post stays private until our team reviews and approves it.</Text>
            <TouchableOpacity style={styles.submitBtn} onPress={submit} disabled={submitting}>
              <Text style={styles.submitBtnText}>{submitting ? 'Submitting...' : 'Submit for Review'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setComposeVisible(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {isServiceProvider
        ? <ServiceProviderBottomNav active="community" />
        : <CustomerBottomNav active="community" />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { backgroundColor: colors.white, padding: 20, paddingTop: 50, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { fontFamily: fonts.display, fontSize: 19, color: colors.black },
  sub: { fontSize: 12, color: colors.grey, marginTop: 2 },
  tabRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  tabBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.border },
  tabBtnOn: { backgroundColor: colors.black, borderColor: colors.black },
  tabBtnText: { fontSize: 12, fontWeight: '700', color: colors.black },
  tabBtnTextOn: { color: '#fff' },
  emptyWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  emptyText: { textAlign: 'center', color: colors.grey, fontSize: 13, lineHeight: 20 },
  retryLinkText: { fontSize: 13, fontWeight: '700', color: colors.tealDeep },
  card: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border, borderRadius: 18, padding: 15, marginBottom: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  catIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.bg },
  author: { fontSize: 12.5, fontWeight: '700', color: colors.black },
  meta: { fontSize: 10.5, color: colors.grey, marginTop: 1 },
  text: { fontSize: 13, color: colors.black, lineHeight: 19 },
  fab: {
    position: 'absolute', right: 18, bottom: 90, width: 54, height: 54, borderRadius: 18,
    backgroundColor: colors.black, justifyContent: 'center', alignItems: 'center',
  },
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(10,12,14,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22 },
  sheetTitle: { fontFamily: fonts.display, fontSize: 15, fontWeight: '700', marginBottom: 14 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: colors.grey, textTransform: 'uppercase', marginBottom: 8 },
  catRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  catChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9, backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.border },
  catChipOn: { backgroundColor: colors.black, borderColor: colors.black },
  catChipText: { fontSize: 11, fontWeight: '700', color: colors.black },
  catChipTextOn: { color: '#fff' },
  textArea: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: 12, padding: 12, fontSize: 13, minHeight: 90, textAlignVertical: 'top', marginBottom: 10 },
  moderationNote: { fontSize: 10.5, color: colors.grey, marginBottom: 16, lineHeight: 15 },
  submitBtn: { backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginBottom: 8 },
  submitBtnText: { fontFamily: fonts.display, fontWeight: '700', fontSize: 14 },
  cancelText: { textAlign: 'center', color: colors.grey, fontSize: 12.5, fontWeight: '700', padding: 4 },
});
