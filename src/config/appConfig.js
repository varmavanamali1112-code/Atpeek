// Centralized configuration - values referenced across multiple screens
// live here once, instead of being hardcoded in each place that needs them.
// Change any of these in exactly one place when they need to change.

export const APP_CONFIG = {
  // The public domain customers land on when they scan a store's QR or
  // open a shared store link. This is a placeholder until a real domain
  // is purchased and pointed at a real public storefront page - update
  // this one line once that exists, rather than hunting through screens.
  storeLinkDomain: 'atpeek.in',

  // Merchant subscription - referenced from Profile/exclusivity screens
  // instead of being typed as a literal "₹999" in multiple places.
  merchantSubscription: {
    priceLabel: '₹999',
    period: 'year',
  },
};

// Builds the public store URL for a given merchant. Falls back to the
// merchant's raw provider ID as the slug if no custom slug has
// been set yet (e.g. by a future Employee onboarding flow) - this
// guarantees every store always has a *working* link, even before a
// nicer human-readable slug system exists.
export function getStoreUrl(merchant) {
  const slug = merchant?.slug || merchant?.id;
  return `https://${APP_CONFIG.storeLinkDomain}/store/${slug}`;
}
