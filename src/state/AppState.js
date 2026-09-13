import React, { createContext, useContext, useState, useEffect } from 'react';
import * as fx from '../supabase/data';

const AppStateContext = createContext(null);

export function AppStateProvider({ children }) {
  const [currentMode, setCurrentMode] = useState('customer'); // 'customer' | 'merchant'
  const [phone, setPhone] = useState(null);
  const [merchantId, setMerchantId] = useState(null); // set once Account Picker resolves which merchant doc is theirs
  const [customerProfile, setCustomerProfile] = useState({ name: '', phone: '', savedAddress: '' });

  const [stores, setStores] = useState([]);
  const [storesError, setStoresError] = useState(null);
  const [customerOrders, setCustomerOrders] = useState([]);
  const [customerOrdersError, setCustomerOrdersError] = useState(null);
  const [communityPosts, setCommunityPosts] = useState([]);
  const [communityPostsError, setCommunityPostsError] = useState(null);
  const [retryStoresKey, setRetryStoresKey] = useState(0);
  const [retryCustomerOrdersKey, setRetryCustomerOrdersKey] = useState(0);
  const [retryCommunityKey, setRetryCommunityKey] = useState(0);
  const retryStores = () => setRetryStoresKey((k) => k + 1);
  const retryCustomerOrders = () => setRetryCustomerOrdersKey((k) => k + 1);
  const retryCommunity = () => setRetryCommunityKey((k) => k + 1);

  // Derived from the real merchant document (not separate local state) -
  // defaults to true only if the field has genuinely never been set yet.
  const myStore = stores.find((s) => s.id === merchantId);
  const merchantOnline = myStore?.online ?? true;
  const setMerchantOnline = async (value) => {
    if (!merchantId) return;
    await fx.setMerchantOnlineStatus(merchantId, value);
  };

  // Live subscription: all merchants, for customer Discover screen.
  // Runs regardless of mode since Discover needs this even before a merchant exists.
  useEffect(() => {
    setStoresError(null);
    const unsub = fx.subscribeToStores(setStores, setStoresError);
    return unsub;
  }, [retryStoresKey]);

  // Live subscription: approved community posts, visible in both modes.
  useEffect(() => {
    setCommunityPostsError(null);
    const unsub = fx.subscribeToApprovedPosts(setCommunityPosts, setCommunityPostsError);
    return unsub;
  }, [retryCommunityKey]);

  // Live subscription: this signed-in person's own orders, across every
  // merchant they've ordered from - not scoped to currentMode, since a
  // merchant account can still place customer orders on their own account.
  useEffect(() => {
    if (!phone) { setCustomerOrders([]); return undefined; }
    setCustomerOrdersError(null);
    const unsub = fx.subscribeToCustomerOrders(phone, setCustomerOrders, setCustomerOrdersError);
    return unsub;
  }, [phone, retryCustomerOrdersKey]);

  // ---- Actions (authoritative Supabase writes; local state is never treated as the source of truth) ----

  const submitCommunityPost = async (authorName, category, text) => {
    await fx.submitCommunityPost(authorName, category, text);
  };

  return (
    <AppStateContext.Provider
      value={{
        currentMode, setCurrentMode,
        phone, setPhone,
        merchantId, setMerchantId,
        customerProfile, setCustomerProfile,
        stores, storesError, retryStores,
        customerOrders, customerOrdersError, retryCustomerOrders,
        communityPosts, submitCommunityPost, communityPostsError, retryCommunity,
        merchantOnline, setMerchantOnline,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used within AppStateProvider');
  return ctx;
}
