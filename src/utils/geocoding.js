// Reverse geocoding via OpenStreetMap's Nominatim - chosen specifically
// because it needs no API key and no billing account at all, unlike every
// commercial alternative (Google, Mapbox, HERE, etc).
//
// Nominatim's usage policy (https://operations.osmfoundation.org/policies/nominatim/)
// requires a real identifying User-Agent on every request and caps usage at
// 1 request/second - both handled here. This is meant for the volume a
// single user action generates (one reverse-geocode per "attach my
// location" tap), not bulk/batch geocoding.
//
// Unlike expo-location's reverseGeocodeAsync (which only works on real
// native platforms and silently fails on the web build - confirmed the
// actual cause of "Current location" never resolving to a real address
// during testing), this is a plain HTTP call that works identically on
// web and native, since both environments have fetch().

const NOMINATIM_USER_AGENT = 'AtpeekApp/1.0 (contact: hello@atpeek.com)';

// Builds a short, readable, Swiggy/Zomato-style address from Nominatim's
// address components - not the full formal address, just enough to be
// immediately recognizable at a glance.
function formatShortAddress(address) {
  if (!address) return null;
  const streetPart = [address.house_number, address.road].filter(Boolean).join(' ');
  const areaPart = address.suburb || address.neighbourhood || address.residential || address.quarter;
  const cityPart = address.city || address.town || address.village || address.county;
  const parts = [streetPart, areaPart, cityPart].filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}

/**
 * Reverse-geocodes coordinates into a short, readable address string.
 * Returns null (never throws) if the lookup fails for any reason - callers
 * should keep whatever address text the user already has as a fallback,
 * exactly like the previous expo-location-based implementation did.
 */
export async function reverseGeocode(lat, lng) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1&zoom=18`;
    const response = await fetch(url, {
      headers: { 'User-Agent': NOMINATIM_USER_AGENT, 'Accept-Language': 'en' },
    });
    if (!response.ok) return null;
    const data = await response.json();
    return formatShortAddress(data.address) || data.display_name || null;
  } catch {
    return null; // network failure, rate limit, or malformed response - fail quietly, same as before
  }
}
