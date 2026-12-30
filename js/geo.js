/**
 * Geolocation, Nominatim geocoding/reverse-geocoding, and OSRM routing helpers.
 * Includes graceful fallbacks so the app works reliably even offline or rate-limited.
 */

import { googleOn, googleSearch, googleReverse } from './google.js';

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getDeviceLocation(timeoutMs = 7000) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Geolocation not supported by this browser.'));
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Location request timed out.'));
      }
    }, timeoutMs + 500);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
      },
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 60000,
      }
    );
  });
}

function formatShortPlace(data) {
  const addr = data.address || {};
  const primary =
    data.name ||
    addr.amenity ||
    addr.building ||
    addr.neighbourhood ||
    addr.suburb ||
    addr.road ||
    addr.city_district ||
    addr.city ||
    (data.display_name ? data.display_name.split(',')[0].trim() : 'Pinned location');

  const secondaryParts = [
    addr.suburb || addr.neighbourhood,
    addr.city_district || addr.city || addr.town || addr.state_district,
  ].filter((part) => part && part !== primary);

  const uniqueSecondary = [...new Set(secondaryParts)].slice(0, 2).join(', ');
  return {
    name: primary,
    short: primary,
    address: data.display_name || (uniqueSecondary ? `${primary}, ${uniqueSecondary}` : primary),
  };
}

export async function reverseGeocode(lat, lng, signal) {
  if (googleOn) {
    try { return await googleReverse(lat, lng); } catch (e) { console.warn(e); }
  }
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lng)}&zoom=17&addressdetails=1`;
    const res = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`Reverse geocode HTTP ${res.status}`);
    const data = await res.json();
    const formatted = formatShortPlace(data);
    return {
      ...formatted,
      lat,
      lng,
    };
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    return {
      name: `Pinned location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      short: 'Pinned location',
      address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      lat,
      lng,
    };
  }
}

export async function searchPlaces(query, biasLatLng, cityPopularPlaces = [], signal) {
  const trimmed = (query || '').trim().toLowerCase();
  if (!trimmed) return [];

  // Instant local matches from city presets
  const localMatches = cityPopularPlaces
    .filter(
      (p) =>
        p.name.toLowerCase().includes(trimmed) ||
        p.address.toLowerCase().includes(trimmed) ||
        (p.short && p.short.toLowerCase().includes(trimmed))
    )
    .map((p) => ({ ...p, source: 'local' }));

  if (googleOn) {
    try {
      const found = await googleSearch(query, biasLatLng);
      if (signal?.aborted) throw new DOMException('Stale search', 'AbortError');
      return found;
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      console.warn(e);
    }
  }

  try {
    // Photon is built for search-as-you-type; Nominatim is not
    const [lat, lon] = biasLatLng;
    const params = new URLSearchParams({ q: query, lat, lon, limit: '7', bbox: '68,6,98,37' });
    const res = await fetch(`https://photon.komoot.io/api/?${params}`, { signal });
    if (!res.ok) throw new Error(`Search HTTP ${res.status}`);
    const remoteMatches = (await res.json()).features.map(({ properties: p, geometry }) => {
      const name = p.name || p.street || p.city || 'Unnamed place';
      const address = [...new Set([p.street, p.district, p.city, p.state, p.postcode])]
        .filter((x) => x && x !== name)
        .join(', ');
      const [lng, lat2] = geometry.coordinates;
      return { name, short: name, address, lat: lat2, lng, source: 'osm' };
    });

    // Merge local matches first (deduping very close coordinates)
    const merged = [...localMatches];
    for (const remote of remoteMatches) {
      const dup = merged.some((m) => haversineKm(m.lat, m.lng, remote.lat, remote.lng) < 0.15);
      if (!dup) merged.push(remote);
    }
    return merged.slice(0, 7);
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    return localMatches;
  }
}

/**
 * Generates a gentle curved arc polyline between two points as fallback when OSRM is unavailable.
 */
function buildFallbackCurve(pickup, drop, steps = 28) {
  const lat1 = pickup.lat;
  const lng1 = pickup.lng;
  const lat2 = drop.lat;
  const lng2 = drop.lng;

  const dLat = lat2 - lat1;
  const dLng = lng2 - lng1;
  const dist = Math.hypot(dLat, dLng) || 0.001;
  const offset = dist * 0.14;
  // Perpendicular vector
  const pLat = (-dLng / dist) * offset;
  const pLng = (dLat / dist) * offset;
  const cLat = (lat1 + lat2) / 2 + pLat;
  const cLng = (lng1 + lng2) / 2 + pLng;

  const coords = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    coords.push([
      inv * inv * lat1 + 2 * inv * t * cLat + t * t * lat2,
      inv * inv * lng1 + 2 * inv * t * cLng + t * t * lng2,
    ]);
  }
  return coords;
}

export async function fetchRoute(pickup, drop, signal) {
  const straightKm = haversineKm(pickup.lat, pickup.lng, drop.lat, drop.lng);

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${pickup.lng},${pickup.lat};${drop.lng},${drop.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    if (data.code !== 'Ok' || !data.routes || !data.routes[0]) {
      throw new Error('No driving route returned');
    }
    const route = data.routes[0];
    const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
    const distanceKm = Math.max(0.4, route.distance / 1000);
    // Urban Indian traffic adjustment over free-flow OSRM duration
    const durationMin = Math.max(4, Math.round((route.duration / 60) * 1.28));
    return {
      distanceKm,
      durationMin,
      coords,
      isRoadRoute: true,
    };
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    const roadKm = Math.max(0.5, straightKm * 1.32);
    const avgSpeedKmh = roadKm < 6 ? 20 : roadKm < 16 ? 25 : 31;
    const durationMin = Math.max(4, Math.round((roadKm / avgSpeedKmh) * 60));
    return {
      distanceKm: roadKm,
      durationMin,
      coords: buildFallbackCurve(pickup, drop),
      isRoadRoute: false,
    };
  }
}
