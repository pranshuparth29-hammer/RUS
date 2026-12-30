// Google Maps search + map. Paste your key below; with no key the app uses Photon (OpenStreetMap).
const GOOGLE_KEY = '';

export let googleOn = false;
let token = null;

const script = (src) => new Promise((ok, fail) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = fail;
  document.head.appendChild(s);
});

export async function useGoogleMap(map, osmLayer) {
  if (!GOOGLE_KEY) return;
  try {
    let layer;
    window.gm_authFailure = () => { // bad or restricted key
      googleOn = false;
      if (layer) map.removeLayer(layer);
      osmLayer.addTo(map);
    };
    await new Promise((ok, fail) => {
      window.__gmReady = ok;
      script(`https://maps.googleapis.com/maps/api/js?key=${GOOGLE_KEY}&loading=async&libraries=places,geocoding&region=IN&callback=__gmReady`).catch(fail);
    });
    await script('https://cdn.jsdelivr.net/npm/leaflet.gridlayer.googlemutant@0.15.0/dist/Leaflet.GoogleMutant.js');
    layer = L.gridLayer.googleMutant({ type: 'roadmap' }).addTo(map);
    map.removeLayer(osmLayer);
    googleOn = true;
  } catch (e) {
    console.warn('Google Maps unavailable', e);
  }
}

export async function googleSearch(input, center) {
  const { AutocompleteSuggestion, AutocompleteSessionToken } = google.maps.places;
  token = token || new AutocompleteSessionToken();
  const origin = { lat: center[0], lng: center[1] };
  const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input, sessionToken: token, origin, includedRegionCodes: ['in'],
    locationBias: { center: origin, radius: 50000 },
  });
  return suggestions.filter((s) => s.placePrediction).map(({ placePrediction: p }) => {
    const name = p.mainText.text;
    return {
      name, short: name, address: p.secondaryText?.text || '',
      resolve: async () => {
        const place = p.toPlace();
        await place.fetchFields({ fields: ['location', 'formattedAddress'] });
        token = null; // a selection ends the billing session
        return { name, short: name, address: place.formattedAddress,
          lat: place.location.lat(), lng: place.location.lng() };
      },
    };
  });
}

export async function googleReverse(lat, lng) {
  const { results } = await new google.maps.Geocoder().geocode({ location: { lat, lng } });
  const best = results.find((r) => !r.types.includes('plus_code')) || results[0];
  const name = best.formatted_address.split(',')[0];
  return { name, short: name, address: best.formatted_address, lat, lng };
}
