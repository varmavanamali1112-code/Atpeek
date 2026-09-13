import { supabase } from './config';

// ============================================================================
// snake_case (Postgres) <-> camelCase (JS) boundary conversion - the same
// pattern already proven correct in Atpeek Hub. Every result crossing from
// Supabase into the rest of the app passes through toCamel first, so
// screens keep working with the existing camelCase property names
// (catLabel, mustChangePassword, isAvailable, etc.) without modification.
// ============================================================================
function toCamel(row) {
  if (!row) return row;
  const out = {};
  for (const k in row) out[k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = row[k];
  return out;
}
function toCamelList(rows) { return (rows || []).map(toCamel); }
function toSnake(obj) {
  const out = {};
  for (const k in obj) out[k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())] = obj[k];
  return out;
}

function assertFinitePositiveNumber(value, label = 'Amount') {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${label} must be greater than zero.`);
  return n;
}

function assertText(value, label, maxLength) {
  const text = String(value ?? '').trim();
  if (!text) throw new Error(`${label} is required.`);
  if (text.length > maxLength) throw new Error(`${label} is too long.`);
  return text;
}

async function currentUserOrThrow() {
  const { data, error } = await supabase.auth.getUser();
  throwIfError(error, "Please sign in again.");
  if (!data?.user) throw new Error('Please sign in again.');
  return data.user;
}

// Translates raw technical/infrastructure errors into human-readable
// messages, per the explicit requirement to never show a customer things
// like "JWT expired" or a raw network exception. Deliberately narrow
// pattern-matching: anything that ISN'T a recognized raw/technical
// signature is passed through unchanged, because this app's own RPC
// functions raise deliberately human-readable exceptions (e.g. "This
// quote is no longer available") that are meant to reach the user as-is,
// not be second-guessed by a translation layer.
export function translateError(message) {
  if (!message) return null;
  const lower = message.toLowerCase();
  if (lower.includes('jwt') || lower.includes('session') || lower.includes('invalid token')) {
    return 'Your session has expired. Please sign in again.';
  }
  if (lower.includes('network request failed') || lower.includes('fetch failed') || lower.includes('timeout') || lower.includes('timed out')) {
    return "We couldn't connect. Please check your internet connection and try again.";
  }
  if (lower.includes('row-level security') || lower.includes('permission denied') || lower.includes('rls')) {
    return "You don't have permission to do that.";
  }
  if (lower.includes('duplicate key') || lower.includes('unique constraint')) {
    return 'This already exists.';
  }
  return message;
}

function throwIfError(error, fallback) {
  if (error) throw new Error(translateError(error.message) || fallback);
}

// ===================== CUSTOMER PROFILE =====================

export async function getCustomerById(userId) {
  const { data, error } = await supabase.from('customers').select('id, phone, name, saved_address').eq('id', userId).maybeSingle();
  throwIfError(error, "Could not load your profile.");
  return data ? toCamel(data) : null;
}

export async function createCustomerProfile(userId, phone, name) {
  const { data, error } = await supabase.from('customers')
    .insert({ id: userId, phone, name: name || 'New Customer', saved_address: '' })
    .select().single();
  throwIfError(error, "Could not create your profile.");
  return toCamel(data);
}

export async function updateCustomerProfile(userId, updates) {
  const { error } = await supabase.from('customers').update(toSnake(updates)).eq('id', userId);
  throwIfError(error, "Could not update your profile.");
}

// ===================== MERCHANTS / STORES =====================

/** Live list of all merchants for the customer Discover screen. Fetches
 * once immediately, then re-fetches on any change - simplest and most
 * robust real-time pattern, avoiding incremental-merge bugs. */
export function subscribeToStores(callback, onError) {
  let active = true;
  let channel = null;
  const fetchAndEmit = async () => {
    if (!active) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !active) { callback([]); return; }
    const { data, error } = await supabase.from('merchants')
      .select('id, name, cat, cat_label, provider_type, verification_status, online, lat, lng, address, about_text, experience_years, working_hours, slug, exclusive, subscription_expires_at, payment_qr_path, setup_complete, must_change_password, rejection_reason, phone')
      .eq('id', user.id).maybeSingle();
    if (error) {
      console.error('subscribeToStores:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load your profile.');
      else callback([]);
      return;
    }
    callback(data ? [toCamel(data)] : []);
  };
  fetchAndEmit();
  channel = supabase.channel(`my-merchant-${Date.now()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'merchants' }, fetchAndEmit)
    .subscribe();
  return () => { active = false; if (channel) supabase.removeChannel(channel); };
}

export async function getPublicServiceProvider(providerId) {
  const { data, error } = await supabase.rpc('get_public_service_provider', { p_provider_id: providerId });
  throwIfError(error, 'Could not load provider profile.');
  return data ? toCamel(data) : null;
}

/**
 * Turns exclusivity on/off for a merchant, enforcing "one exclusive shop
 * per category" - now a real atomic Postgres function (toggle_store_
 * exclusivity), tested directly against concurrent-conflict scenarios,
 * replacing the legacy transaction implementation.
 */
export async function toggleStoreExclusivity(merchantId, makeExclusive) {
  const { data, error } = await supabase.rpc('toggle_store_exclusivity', {
    p_merchant_id: merchantId, p_make_exclusive: makeExclusive,
  });
  throwIfError(error, "Could not update exclusivity.");
  return { blocked: data.blocked, conflictName: data.conflict_name };
}

export async function setMerchantOnlineStatus(merchantId, online) {
  const user = await currentUserOrThrow();
  if (user.id !== merchantId) throw new Error('You can only change your own availability.');
  const { error } = await supabase.rpc('set_merchant_online_status', { p_merchant_id: merchantId, p_online: !!online });
  throwIfError(error, 'Could not update availability.');
}

// ===================== MERCHANT INVENTORY =====================

export function subscribeToInventory(merchantId, callback, onError) {
  async function fetchAndEmit() {
    const { data, error } = await supabase.from('merchant_inventory').select('*').eq('merchant_id', merchantId);
    if (error) {
      console.error('subscribeToInventory:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load your inventory.');
      else callback([]);
      return;
    }
    callback(toCamelList(data));
  }
  fetchAndEmit();
  const channel = supabase
    .channel(`inventory-${merchantId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'merchant_inventory', filter: `merchant_id=eq.${merchantId}` }, fetchAndEmit)
    .subscribe();
  return () => supabase.removeChannel(channel);
}

export async function addInventoryItem(merchantId, item) {
  const { error } = await supabase.from('merchant_inventory').insert({ merchant_id: merchantId, ...toSnake(item) });
  throwIfError(error, "Could not add this item.");
}

export async function updateInventoryItem(merchantId, itemId, updates) {
  const { error } = await supabase.from('merchant_inventory').update(toSnake(updates)).eq('id', itemId).eq('merchant_id', merchantId);
  throwIfError(error, "Could not update this item.");
}

export async function deleteInventoryItem(merchantId, itemId) {
  const { error } = await supabase.from('merchant_inventory').delete().eq('id', itemId).eq('merchant_id', merchantId);
  throwIfError(error, "Could not delete this item.");
}

// ===================== MERCHANT SERVICES (Services providers only) =====================
// Parallel to inventory, but for a service provider's own listings - no
// stock/units concept, since a service isn't counted the way a product is.

export function subscribeToServices(merchantId, callback, onError) {
  async function fetchAndEmit() {
    const { data, error } = await supabase.from('merchant_services').select('*').eq('merchant_id', merchantId);
    if (error) {
      console.error('subscribeToServices:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load your services.');
      else callback([]);
      return;
    }
    callback(toCamelList(data));
  }
  fetchAndEmit();
  const channel = supabase
    .channel(`services-${merchantId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'merchant_services', filter: `merchant_id=eq.${merchantId}` }, fetchAndEmit)
    .subscribe();
  return () => supabase.removeChannel(channel);
}

export async function addServiceListing(merchantId, service) {
  const user = await currentUserOrThrow();
  if (user.id !== merchantId) throw new Error('You can only manage your own services.');
  const payload = {
    name: assertText(service.name, 'Service name', 100),
    pricingType: service.pricingType || 'per_project',
    price: assertFinitePositiveNumber(service.price, 'Service price'),
    description: assertText(service.description, 'Service description', 1000),
  };
  const { error } = await supabase.rpc('add_service_listing', {
    p_merchant_id: merchantId, p_name: payload.name, p_pricing_type: payload.pricingType, p_price: payload.price, p_description: payload.description,
  });
  throwIfError(error, 'Could not add service.');
}

export async function updateServiceListing(merchantId, serviceId, updates) {
  const user = await currentUserOrThrow();
  if (user.id !== merchantId) throw new Error('You can only manage your own services.');
  const payload = toSnake({ ...updates });
  if (payload.name !== undefined) payload.name = assertText(payload.name, 'Service name', 100);
  if (payload.description !== undefined) payload.description = assertText(payload.description, 'Service description', 1000);
  if (payload.price !== undefined) payload.price = assertFinitePositiveNumber(payload.price, 'Service price');
  const { error } = await supabase.rpc('update_service_listing', { p_merchant_id: merchantId, p_service_id: serviceId, p_updates: payload });
  throwIfError(error, 'Could not update service.');
}

export async function deleteServiceListing(merchantId, serviceId) {
  const user = await currentUserOrThrow();
  if (user.id !== merchantId) throw new Error('You can only manage your own services.');
  const { error } = await supabase.rpc('delete_service_listing', { p_merchant_id: merchantId, p_service_id: serviceId });
  throwIfError(error, 'Could not remove service.');
}

/** Records an in-person sale AND deducts stock for every item sold,
 * atomically - now a real Postgres function (record_sale), tested directly
 * for over-selling never going negative. */
export async function recordSale(merchantId, billItems, total) {
  const { data, error } = await supabase.rpc('record_sale', {
    p_merchant_id: merchantId,
    p_items: billItems.map((it) => ({ item_id: it.itemId, name: it.name, qty: it.qty, price: it.price })),
    p_total: total,
  });
  throwIfError(error, "Could not record this sale.");
  return data;
}

export function subscribeToSales(merchantId, callback, onError) {
  async function fetchAndEmit() {
    const { data, error } = await supabase.from('merchant_sales').select('*').eq('merchant_id', merchantId).order('created_at', { ascending: false });
    if (error) {
      console.error('subscribeToSales:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load your sales.');
      else callback([]);
      return;
    }
    // Screens filter sales by a plain epoch-ms 'ts' field, matching the
    // existing screen shape (which uses both ts and createdAt) - added
    // here at the boundary so every consumer keeps working unmodified,
    // rather than patching each screen's date-math individually.
    callback(toCamelList(data).map((s) => ({ ...s, ts: new Date(s.createdAt).getTime() })));
  }
  fetchAndEmit();
  const channel = supabase
    .channel(`sales-${merchantId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'merchant_sales', filter: `merchant_id=eq.${merchantId}` }, fetchAndEmit)
    .subscribe();
  return () => supabase.removeChannel(channel);
}

export async function addExpense(merchantId, note, amount) {
  const { error } = await supabase.from('merchant_expenses').insert({ merchant_id: merchantId, note, amount });
  throwIfError(error, "Could not add this expense.");
}

export function subscribeToExpenses(merchantId, callback, onError) {
  async function fetchAndEmit() {
    const { data, error } = await supabase.from('merchant_expenses').select('*').eq('merchant_id', merchantId).order('created_at', { ascending: false });
    if (error) {
      console.error('subscribeToExpenses:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load your expenses.');
      else callback([]);
      return;
    }
    callback(toCamelList(data).map((e) => ({ ...e, ts: new Date(e.createdAt).getTime() })));
  }
  fetchAndEmit();
  const channel = supabase
    .channel(`expenses-${merchantId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'merchant_expenses', filter: `merchant_id=eq.${merchantId}` }, fetchAndEmit)
    .subscribe();
  return () => supabase.removeChannel(channel);
}

// ===================== PROVIDER DISCOVERY, REVIEWS & PROFILE =====================
// Reviews and the extra profile fields (about/experience/working hours)
// are genuinely new - nothing like this existed before Phase 2. Rating
// and verification everywhere below reuse real existing fields
// (verification_status, merchant_services) rather than inventing
// duplicates of something that already exists.

export function subscribeToProvidersByCategory(category, lat, lng, callback, onError) {
  let active = true;
  let channel = null;
  const fetchAndEmit = async () => {
    if (!active || lat == null || lng == null) { callback([]); return; }
    const { data, error } = await supabase.rpc('get_nearby_service_providers', {
      p_category: category, p_lat: Number(lat), p_lng: Number(lng), p_radius_km: 60,
    });
    if (!active) return;
    if (error) {
      console.error('subscribeToProvidersByCategory:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load nearby providers.');
      else callback([]);
      return;
    }
    callback(toCamelList(data));
  };
  fetchAndEmit();
  channel = supabase.channel(`providers-${category}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'merchants', filter: `cat=eq.${category}` }, fetchAndEmit)
    .subscribe();
  return () => { active = false; if (channel) supabase.removeChannel(channel); };
}

/** Cheapest listed service price per provider, batched into one query
 * rather than one round-trip per card in a list. */
export async function fetchStartingPrices(providerIds) {
  if (!providerIds.length) return {};
  const { data, error } = await supabase.from('merchant_services').select('merchant_id, price, is_available').in('merchant_id', providerIds);
  throwIfError(error, "Could not load pricing information.");
  const map = {};
  (data || []).filter((row) => row.is_available !== false).forEach((row) => {
    if (map[row.merchant_id] == null || Number(row.price) < Number(map[row.merchant_id])) map[row.merchant_id] = Number(row.price);
  });
  return map;
}

/** Average rating + review count per provider, batched the same way. */
export async function fetchProviderRatingsSummary(providerIds) {
  if (!providerIds.length) return {};
  const { data } = await supabase.from('service_reviews').select('provider_id, rating').in('provider_id', providerIds);
  const totals = {};
  (data || []).forEach((row) => {
    if (!totals[row.provider_id]) totals[row.provider_id] = { sum: 0, count: 0 };
    totals[row.provider_id].sum += row.rating;
    totals[row.provider_id].count += 1;
  });
  const result = {};
  Object.entries(totals).forEach(([id, { sum, count }]) => { result[id] = { avg: sum / count, count }; });
  return result;
}

export function subscribeToProviderReviews(providerId, callback, onError) {
  async function fetchAndEmit() {
    const { data, error } = await supabase.from('service_reviews').select('*').eq('provider_id', providerId).order('created_at', { ascending: false });
    if (error) {
      console.error('subscribeToProviderReviews:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load reviews.');
      else callback({ reviews: [], avgRating: 0, count: 0 });
      return;
    }
    const reviews = toCamelList(data);
    const avg = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;
    callback({ reviews, avgRating: avg, count: reviews.length });
  }
  fetchAndEmit();
  const channel = supabase
    .channel(`provider-reviews-${providerId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'service_reviews', filter: `provider_id=eq.${providerId}` }, fetchAndEmit)
    .subscribe();
  return () => supabase.removeChannel(channel);
}

export async function submitReview(requestId, providerId, rating, comment) {
  const user = await currentUserOrThrow();
  const numericRating = Number(rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) throw new Error('Rating must be between 1 and 5.');
  const { error } = await supabase.rpc('submit_service_review', {
    p_request_id: requestId, p_provider_id: providerId, p_rating: numericRating, p_comment: String(comment || '').trim().slice(0, 1000),
  });
  throwIfError(error, 'Could not submit review.');
}

export async function updateProviderProfile(providerId, updates) {
  const user = await currentUserOrThrow();
  if (user.id !== providerId) throw new Error('You can only edit your own provider profile.');
  const payload = toSnake(updates);
  if (payload.name !== undefined) payload.name = assertText(payload.name, 'Business name', 120);
  if (payload.about_text !== undefined && String(payload.about_text).length > 2000) throw new Error('About section is too long.');
  const { error } = await supabase.rpc('update_provider_profile', { p_provider_id: providerId, p_updates: payload });
  throwIfError(error, 'Could not update provider profile.');
}

// ===================== SAVED LOCATIONS =====================
export function subscribeToSavedLocations(callback, onError) {
  let unsubscribed = false;
  let channel = null;
  (async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || unsubscribed) return;
    async function fetchAndEmit() {
      const { data, error } = await supabase.from('customer_saved_locations').select('*').eq('customer_id', user.id).order('created_at', { ascending: false });
      if (error) {
        console.error('subscribeToSavedLocations:', error.message);
        if (onError) onError(translateError(error.message) || 'Could not load your saved locations.');
        else callback([]);
        return;
      }
      callback(toCamelList(data));
    }
    fetchAndEmit();
    channel = supabase.channel(`saved-locations-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_saved_locations', filter: `customer_id=eq.${user.id}` }, fetchAndEmit)
      .subscribe();
  })();
  return () => { unsubscribed = true; if (channel) supabase.removeChannel(channel); };
}

export async function addSavedLocation(label, address, lat, lng) {
  const user = await currentUserOrThrow();
  const safeLabel = assertText(label, 'Location label', 50);
  const safeAddress = assertText(address, 'Address', 500);
  const latitude = lat == null ? null : Number(lat);
  const longitude = lng == null ? null : Number(lng);
  if ((latitude == null) !== (longitude == null) || (latitude != null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180))) throw new Error('Invalid location coordinates.');
  const { error } = await supabase.from('customer_saved_locations').insert({
    customer_id: user.id, label: safeLabel, address: safeAddress, lat: latitude, lng: longitude,
  });
  throwIfError(error, 'Could not save location.');
}

export async function deleteSavedLocation(id) {
  const user = await currentUserOrThrow();
  const { error } = await supabase.from('customer_saved_locations').delete().eq('id', id).eq('customer_id', user.id);
  throwIfError(error, 'Could not delete saved location.');
}

// ===================== NOTIFICATIONS =====================
// In-app only - there's no push notification infrastructure (no Expo push
// tokens, no FCM) wired up yet, so this is a real notification list a
// user sees when they open the app, not a push alert on their lock screen.
// Rows get created at the actual moments something happens (a quote
// arrives, a quote gets accepted) rather than needing a database trigger.

async function createNotification(userId, title, body, type) {
  const { error } = await supabase.from('notifications').insert({ user_id: userId, title, body, type, read: false });
  throwIfError(error, 'Could not create notification.');
}

export function subscribeToNotifications(callback, onError) {
  let unsubscribed = false;
  let channel = null;
  (async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || unsubscribed) return;
    async function fetchAndEmit() {
      const { data, error } = await supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(50);
      if (error) {
        console.error('subscribeToNotifications:', error.message);
        if (onError) onError(translateError(error.message) || 'Could not load notifications.');
        else callback([]);
        return;
      }
      callback(toCamelList(data));
    }
    fetchAndEmit();
    channel = supabase.channel(`notifications-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` }, fetchAndEmit)
      .subscribe();
  })();
  return () => { unsubscribed = true; if (channel) supabase.removeChannel(channel); };
}

export async function markNotificationRead(id) {
  const user = await currentUserOrThrow();
  const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id).eq('user_id', user.id);
  throwIfError(error, 'Could not update notification.');
}

// ===================== SERVICE REQUESTS & QUOTES (marketplace model) =====================
// A customer posts a request (category + description + location). Nearby
// providers in that category see it on their home feed and can send a
// quote. Once at least one quote exists, the request moves from "open" to
// "quoted" so it drops off other providers' feeds - first-come-first-served
// on responding, not a race to be accepted.

export function subscribeToNearbyRequests(category, providerLat, providerLng, providerId, callback, onError) {
  let active = true;
  let channel = null;
  const fetchAndEmit = async () => {
    if (!active || providerLat == null || providerLng == null || !providerId) { callback([]); return; }
    const { data, error } = await supabase.rpc('get_nearby_service_requests', {
      p_category: category, p_lat: Number(providerLat), p_lng: Number(providerLng), p_radius_km: 60, p_provider_id: providerId,
    });
    if (!active) return;
    if (error) {
      console.error('subscribeToNearbyRequests:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load nearby requests.');
      else callback([]); // no error handler passed - preserve old behavior exactly
      return;
    }
    callback(toCamelList(data));
  };
  fetchAndEmit();
  channel = supabase.channel(`requests-${category}-${providerId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests', filter: `category=eq.${category}` }, fetchAndEmit)
    .subscribe();
  return () => { active = false; if (channel) supabase.removeChannel(channel); };
}

export async function submitServiceRequest(category, description, address, lat, lng, extra = {}) {
  const user = await currentUserOrThrow();
  const safeCategory = assertText(category, 'Service category', 80);
  const safeDescription = assertText(description, 'Job description', 2000);
  const safeAddress = assertText(address, 'Job location', 500);
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error('Please attach a valid location so nearby providers can be matched.');
  }
  const budget = extra.budget == null || extra.budget === '' ? null : assertFinitePositiveNumber(extra.budget, 'Budget');
  const photoPaths = Array.isArray(extra.photoPaths) ? extra.photoPaths.slice(0, 5) : [];
  const { data, error } = await supabase.rpc('create_service_request', {
    p_category: safeCategory, p_description: safeDescription, p_address: safeAddress,
    p_lat: latitude, p_lng: longitude, p_photo_paths: photoPaths,
    p_preferred_date: extra.preferredDate || null, p_preferred_time: extra.preferredTime || null, p_budget: budget,
  });
  throwIfError(error, 'Could not post service request.');
  return toCamel(data);
}

/** Uploads request photos before the request row exists yet, so a stable
 * random prefix is used instead of the eventual request id. */
export async function attachRequestPhotos(requestId, photoPaths) {
  const safePaths = (Array.isArray(photoPaths) ? photoPaths : []).slice(0, 5);
  const { error } = await supabase.rpc('attach_service_request_photos', { p_request_id: requestId, p_photo_paths: safePaths });
  throwIfError(error, 'Could not attach service photos.');
}

export async function publishServiceRequest(requestId) {
  const { data, error } = await supabase.rpc('publish_service_request', { p_request_id: requestId });
  throwIfError(error, 'Could not publish service request.');
  return toCamel(data);
}

export async function discardServiceRequest(requestId) {
  const { error } = await supabase.rpc('discard_service_request', { p_request_id: requestId });
  throwIfError(error, 'Could not discard draft service request.');
}

export async function uploadRequestPhoto(localUri, requestId) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not logged in');
  const response = await fetch(localUri);
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) throw new Error('Only image files are allowed.');
  if (blob.size > 10 * 1024 * 1024) throw new Error('Each photo must be 10 MB or smaller.');
  const extension = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
  if (!requestId) throw new Error('Request ID is required for photo upload.');
  const path = `requests/${requestId}/${Date.now()}-${Math.round(Math.random() * 1e6)}.${extension}`;
  const { error } = await supabase.storage.from('service-request-photos').upload(path, blob, { contentType: blob.type, upsert: false });
  throwIfError(error, "Could not upload this photo.");
  return path;
}

export async function getRequestPhotoUrl(path) {
  const { data } = await supabase.storage.from('service-request-photos').createSignedUrl(path, 3600);
  return data?.signedUrl || null;
}

export async function getWorkPhotoUrl(path) {
  const { data } = await supabase.storage.from('merchant-work-photos').createSignedUrl(path, 3600);
  return data?.signedUrl || null;
}

export async function uploadDisputePhoto(localUri) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not logged in');
  const response = await fetch(localUri);
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) throw new Error('Only image files are allowed.');
  if (blob.size > 10 * 1024 * 1024) throw new Error('Each photo must be 10 MB or smaller.');
  const extension = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
  // Path must start with the customer's own user id - the dispute-photos
  // storage policy checks this exact prefix to decide who can read/write.
  const path = `${user.id}/${Date.now()}-${Math.round(Math.random() * 1e6)}.${extension}`;
  const { error } = await supabase.storage.from('dispute-photos').upload(path, blob, { contentType: blob.type, upsert: false });
  throwIfError(error, "Could not upload this photo.");
  return path;
}

export async function getDisputePhotoUrl(path) {
  const { data } = await supabase.storage.from('dispute-photos').createSignedUrl(path, 3600);
  return data?.signedUrl || null;
}

export async function createDispute(quoteId, reason, description, photoPaths = []) {
  const { data, error } = await supabase.rpc('create_dispute', {
    p_quote_id: quoteId, p_reason: reason, p_description: description, p_photo_paths: photoPaths,
  });
  throwIfError(error, 'Could not submit your report. Please try again.');
  return toCamel(data);
}

export async function deleteRequestPhotos(paths) {
  const safePaths = (Array.isArray(paths) ? paths : []).filter(Boolean);
  if (!safePaths.length) return;
  const { error } = await supabase.storage.from('service-request-photos').remove(safePaths);
  throwIfError(error, 'Could not clean up uploaded photos.');
}

export function subscribeToCustomerRequests(callback, onError) {
  let unsubscribed = false;
  let channel = null;
  (async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || unsubscribed) return;
    async function fetchAndEmit() {
      const { data, error } = await supabase.from('service_requests').select('*').eq('customer_id', user.id).order('created_at', { ascending: false });
      if (error) {
        console.error('subscribeToCustomerRequests:', error.message);
        if (onError) onError(translateError(error.message) || 'Could not load your requests.');
        else callback([]);
        return;
      }
      callback(toCamelList(data));
    }
    fetchAndEmit();
    channel = supabase
      .channel(`customer-requests-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests', filter: `customer_id=eq.${user.id}` }, fetchAndEmit)
      .subscribe();
  })();
  return () => { unsubscribed = true; if (channel) supabase.removeChannel(channel); };
}

/** A provider quoting a request. Also flips the request to "quoted" so it
 * stops showing on other providers' open-requests feed. */
export async function sendQuote(requestId, providerId, price, message) {
  const user = await currentUserOrThrow();
  if (user.id !== providerId) throw new Error('You can only quote as your own provider account.');
  const safePrice = assertFinitePositiveNumber(price, 'Quote price');
  const safeMessage = String(message || '').trim().slice(0, 1000);
  const { data, error } = await supabase.rpc('send_service_quote', {
    p_request_id: requestId, p_price: safePrice, p_message: safeMessage,
  });
  throwIfError(error, 'Could not send quote.');
  return toCamel(data);
}

/** "Orders" tab for a provider - every quote they've ever sent, with the
 * originating request's details joined in so the screen doesn't need a
 * second round-trip per row. */
export function subscribeToMyQuotes(providerId, callback, onError) {
  let active = true;
  let channel = null;
  const fetchAndEmit = async () => {
    if (!active) return;
    const { data, error } = await supabase.rpc('get_provider_quotes', { p_provider_id: providerId });
    if (!active) return;
    if (error) {
      console.error('subscribeToMyQuotes:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load your quotes.');
      else callback([]);
      return;
    }
    callback((data || []).map((row) => ({
      ...toCamel(row),
      request: row.request ? toCamel(row.request) : null,
    })));
  };
  fetchAndEmit();
  channel = supabase.channel(`quotes-${providerId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'service_quotes', filter: `provider_id=eq.${providerId}` }, fetchAndEmit)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'service_bookings', filter: `provider_id=eq.${providerId}` }, fetchAndEmit)
    .subscribe();
  return () => { active = false; if (channel) supabase.removeChannel(channel); };
}

export function subscribeToQuotesForRequest(requestId, callback, onError) {
  async function fetchAndEmit() {
    // get_quotes_for_request does the provider-name join AND the phone/
    // address acceptance-gating server-side in one call - replaces the
    // previous raw select('*') + separate client-side merge, which had no
    // safe way to gate phone/address by acceptance status at all.
    const { data, error } = await supabase.rpc('get_quotes_for_request', { p_request_id: requestId });
    if (error) {
      console.error('subscribeToQuotesForRequest:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load quotes.');
      else callback([]);
      return;
    }
    callback(toCamelList(data));
  }
  fetchAndEmit();
  const channel = supabase
    .channel(`quotes-for-${requestId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'service_quotes', filter: `request_id=eq.${requestId}` }, fetchAndEmit)
    .subscribe();
  return () => supabase.removeChannel(channel);
}

/** For the Compare Quotes screen specifically - joins each quote with its
 * provider's name/verification/rating, since a comparison view needs more
 * than the bare quote row that subscribeToQuotesForRequest returns. A
 * one-time fetch (not a live subscription) since this is a deliberate
 * "let me look at these side by side" moment, not a live-updating list. */
export async function fetchQuotesForComparison(requestId) {
  const { data: quotes } = await supabase.from('service_quotes').select('*').eq('request_id', requestId).order('price', { ascending: true });
  const quoteList = toCamelList(quotes);
  if (!quoteList.length) return [];

  const providerIds = quoteList.map((q) => q.providerId);
  const { data: providers, error: providerError } = await supabase.rpc('get_public_service_providers', { p_provider_ids: providerIds });
  if (providerError) throw providerError;
  const providerMap = {};
  toCamelList(providers).forEach((p) => { providerMap[p.id] = p; });
  const ratings = await fetchProviderRatingsSummary(providerIds);

  return quoteList.map((q) => ({
    ...q,
    provider: providerMap[q.providerId] || null,
    rating: ratings[q.providerId] || null,
  }));
}

export async function respondToQuote(quoteId, status) {
  if (!['accepted', 'rejected'].includes(status)) throw new Error('Invalid quote response.');
  const { data, error } = await supabase.rpc('respond_to_service_quote', { p_quote_id: quoteId, p_status: status });
  throwIfError(error, 'Could not update quote.');
  return toCamel(data);
}

const BOOKING_STAGES = ['confirmed', 'on_the_way', 'arrived', 'in_progress', 'completed'];
export function nextBookingStage(current) {
  const idx = BOOKING_STAGES.indexOf(current);
  return idx >= 0 && idx < BOOKING_STAGES.length - 1 ? BOOKING_STAGES[idx + 1] : null;
}

export async function updateBookingStatus(quoteId, bookingStatus, reason = '') {
  if (![...BOOKING_STAGES, 'cancelled', 'disputed'].includes(bookingStatus)) throw new Error('Invalid booking status.');
  const { data, error } = await supabase.rpc('update_service_booking_status', { p_quote_id: quoteId, p_status: bookingStatus, p_reason: reason });
  throwIfError(error, 'Could not update booking status.');
  return toCamel(data);
}

export async function cancelServiceBooking(quoteId, reason = '') {
  const { data, error } = await supabase.rpc('cancel_service_booking', { p_quote_id: quoteId, p_reason: String(reason || '').slice(0, 500) });
  throwIfError(error, 'Could not cancel booking.');
  return toCamel(data);
}

export async function fetchProviderBusinessSummary(providerId) {
  const user = await currentUserOrThrow();
  if (user.id !== providerId) throw new Error('Unauthorized provider.');
  const { data, error } = await supabase.rpc('get_provider_business_summary', { p_provider_id: providerId });
  throwIfError(error, 'Could not load business summary.');
  return data || { business_given: 0, completed_services: 0, average_job_value: 0 };
}

// ===================== CATEGORY COMMUNITY (fellow providers only) =====================
// Same community_posts table as the general Atpeek Community, just scoped
// by a `category` column - null category = general/everyone, a category
// value = visible only to providers in that same category. One table,
// one moderation queue in Hub, two different feeds client-side.

export function subscribeToCategoryPosts(category, callback, onError) {
  async function fetchAndEmit() {
    const { data, error } = await supabase.from('community_posts').select('*').eq('status', 'approved').eq('category_scope', category).order('created_at', { ascending: false });
    if (error) {
      console.error('subscribeToCategoryPosts:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load posts.');
      else callback([]);
      return;
    }
    callback(toCamelList(data));
  }
  fetchAndEmit();
  const channel = supabase
    .channel(`category-community-${category}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'community_posts', filter: `category_scope=eq.${category}` }, fetchAndEmit)
    .subscribe();
  return () => supabase.removeChannel(channel);
}

export async function submitCategoryPost(authorName, category, text) {
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from('community_posts').insert({
    author_id: user?.id ?? null, author_name: authorName, category: 'Lead', category_scope: category, text, status: 'pending',
  });
  throwIfError(error, "Could not post this.");
}

// ===================== COMMUNITY (moderated feed) =====================

/** Only approved posts are shown to any user - matches the "team approves
 * before it goes public" rule from the original design. */
export function subscribeToApprovedPosts(callback, onError) {
  async function fetchAndEmit() {
    const { data, error } = await supabase.from('community_posts').select('*').eq('status', 'approved').is('category_scope', null).order('created_at', { ascending: false });
    if (error) {
      console.error('subscribeToApprovedPosts:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load posts.');
      else callback([]);
      return;
    }
    callback(toCamelList(data));
  }
  fetchAndEmit();
  const channel = supabase
    .channel('community-approved')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'community_posts' }, fetchAndEmit)
    .subscribe();
  return () => supabase.removeChannel(channel);
}

/** Submitting a post creates it in "pending" status - it won't show
 * anywhere publicly until approved via Atpeek Hub. */
export async function submitCommunityPost(authorName, category, text) {
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from('community_posts').insert({
    author_id: user?.id ?? null, author_name: authorName, category, text, status: 'pending',
  });
  throwIfError(error, "Could not post this.");
}

// ===================== ORDERS =====================
// placeOrder and updateOrderStatus call real Edge Functions (create-order,
// update-order-status), already deployed and tested earlier this session -
// the client sends only productIds and quantities; price, stock, and
// totals are computed server-side inside the create_order/update_order_
// status Postgres functions, and RLS blocks any direct client write to
// /orders entirely, matching the original Cloud Function design exactly.

export async function placeOrder(merchantId, customerName, items, deliveryType, address) {
  const { data, error } = await supabase.functions.invoke('create-order', {
    body: {
      merchantId, customerName,
      items: items.map((it) => ({ productId: it.itemId, qty: it.qty })),
      deliveryType, address,
    },
  });
  if (error) {
    let message = error.message;
    if (error.context && typeof error.context.json === 'function') {
      try { const parsed = await error.context.json(); if (parsed?.error) message = parsed.error; } catch { /* fall through to generic message */ }
    }
    throw new Error(message);
  }
  return toCamel(data);
}

export function subscribeToOrders(merchantId, callback, onError) {
  async function fetchAndEmit() {
    const { data, error } = await supabase.from('orders').select('*').eq('merchant_id', merchantId).order('created_at', { ascending: false });
    if (error) {
      console.error('subscribeToOrders:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load orders.');
      else callback([]);
      return;
    }
    callback(toCamelList(data));
  }
  fetchAndEmit();
  const channel = supabase
    .channel(`orders-${merchantId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `merchant_id=eq.${merchantId}` }, fetchAndEmit)
    .subscribe();
  return () => supabase.removeChannel(channel);
}

export async function updateOrderStatus(merchantId, orderId, nextStatus) {
  const { data, error } = await supabase.functions.invoke('update-order-status', {
    body: { merchantId, orderId, nextStatus },
  });
  if (error) {
    let message = error.message;
    if (error.context && typeof error.context.json === 'function') {
      try { const parsed = await error.context.json(); if (parsed?.error) message = parsed.error; } catch { /* fall through to generic message */ }
    }
    throw new Error(message);
  }
  return toCamel(data);
}

// Customer's orders live tagged with their own phone number - a plain
// filtered query replaces the legacy cross-merchant order collection query.
// NOTE: customer auth (phone/OTP) is still deferred, so `customerPhone`
// will only ever be populated once that flow is wired - this function is
// ported now for interface consistency with AppState.js, not because it's
// reachable yet.
export function subscribeToCustomerOrders(customerPhone, callback, onError) {
  async function fetchAndEmit() {
    const { data, error } = await supabase.from('orders').select('*').eq('customer_phone', customerPhone).order('created_at', { ascending: false });
    if (error) {
      console.error('subscribeToCustomerOrders:', error.message);
      if (onError) onError(translateError(error.message) || 'Could not load your orders.');
      else callback([]);
      return;
    }
    callback(toCamelList(data));
  }
  fetchAndEmit();
  const channel = supabase
    .channel(`customer-orders-${customerPhone}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `customer_phone=eq.${customerPhone}` }, fetchAndEmit)
    .subscribe();
  return () => supabase.removeChannel(channel);
}

// ===================== SETUP STORE (mandatory, first login) =====================

/** Uploads a merchant's payment QR image and saves the reference on their
 * own merchant row. Optional per explicit decision - can be skipped and
 * added later; does not block setup_complete. */
export async function uploadPaymentQr(merchantId, file) {
  const path = `${merchantId}/qr-${Date.now()}.jpg`;
  const { error: upErr } = await supabase.storage.from('merchant-payment-qr').upload(path, file);
  throwIfError(upErr, "Could not upload your payment QR code.");
  const { error: dbErr } = await supabase.rpc('set_merchant_payment_qr', { p_merchant_id: merchantId, p_path: path });
  throwIfError(dbErr, 'Could not save payment QR reference.');
  return path;
}

/** Marks Setup Store as done - this is the one flag LoginScreen checks to
 * decide whether a merchant lands on SetupStore or MerchantHome. */
export async function getMerchantPaymentQrUrl(merchantId, path) {
  const user = await currentUserOrThrow();
  if (user.id !== merchantId) throw new Error('Unauthorized.');
  if (!path) return null;
  const { data, error } = await supabase.storage.from('merchant-payment-qr').createSignedUrl(path, 300);
  throwIfError(error, 'Could not load payment QR.');
  return data?.signedUrl || null;
}

export async function completeServiceProviderSetup(merchantId, services) {
  const user = await currentUserOrThrow();
  if (user.id !== merchantId) throw new Error('You can only complete your own setup.');
  if (!Array.isArray(services) || services.length === 0) throw new Error('Add at least one service.');
  const payload = services.map((service) => ({
    name: assertText(service.name, 'Service name', 100),
    pricing_type: service.pricingType || 'per_project',
    price: assertFinitePositiveNumber(service.price, 'Service price'),
    description: assertText(service.description, 'Service description', 1000),
    is_available: true,
  }));
  const { data, error } = await supabase.rpc('complete_service_provider_setup', {
    p_merchant_id: merchantId, p_services: payload,
  });
  throwIfError(error, 'Could not finish service setup.');
  return data;
}

export async function completeStoreSetup(merchantId) {
  const user = await currentUserOrThrow();
  if (user.id !== merchantId) throw new Error('You can only complete your own setup.');
  const { error } = await supabase.rpc('complete_merchant_setup', { p_merchant_id: merchantId });
  throwIfError(error, 'Could not complete setup.');
}
