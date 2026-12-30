/**
 * RideHub — Main application controller
 * Merges Uber, Rapido, and Green SM into a single Uber-style map & comparison flow.
 */

import { buildTripContext, fetchLiveWeather } from './context.js';
import { CITY_PRESETS, PROVIDERS } from './data.js';
import {
  fetchRoute,
  getDeviceLocation,
  reverseGeocode,
  searchPlaces,
} from './geo.js';
import { useGoogleMap } from './google.js';
import { UI_ICONS, getVehicleIcon } from './icons.js';
import {
  exportSamplesAsCSV,
  exportSamplesAsJSON,
  getModelStats,
  recordFeedbackSample,
  resetModelData,
} from './ml.js';
import { computeRideEstimates, formatINR } from './pricing.js';

const RECENTS_KEY = 'ridehub_recent_trips_v1';
const PENDING_FB_KEY = 'ridehub_pending_feedback_v1';

const state = {
  cityId: 'delhi',
  demandMode: 'auto',
  pickup: null, // { name, short, address, lat, lng }
  drop: null,
  activeField: null, // 'pickup' | 'drop'
  mapPickTarget: null, // null | 'pickup' | 'drop'
  route: null, // { distanceKm, durationMin, coords, isRoadRoute }
  weather: null,
  context: null,
  estimates: [],
  surge: { mult: 1.0, label: 'Standard fares', level: 'normal' },
  modelStats: { count: 0, maeINR: null, mapePct: null, stage: 'Base model' },
  pendingFeedback: null,
  fbProvider: 'uber',
  fbRideId: null,
  fbTimer: null,
  providerFilter: 'all',
  categoryFilter: 'all',
  sortBy: 'cheapest',
  selectedRideId: null,
  suggestions: [],
  activeSuggestionIndex: -1,
  searchAbort: null,
  searchTimer: null,
  routeAbort: null,
  toastTimer: null,
  sheetState: 'default', // 'default' | 'expanded' | 'collapsed'
};

// Map objects
let map;
let pickupMarker = null;
let dropMarker = null;
let routeLine = null;
let routeOutline = null;

// DOM refs
const el = {
  citySelect: document.getElementById('city-select'),
  demandSelect: document.getElementById('demand-select'),
  btnInfo: document.getElementById('btn-info'),
  btnDisclaimerInfo: document.getElementById('btn-disclaimer-info'),
  routeMapPill: document.getElementById('route-map-pill'),
  routeMapDistance: document.getElementById('route-map-distance'),
  routeMapDuration: document.getElementById('route-map-duration'),
  btnMapMode: document.getElementById('btn-map-mode'),
  mapModeLabel: document.getElementById('map-mode-label'),
  mapPickHint: document.getElementById('map-pick-hint'),
  btnLocateFab: document.getElementById('btn-locate-fab'),

  panel: document.getElementById('panel'),
  sheetHandle: document.getElementById('sheet-handle'),
  stepSearch: document.getElementById('step-search'),
  stepCatalogue: document.getElementById('step-catalogue'),

  locationStatus: document.getElementById('location-status'),
  locationStatusText: document.getElementById('location-status-text'),

  inputPickup: document.getElementById('input-pickup'),
  inputDrop: document.getElementById('input-drop'),
  btnClearPickup: document.getElementById('btn-clear-pickup'),
  btnClearDrop: document.getElementById('btn-clear-drop'),
  btnUseGps: document.getElementById('btn-use-gps'),
  btnSwap: document.getElementById('btn-swap'),

  suggestionsContainer: document.getElementById('suggestions-container'),
  suggestionsList: document.getElementById('suggestions-list'),
  btnSeePrices: document.getElementById('btn-see-prices'),

  quickSection: document.getElementById('quick-places-section'),
  quickSectionTitle: document.getElementById('quick-section-title'),
  quickList: document.getElementById('quick-places-list'),
  btnClearRecents: document.getElementById('btn-clear-recents'),

  btnBackSearch: document.getElementById('btn-back-search'),
  catRouteEdit: document.getElementById('cat-route-edit'),
  summaryPickup: document.getElementById('summary-pickup'),
  summaryDrop: document.getElementById('summary-drop'),
  summaryDistance: document.getElementById('summary-distance'),
  summaryDuration: document.getElementById('summary-duration'),
  summarySurge: document.getElementById('summary-surge'),

  providerFilters: document.getElementById('provider-filters'),
  categoryFilters: document.getElementById('category-filters'),
  sortSelect: document.getElementById('sort-select'),
  rideList: document.getElementById('ride-list'),
  btnBookSelected: document.getElementById('btn-book-selected'),
  bookBtnLabel: document.getElementById('book-btn-label'),

  handoffModal: document.getElementById('handoff-modal'),
  btnCloseHandoff: document.getElementById('btn-close-handoff'),
  handoffBadge: document.getElementById('handoff-provider-badge'),
  handoffTitle: document.getElementById('handoff-title'),
  handoffSubtitle: document.getElementById('handoff-subtitle'),
  handoffVehicleIcon: document.getElementById('handoff-vehicle-icon'),
  handoffRideName: document.getElementById('handoff-ride-name'),
  handoffRideMeta: document.getElementById('handoff-ride-meta'),
  handoffRidePrice: document.getElementById('handoff-ride-price'),
  handoffPickup: document.getElementById('handoff-pickup'),
  handoffDrop: document.getElementById('handoff-drop'),
  btnCopyPickup: document.getElementById('btn-copy-pickup'),
  btnCopyDrop: document.getElementById('btn-copy-drop'),
  handoffNote: document.getElementById('handoff-note'),
  btnOpenApp: document.getElementById('btn-open-app'),
  btnCopyRoute: document.getElementById('btn-copy-route'),
  linkPlayStore: document.getElementById('link-play-store'),
  linkAppStore: document.getElementById('link-app-store'),
  webLinkSep: document.getElementById('web-link-sep'),
  linkWebFallback: document.getElementById('link-web-fallback'),

  infoModal: document.getElementById('info-modal'),
  btnCloseInfo: document.getElementById('btn-close-info'),

  contextChips: document.getElementById('context-chips'),
  btnMlStatus: document.getElementById('btn-ml-status'),
  mlPillText: document.getElementById('ml-pill-text'),

  feedbackPopup: document.getElementById('feedback-popup'),
  btnCloseFeedback: document.getElementById('btn-close-feedback'),
  fbProviderRow: document.getElementById('fb-provider-row'),
  fbRideSelect: document.getElementById('fb-ride-select'),
  fbActualFare: document.getElementById('fb-actual-fare'),
  fbPredictedLabel: document.getElementById('fb-predicted-label'),
  fbContextTags: document.getElementById('fb-context-tags'),
  btnSubmitFeedback: document.getElementById('btn-submit-feedback'),

  mlModal: document.getElementById('ml-modal'),
  btnCloseMl: document.getElementById('btn-close-ml'),
  mlStatCount: document.getElementById('ml-stat-count'),
  mlStatMae: document.getElementById('ml-stat-mae'),
  mlStatStage: document.getElementById('ml-stat-stage'),
  mlLiveFeatures: document.getElementById('ml-live-features'),
  mlProvCounts: document.getElementById('ml-prov-counts'),
  mlRecentList: document.getElementById('ml-recent-list'),
  btnMlLogNow: document.getElementById('btn-ml-log-now'),
  btnExportJson: document.getElementById('btn-export-json'),
  btnExportCsv: document.getElementById('btn-export-csv'),
  btnResetMl: document.getElementById('btn-reset-ml'),

  toast: document.getElementById('toast'),
};

function showToast(message, duration = 2600) {
  el.toast.textContent = message;
  el.toast.classList.remove('hidden');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    el.toast.classList.add('hidden');
  }, duration);
}

function setStatus(kind, text) {
  el.locationStatus.className = `status-text ${kind}`;
  el.locationStatusText.textContent = text;
}

async function copyText(text, successMsg = 'Copied to clipboard') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg);
    return true;
  } catch {
    // Fallback for non-secure contexts
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(successMsg);
      return true;
    } catch {
      return false;
    } finally {
      document.body.removeChild(ta);
    }
  }
}

/* ==================== Map Setup ==================== */

function initMap() {
  const city = CITY_PRESETS[state.cityId];
  map = L.map('map', {
    zoomControl: false,
    center: city.center,
    zoom: city.zoom,
  });

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  const osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(map);
  useGoogleMap(map, osmLayer);

  map.on('click', async (e) => {
    const target = state.mapPickTarget;
    if (!target) return;
    const { lat, lng } = e.latlng;
    showToast(`Fetching address for ${target}…`, 1400);
    const place = await reverseGeocode(lat, lng);
    if (target === 'pickup') {
      setPickup(place);
      if (!state.drop) {
        setMapPickMode('drop');
      } else {
        setMapPickMode(null);
      }
    } else {
      setDrop(place);
      setMapPickMode(null);
    }
  });
}

function getMapPadding() {
  const isDesktop = window.innerWidth >= 860;
  if (isDesktop) {
    return {
      paddingTopLeft: [460, 80],
      paddingBottomRight: [60, 70],
    };
  }
  const panelHeight = el.panel ? Math.round(el.panel.getBoundingClientRect().height) : Math.round(window.innerHeight * 0.62);
  return {
    paddingTopLeft: [50, 118],
    paddingBottomRight: [50, Math.min(window.innerHeight - 180, panelHeight + 44)],
  };
}

function createPinIcon(kind) {
  return L.divIcon({
    className: 'custom-pin-wrap',
    html: `<div class="pin-${kind}"></div>`,
    iconSize: [22, 22],
    iconAnchor: kind === 'drop' ? [11, 28] : [11, 11],
  });
}

function updateMarker(kind, place) {
  if (!place) {
    if (kind === 'pickup' && pickupMarker) {
      map.removeLayer(pickupMarker);
      pickupMarker = null;
    }
    if (kind === 'drop' && dropMarker) {
      map.removeLayer(dropMarker);
      dropMarker = null;
    }
    return;
  }

  const existing = kind === 'pickup' ? pickupMarker : dropMarker;
  if (existing) {
    existing.setLatLng([place.lat, place.lng]);
    return;
  }

  const marker = L.marker([place.lat, place.lng], {
    icon: createPinIcon(kind),
    draggable: true,
    title: kind === 'pickup' ? 'Drag to adjust pickup' : 'Drag to adjust drop',
  }).addTo(map);

  marker.on('dragend', async () => {
    const pos = marker.getLatLng();
    const updated = await reverseGeocode(pos.lat, pos.lng);
    if (kind === 'pickup') {
      setPickup(updated, { pan: false });
    } else {
      setDrop(updated, { pan: false });
    }
    if (el.panel.dataset.step === 'catalogue' && state.pickup && state.drop) {
      loadRouteAndCatalogue();
    }
  });

  if (kind === 'pickup') pickupMarker = marker;
  else dropMarker = marker;
}

function clearRouteLine() {
  if (routeLine) {
    map.removeLayer(routeLine);
    routeLine = null;
  }
  if (routeOutline) {
    map.removeLayer(routeOutline);
    routeOutline = null;
  }
  el.routeMapPill.classList.add('hidden');
}

function drawRoute(route) {
  clearRouteLine();
  if (!route || !route.coords?.length) return;

  routeOutline = L.polyline(route.coords, {
    color: '#c4266e',
    weight: 9,
    opacity: 0.42,
    lineCap: 'round',
    lineJoin: 'round',
  }).addTo(map);

  routeLine = L.polyline(route.coords, {
    color: '#ff94c8',
    weight: 4.5,
    opacity: 0.98,
    lineCap: 'round',
    lineJoin: 'round',
    dashArray: route.isRoadRoute ? null : '8 8',
  }).addTo(map);

  const bounds = routeLine.getBounds();
  map.fitBounds(bounds, getMapPadding());

  el.routeMapDistance.textContent = `${route.distanceKm.toFixed(1)} km`;
  el.routeMapDuration.textContent = `${route.durationMin} min`;
  el.routeMapPill.classList.remove('hidden');
}

function setMapPickMode(target) {
  state.mapPickTarget = target;
  if (!target) {
    el.btnMapMode.classList.remove('active');
    el.mapModeLabel.textContent = 'Set pin';
    el.mapPickHint.classList.add('hidden');
    map.getContainer().style.cursor = '';
    return;
  }
  el.btnMapMode.classList.add('active');
  el.mapModeLabel.textContent = target === 'pickup' ? 'Tap pickup' : 'Tap drop';
  el.mapPickHint.textContent =
    target === 'pickup'
      ? 'Tap anywhere on the map to place your pickup pin.'
      : 'Tap anywhere on the map to place your drop pin.';
  el.mapPickHint.classList.remove('hidden');
  map.getContainer().style.cursor = 'crosshair';
}

/* ==================== Location State ==================== */

function updateSeePricesButton() {
  el.btnSeePrices.disabled = !(state.pickup && state.drop);
  el.btnClearPickup.classList.toggle('hidden', !el.inputPickup.value);
  el.btnClearDrop.classList.toggle('hidden', !el.inputDrop.value);
}

function setPickup(place, { pan = true } = {}) {
  state.pickup = place;
  el.inputPickup.value = place ? place.short || place.name : '';
  updateMarker('pickup', place);
  updateSeePricesButton();
  if (place && pan && !state.drop) {
    map.flyTo([place.lat, place.lng], 14, { duration: 0.8 });
  }
  if (place && state.drop) {
    fitBothPoints();
  }
}

function setDrop(place, { pan = true } = {}) {
  state.drop = place;
  el.inputDrop.value = place ? place.short || place.name : '';
  updateMarker('drop', place);
  updateSeePricesButton();
  if (place && state.pickup) {
    fitBothPoints();
  } else if (place && pan) {
    map.flyTo([place.lat, place.lng], 14, { duration: 0.8 });
  }
}

function fitBothPoints() {
  if (!state.pickup || !state.drop) return;
  const bounds = L.latLngBounds(
    [state.pickup.lat, state.pickup.lng],
    [state.drop.lat, state.drop.lng]
  );
  map.fitBounds(bounds, getMapPadding());
}

async function detectAndSetCurrentLocation({ quietFail = false } = {}) {
  setStatus('loading', 'Detecting your location…');
  try {
    const coords = await getDeviceLocation(8500);
    // Auto-select closest city preset so tariffs match user's area
    autoMatchCity(coords.lat, coords.lng);
    const place = await reverseGeocode(coords.lat, coords.lng);
    setPickup(place);
    setStatus('ok', `Located • ${place.short || place.name}`);
  } catch (err) {
    const denied = err && err.code === 1;
    setStatus(
      'error',
      denied
        ? 'Location blocked — enter pickup or tap map'
        : 'GPS unavailable — enter pickup or tap map'
    );
    if (!quietFail) {
      showToast(
        denied
          ? 'Location permission denied. Enter pickup manually.'
          : 'Could not detect device location.'
      );
    }
  }
}

function autoMatchCity(lat, lng) {
  let best = state.cityId;
  let bestDist = Infinity;
  for (const [id, city] of Object.entries(CITY_PRESETS)) {
    const d = Math.hypot(lat - city.center[0], lng - city.center[1]);
    if (d < bestDist) {
      bestDist = d;
      best = id;
    }
  }
  if (bestDist < 1.2 && best !== state.cityId) {
    state.cityId = best;
    el.citySelect.value = best;
    renderQuickPlaces();
  }
}

/* ==================== Recents & Quick Places ==================== */

function loadRecents() {
  try {
    const raw = localStorage.getItem(RECENTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveRecentTrip(pickup, drop) {
  try {
    const existing = loadRecents().filter(
      (r) => !(r.pickup.short === pickup.short && r.drop.short === drop.short)
    );
    const next = [{ pickup, drop, ts: Date.now() }, ...existing].slice(0, 4);
    localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function renderQuickPlaces() {
  const recents = loadRecents();
  const city = CITY_PRESETS[state.cityId];
  el.quickList.innerHTML = '';

  if (recents.length > 0) {
    el.quickSectionTitle.textContent = 'Recent trips';
    el.btnClearRecents.classList.remove('hidden');
    for (const trip of recents) {
      const li = document.createElement('li');
      li.innerHTML = `
        <button type="button" class="quick-item">
          <span class="quick-icon">${UI_ICONS.clock}</span>
          <span class="quick-text">
            <span class="quick-title">${escapeHtml(trip.drop.short || trip.drop.name)}</span>
            <span class="quick-sub">From ${escapeHtml(trip.pickup.short || trip.pickup.name)}</span>
          </span>
        </button>`;
      li.querySelector('button').addEventListener('click', () => {
        setPickup(trip.pickup, { pan: false });
        setDrop(trip.drop, { pan: false });
        openCatalogue();
      });
      el.quickList.appendChild(li);
    }
    return;
  }

  el.quickSectionTitle.textContent = `Popular in ${city.name}`;
  el.btnClearRecents.classList.add('hidden');
  for (const place of city.popularPlaces.slice(0, 4)) {
    const li = document.createElement('li');
    li.innerHTML = `
      <button type="button" class="quick-item">
        <span class="quick-icon">${UI_ICONS.pin}</span>
        <span class="quick-text">
          <span class="quick-title">${escapeHtml(place.short || place.name)}</span>
          <span class="quick-sub">${escapeHtml(place.address)}</span>
        </span>
      </button>`;
    li.querySelector('button').addEventListener('click', () => {
      if (!state.pickup) {
        setPickup(place);
        el.inputDrop.focus();
      } else {
        setDrop(place);
        openCatalogue();
      }
    });
    el.quickList.appendChild(li);
  }
}

/* ==================== Autocomplete ==================== */

function closeSuggestions() {
  el.suggestionsContainer.classList.add('hidden');
  el.inputPickup.setAttribute('aria-expanded', 'false');
  el.inputDrop.setAttribute('aria-expanded', 'false');
  state.suggestions = [];
  state.activeSuggestionIndex = -1;
}

function renderSuggestions(items, field) {
  state.suggestions = items;
  state.activeSuggestionIndex = -1;
  el.suggestionsList.innerHTML = '';

  if (items.length === 0) {
    el.suggestionsList.innerHTML =
      '<li class="sug-empty">No matching places found. Try a landmark or tap "Set pin" on the map.</li>';
  } else {
    items.forEach((item, idx) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'suggestion-item';
      btn.setAttribute('role', 'option');
      btn.dataset.index = String(idx);
      btn.innerHTML = `
        <span class="sug-icon">${item.isGps ? UI_ICONS.gps : UI_ICONS.pin}</span>
        <span class="sug-text">
          <span class="sug-title">${escapeHtml(item.short || item.name)}</span>
          <span class="sug-sub">${escapeHtml(item.address || '')}</span>
        </span>`;
      btn.addEventListener('mousedown', (e) => {
        // Use mousedown so it fires before input blur
        e.preventDefault();
        selectSuggestion(item, field);
      });
      li.appendChild(btn);
      el.suggestionsList.appendChild(li);
    });
  }

  el.suggestionsContainer.classList.remove('hidden');
  const activeInput = field === 'pickup' ? el.inputPickup : el.inputDrop;
  activeInput.setAttribute('aria-expanded', 'true');
}

async function selectSuggestion(item, field) {
  closeSuggestions();
  if (item.isGps) {
    await detectAndSetCurrentLocation();
    return;
  }
  if (item.resolve) {
    try {
      item = await item.resolve();
    } catch {
      showToast('Could not load that place. Try again.');
      return;
    }
  }
  if (field === 'pickup') {
    setPickup(item);
    if (!state.drop) {
      el.inputDrop.focus();
    }
  } else {
    setDrop(item);
    if (state.pickup && state.drop) {
      openCatalogue();
    }
  }
}

function handleSearchInput(field) {
  const input = field === 'pickup' ? el.inputPickup : el.inputDrop;
  const query = input.value;
  state.activeField = field;
  // Just tapping a chosen place must not wipe it; only editing the text does
  const chosen = state[field];
  const unchanged = !!chosen && input.value === (chosen.short || chosen.name);

  if (unchanged) {
    input.select();
  } else if (field === 'pickup') {
    state.pickup = null;
    updateMarker('pickup', null);
  } else {
    state.drop = null;
    updateMarker('drop', null);
  }
  if (!unchanged) clearRouteLine();
  updateSeePricesButton();

  clearTimeout(state.searchTimer);
  if (state.searchAbort) state.searchAbort.abort();

  if (unchanged || !query.trim()) {
    const city = CITY_PRESETS[state.cityId];
    const quick = [];
    if (field === 'pickup') {
      quick.push({
        isGps: true,
        short: 'Use current location',
        name: 'Use current location',
        address: 'Fetch pickup automatically via device GPS',
      });
    }
    quick.push(...city.popularPlaces.slice(0, 4));
    renderSuggestions(quick, field);
    return;
  }

  state.searchTimer = setTimeout(async () => {
    const controller = new AbortController();
    state.searchAbort = controller;
    const city = CITY_PRESETS[state.cityId];
    try {
      const results = await searchPlaces(
        query,
        city.center,
        city.popularPlaces,
        controller.signal
      );
      if (state.activeField === field) {
        renderSuggestions(results, field);
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.warn('Search error:', err);
      }
    }
  }, 260);
}

function handleInputKeydown(e, field) {
  if (el.suggestionsContainer.classList.contains('hidden')) return;
  const buttons = [...el.suggestionsList.querySelectorAll('.suggestion-item')];
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    state.activeSuggestionIndex = Math.min(buttons.length - 1, state.activeSuggestionIndex + 1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    state.activeSuggestionIndex = Math.max(0, state.activeSuggestionIndex - 1);
  } else if (e.key === 'Enter' && state.activeSuggestionIndex >= 0) {
    e.preventDefault();
    const chosen = state.suggestions[state.activeSuggestionIndex];
    if (chosen) selectSuggestion(chosen, field);
    return;
  } else if (e.key === 'Escape') {
    closeSuggestions();
    return;
  } else {
    return;
  }

  buttons.forEach((btn, i) => {
    btn.classList.toggle('active', i === state.activeSuggestionIndex);
    if (i === state.activeSuggestionIndex) btn.scrollIntoView({ block: 'nearest' });
  });
}

/* ==================== Step 2: Route & Catalogue ==================== */

function setStep(step) {
  el.panel.dataset.step = step;
  el.panel.classList.remove('expanded', 'collapsed');
  state.sheetState = 'default';
  if (step === 'search') {
    el.stepSearch.classList.remove('hidden');
    el.stepCatalogue.classList.add('hidden');
    renderQuickPlaces();
  } else {
    closeSuggestions();
    setMapPickMode(null);
    el.stepSearch.classList.add('hidden');
    el.stepCatalogue.classList.remove('hidden');
  }
}

async function openCatalogue() {
  if (!state.pickup || !state.drop) {
    showToast('Please select both pickup and drop locations');
    return;
  }
  saveRecentTrip(state.pickup, state.drop);
  setStep('catalogue');
  el.summaryPickup.textContent = state.pickup.short || state.pickup.name;
  el.summaryDrop.textContent = state.drop.short || state.drop.name;
  el.summaryDistance.textContent = 'Calculating…';
  el.summaryDuration.textContent = '—';
  await loadRouteAndCatalogue();
}

function renderLoadingSkeletons() {
  el.rideList.innerHTML = Array.from({ length: 5 })
    .map(() => '<div class="skeleton-card"></div>')
    .join('');
}

async function loadRouteAndCatalogue() {
  if (state.routeAbort) state.routeAbort.abort();
  const controller = new AbortController();
  state.routeAbort = controller;

  renderLoadingSkeletons();
  el.btnBookSelected.disabled = true;
  el.bookBtnLabel.textContent = 'Finding rides…';

  try {
    const [route, weather] = await Promise.all([
      fetchRoute(state.pickup, state.drop, controller.signal),
      fetchLiveWeather(state.pickup.lat, state.pickup.lng, controller.signal),
    ]);
    state.route = route;
    state.weather = weather;
    drawRoute(route);

    recalculateEstimates();
  } catch (err) {
    if (err.name !== 'AbortError') {
      showToast('Could not calculate route. Please try again.');
    }
  }
}

function recalculateEstimates() {
  if (!state.route) return;
  state.context = buildTripContext({
    route: state.route,
    weather: state.weather,
    demandMode: state.demandMode,
  });

  const { estimates, surge, modelStats } = computeRideEstimates({
    route: state.route,
    cityId: state.cityId,
    demandMode: state.demandMode,
    pickup: state.pickup,
    context: state.context,
  });
  state.estimates = estimates;
  state.surge = surge;
  state.modelStats = modelStats;

  el.summaryDistance.textContent = `${state.route.distanceKm.toFixed(1)} km`;
  el.summaryDuration.textContent = `${state.route.durationMin} min${state.route.isRoadRoute ? '' : ' (est.)'}`;
  el.summarySurge.textContent = surge.label;
  el.summarySurge.classList.toggle('surge-high', surge.level === 'high');

  renderContextBar();
  renderRideList();
}

function renderContextBar() {
  if (el.contextChips && state.context) {
    el.contextChips.innerHTML = state.context.chips
      .map((c) => `<span class="ctx-chip ${escapeHtml(c.kind)}">${escapeHtml(c.label)}</span>`)
      .join('');
  }
  const stats = getModelStats();
  state.modelStats = stats;
  if (el.mlPillText && el.btnMlStatus) {
    if (stats.count === 0) {
      el.mlPillText.textContent = 'Base model';
      el.btnMlStatus.classList.remove('trained');
    } else {
      el.mlPillText.textContent = `${stats.stage} (${stats.count}) • ±₹${stats.maeINR}`;
      el.btnMlStatus.classList.toggle('trained', stats.count >= 5);
    }
  }
}

function getFilteredRides() {
  let list = [...state.estimates];
  if (state.providerFilter !== 'all') {
    list = list.filter((r) => r.provider === state.providerFilter);
  }
  if (state.categoryFilter !== 'all') {
    list = list.filter((r) => r.category === state.categoryFilter);
  }

  if (state.sortBy === 'cheapest') {
    list.sort((a, b) => a.fare - b.fare);
  } else if (state.sortBy === 'fastest') {
    list.sort((a, b) => a.pickupEta + a.tripDurationMin - (b.pickupEta + b.tripDurationMin));
  } else if (state.sortBy === 'eco') {
    list.sort((a, b) => {
      const aScore = a.isElectric ? 0 : a.category === 'bike' ? 1 : a.category === 'auto' ? 2 : 3;
      const bScore = b.isElectric ? 0 : b.category === 'bike' ? 1 : b.category === 'auto' ? 2 : 3;
      return aScore - bScore || a.fare - b.fare;
    });
  }
  return list;
}

function renderRideList() {
  const rides = getFilteredRides();
  el.rideList.innerHTML = '';

  if (rides.length === 0) {
    el.rideList.innerHTML = `
      <div class="empty-state">
        No rides match this filter. Try switching to <strong>All apps</strong> or <strong>All rides</strong>.
      </div>`;
    state.selectedRideId = null;
    updateBookButton();
    return;
  }

  // Keep existing selection if still visible; otherwise default to first ride
  if (!rides.some((r) => r.id === state.selectedRideId)) {
    state.selectedRideId = rides[0].id;
  }

  for (const ride of rides) {
    const isSelected = ride.id === state.selectedRideId;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ride-card${isSelected ? ' selected' : ''}`;
    btn.dataset.provider = ride.provider;
    btn.dataset.rideId = ride.id;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(isSelected));

    const badgesHtml = ride.badges
      .slice(0, 2)
      .map((b) => `<span class="ride-badge badge-${b.kind}">${escapeHtml(b.label)}</span>`)
      .join('');

    btn.innerHTML = `
      <div class="ride-icon-box">
        ${getVehicleIcon(ride.icon, ride.providerInfo.accent)}
        <span class="provider-corner-dot" style="background:${ride.providerInfo.dotColor}"></span>
      </div>
      <div class="ride-info">
        <div class="ride-title-row">
          <span class="ride-name">${escapeHtml(ride.name)}</span>
          <span class="ride-seats">${UI_ICONS.user}${ride.seats}</span>
        </div>
        <div class="ride-meta-row">
          <span class="provider-pill ${ride.provider}">${escapeHtml(ride.providerInfo.name)}</span>
          <span>${ride.pickupEta} min away</span>
          <span>•</span>
          <span>${ride.dropoffClock}</span>
        </div>
        ${badgesHtml ? `<div class="ride-tag-row">${badgesHtml}</div>` : ''}
      </div>
      <div class="ride-price-col">
        <div class="ride-price">${formatINR(ride.fare)}</div>
        <div class="ride-range">${formatINR(ride.fareLow)}–${formatINR(ride.fareHigh)}</div>
      </div>`;

    btn.addEventListener('click', () => {
      state.selectedRideId = ride.id;
      el.rideList.querySelectorAll('.ride-card').forEach((card) => {
        const active = card.dataset.rideId === ride.id;
        card.classList.toggle('selected', active);
        card.setAttribute('aria-checked', String(active));
      });
      updateBookButton();
    });

    el.rideList.appendChild(btn);
  }

  updateBookButton();
}

function updateBookButton() {
  const ride = state.estimates.find((r) => r.id === state.selectedRideId);
  el.btnBookSelected.className = 'primary-btn book-btn';
  if (!ride) {
    el.btnBookSelected.disabled = true;
    el.bookBtnLabel.textContent = 'Choose a ride';
    return;
  }
  el.btnBookSelected.disabled = false;
  el.btnBookSelected.classList.add(`provider-${ride.provider}`);
  el.bookBtnLabel.textContent = `Open ${ride.providerInfo.name} • ${formatINR(ride.fare)} →`;
}

/* ==================== Step 3: App Handoff Modal ==================== */

function formatRouteCopyText() {
  const p = state.pickup;
  const d = state.drop;
  return `Pickup: ${p.address || p.name} (${p.lat.toFixed(5)}, ${p.lng.toFixed(5)})\nDrop: ${d.address || d.name} (${d.lat.toFixed(5)}, ${d.lng.toFixed(5)})`;
}

function openHandoffModal() {
  const ride = state.estimates.find((r) => r.id === state.selectedRideId);
  if (!ride || !state.pickup || !state.drop) return;

  const provider = ride.providerInfo;
  const deepLink = provider.buildDeepLink(state.pickup, state.drop, ride);

  el.handoffBadge.className = `handoff-badge ${provider.id}`;
  el.handoffBadge.innerHTML = `<span class="dot" style="background:${provider.dotColor}"></span>${escapeHtml(provider.name)}`;
  el.handoffTitle.textContent = `Continue in ${provider.name}`;
  el.handoffSubtitle.textContent = `Selected ${ride.name} for your ${state.route.distanceKm.toFixed(1)} km trip (${state.route.durationMin} min). Confirm final fare inside ${provider.name}.`;

  el.handoffVehicleIcon.innerHTML = getVehicleIcon(ride.icon, provider.accent);
  el.handoffRideName.textContent = ride.name;
  el.handoffRideMeta.textContent = `${ride.pickupEta} min away • Dropoff ~${ride.dropoffClock} • ${ride.seats} seat${ride.seats > 1 ? 's' : ''}`;
  el.handoffRidePrice.textContent = formatINR(ride.fare);

  el.handoffPickup.textContent = state.pickup.address || state.pickup.name;
  el.handoffPickup.title = state.pickup.address || state.pickup.name;
  el.handoffDrop.textContent = state.drop.address || state.drop.name;
  el.handoffDrop.title = state.drop.address || state.drop.name;
  el.handoffNote.textContent = provider.handoffNote;

  el.btnOpenApp.href = deepLink.primaryUrl;
  el.btnOpenApp.textContent = `Launch ${provider.name} App →`;
  el.btnOpenApp.className = `primary-btn provider-${provider.id}`;

  el.linkPlayStore.href = provider.playStore;
  el.linkAppStore.href = provider.appStore;

  if (deepLink.webUrl && deepLink.webUrl !== deepLink.primaryUrl) {
    el.webLinkSep.classList.remove('hidden');
    el.linkWebFallback.classList.remove('hidden');
    el.linkWebFallback.href = deepLink.webUrl;
  } else {
    el.webLinkSep.classList.add('hidden');
    el.linkWebFallback.classList.add('hidden');
    el.linkWebFallback.removeAttribute('href');
  }

  el.handoffModal.classList.remove('hidden');

  if (deepLink.autoCopy) {
    copyText(formatRouteCopyText(), `Route copied for quick paste in ${provider.name}`);
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/* ==================== Events Wiring ==================== */

function wireEvents() {
  // City preset switcher
  el.citySelect.addEventListener('change', () => {
    state.cityId = el.citySelect.value;
    const city = CITY_PRESETS[state.cityId];
    if (!state.pickup && !state.drop) {
      map.flyTo(city.center, city.zoom, { duration: 0.7 });
    }
    renderQuickPlaces();
    if (el.panel.dataset.step === 'catalogue' && state.route) {
      recalculateEstimates();
    }
  });

  el.demandSelect.addEventListener('change', () => {
    state.demandMode = el.demandSelect.value;
    if (el.panel.dataset.step === 'catalogue' && state.route) {
      recalculateEstimates();
    }
  });

  // Inputs & autocomplete
  el.inputPickup.addEventListener('focus', () => handleSearchInput('pickup'));
  el.inputPickup.addEventListener('input', () => handleSearchInput('pickup'));
  el.inputPickup.addEventListener('keydown', (e) => handleInputKeydown(e, 'pickup'));

  el.inputDrop.addEventListener('focus', () => handleSearchInput('drop'));
  el.inputDrop.addEventListener('input', () => handleSearchInput('drop'));
  el.inputDrop.addEventListener('keydown', (e) => handleInputKeydown(e, 'drop'));

  // Close suggestions when clicking outside inputs
  document.addEventListener('click', (e) => {
    if (
      !el.suggestionsContainer.contains(e.target) &&
      e.target !== el.inputPickup &&
      e.target !== el.inputDrop
    ) {
      closeSuggestions();
    }
  });

  el.btnClearPickup.addEventListener('click', () => {
    setPickup(null);
    clearRouteLine();
    el.inputPickup.focus();
  });

  el.btnClearDrop.addEventListener('click', () => {
    setDrop(null);
    clearRouteLine();
    el.inputDrop.focus();
  });

  el.btnUseGps.addEventListener('click', () => detectAndSetCurrentLocation());
  el.btnLocateFab.addEventListener('click', async () => {
    await detectAndSetCurrentLocation();
    if (el.panel.dataset.step === 'catalogue' && state.pickup && state.drop) {
      loadRouteAndCatalogue();
    }
  });

  el.btnMapMode.addEventListener('click', () => {
    if (state.mapPickTarget) {
      setMapPickMode(null);
    } else if (!state.pickup) {
      setMapPickMode('pickup');
    } else {
      setMapPickMode('drop');
    }
  });

  el.btnSwap.addEventListener('click', () => {
    const prevPickup = state.pickup;
    const prevDrop = state.drop;
    setPickup(prevDrop, { pan: false });
    setDrop(prevPickup, { pan: false });
    if (state.pickup && state.drop) fitBothPoints();
  });

  el.btnSeePrices.addEventListener('click', () => openCatalogue());

  el.btnClearRecents.addEventListener('click', () => {
    localStorage.removeItem(RECENTS_KEY);
    renderQuickPlaces();
    showToast('Recent trips cleared');
  });

  // Catalogue controls
  el.btnBackSearch.addEventListener('click', () => setStep('search'));
  el.catRouteEdit.addEventListener('click', () => setStep('search'));

  el.providerFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-chip');
    if (!btn) return;
    state.providerFilter = btn.dataset.provider;
    el.providerFilters.querySelectorAll('.filter-chip').forEach((b) =>
      b.classList.toggle('active', b === btn)
    );
    renderRideList();
  });

  el.categoryFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.mini-chip');
    if (!btn) return;
    state.categoryFilter = btn.dataset.category;
    el.categoryFilters.querySelectorAll('.mini-chip').forEach((b) =>
      b.classList.toggle('active', b === btn)
    );
    renderRideList();
  });

  el.sortSelect.addEventListener('change', () => {
    state.sortBy = el.sortSelect.value;
    renderRideList();
  });

  el.btnBookSelected.addEventListener('click', openHandoffModal);

  // Mobile sheet handle cycle
  el.sheetHandle.addEventListener('click', () => {
    if (el.panel.dataset.step !== 'catalogue') return;
    if (state.sheetState === 'default') {
      state.sheetState = 'expanded';
      el.panel.classList.add('expanded');
      el.panel.classList.remove('collapsed');
    } else if (state.sheetState === 'expanded') {
      state.sheetState = 'collapsed';
      el.panel.classList.add('collapsed');
      el.panel.classList.remove('expanded');
    } else {
      state.sheetState = 'default';
      el.panel.classList.remove('expanded', 'collapsed');
    }
  });

  // Handoff modal
  el.btnCloseHandoff.addEventListener('click', () => {
    el.handoffModal.classList.add('hidden');
    if (state.pendingFeedback) {
      scheduleFeedbackPopup(250);
    }
  });
  el.handoffModal.addEventListener('click', (e) => {
    if (e.target === el.handoffModal) {
      el.handoffModal.classList.add('hidden');
      if (state.pendingFeedback) {
        scheduleFeedbackPopup(250);
      }
    }
  });

  // Trigger feedback loop when user clicks Launch App (they are choosing a ride!)
  el.btnOpenApp.addEventListener('click', () => {
    capturePendingFeedback();
    el.handoffModal.classList.add('hidden');
    scheduleFeedbackPopup(1200);
  });

  // Also trigger popup when user returns to RideHub after checking Uber/Rapido/Green SM
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const pending = state.pendingFeedback || loadPendingFeedback();
      if (pending && el.feedbackPopup.classList.contains('hidden')) {
        state.pendingFeedback = pending;
        openFeedbackPopup(pending);
      }
    }
  });

  el.btnCopyPickup.addEventListener('click', () => {
    if (state.pickup) copyText(state.pickup.address || state.pickup.name, 'Pickup copied');
  });
  el.btnCopyDrop.addEventListener('click', () => {
    if (state.drop) copyText(state.drop.address || state.drop.name, 'Drop copied');
  });
  el.btnCopyRoute.addEventListener('click', () => {
    if (state.pickup && state.drop) copyText(formatRouteCopyText(), 'Full route copied');
  });

  // Feedback popup events
  el.btnCloseFeedback.addEventListener('click', () => {
    dismissFeedbackPopup();
  });

  el.fbProviderRow.addEventListener('click', (e) => {
    const btn = e.target.closest('.fb-prov-btn');
    if (!btn) return;
    setFeedbackProvider(btn.dataset.provider);
  });

  el.fbRideSelect.addEventListener('change', () => {
    state.fbRideId = el.fbRideSelect.value;
    syncFeedbackPredictedFare();
  });

  el.feedbackPopup.querySelectorAll('.fb-delta-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = Number(btn.dataset.delta) || 0;
      const pred = getCurrentFeedbackRide()?.fare || 0;
      el.fbActualFare.value = String(Math.max(15, Math.round(pred + delta)));
      el.fbActualFare.focus();
    });
  });

  el.btnSubmitFeedback.addEventListener('click', handleSubmitFeedback);
  el.fbActualFare.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSubmitFeedback();
  });

  // Model insights modal events
  el.btnMlStatus.addEventListener('click', openMlModal);
  el.btnCloseMl.addEventListener('click', () => el.mlModal.classList.add('hidden'));
  el.mlModal.addEventListener('click', (e) => {
    if (e.target === el.mlModal) el.mlModal.classList.add('hidden');
  });

  el.btnMlLogNow.addEventListener('click', () => {
    el.mlModal.classList.add('hidden');
    capturePendingFeedback();
    openFeedbackPopup(state.pendingFeedback);
  });

  el.btnExportJson.addEventListener('click', () => {
    downloadFile('ridehub-training-data.json', exportSamplesAsJSON(), 'application/json');
    showToast('Exported training dataset (JSON)');
  });

  el.btnExportCsv.addEventListener('click', () => {
    downloadFile('ridehub-training-data.csv', exportSamplesAsCSV(), 'text/csv');
    showToast('Exported training dataset (CSV)');
  });

  el.btnResetMl.addEventListener('click', () => {
    resetModelData();
    if (state.route) recalculateEstimates();
    renderMlModal();
    showToast('Learned model reset to baseline');
  });

  // Info modal
  const openInfo = () => el.infoModal.classList.remove('hidden');
  el.btnInfo.addEventListener('click', openInfo);
  el.btnDisclaimerInfo.addEventListener('click', openInfo);
  el.btnCloseInfo.addEventListener('click', () => el.infoModal.classList.add('hidden'));
  el.infoModal.addEventListener('click', (e) => {
    if (e.target === el.infoModal) el.infoModal.classList.add('hidden');
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      el.handoffModal.classList.add('hidden');
      el.infoModal.classList.add('hidden');
      el.mlModal.classList.add('hidden');
      dismissFeedbackPopup();
      closeSuggestions();
    }
  });
}

/* ==================== Feedback Loop & Model Insights ==================== */

function savePendingFeedback(obj) {
  try {
    if (obj) localStorage.setItem(PENDING_FB_KEY, JSON.stringify(obj));
    else localStorage.removeItem(PENDING_FB_KEY);
  } catch {
    // ignore
  }
}

function loadPendingFeedback() {
  try {
    const raw = localStorage.getItem(PENDING_FB_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // Expire after 45 minutes
    if (!parsed || Date.now() - parsed.ts > 45 * 60 * 1000) {
      localStorage.removeItem(PENDING_FB_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function capturePendingFeedback() {
  const ride = state.estimates.find((r) => r.id === state.selectedRideId) || state.estimates[0];
  if (!ride || !state.route) return;
  const payload = {
    ts: Date.now(),
    provider: ride.provider,
    rideId: ride.id,
    cityId: state.cityId,
    pickupShort: state.pickup?.short || state.pickup?.name || '',
    dropShort: state.drop?.short || state.drop?.name || '',
    distanceKm: state.route.distanceKm,
    durationMin: state.route.durationMin,
    context: state.context,
    estimatesSnapshot: state.estimates.map((r) => ({
      id: r.id,
      name: r.name,
      provider: r.provider,
      baselineFare: r.baselineFare,
      fare: r.fare,
    })),
  };
  state.pendingFeedback = payload;
  savePendingFeedback(payload);
}

function scheduleFeedbackPopup(delayMs = 900) {
  clearTimeout(state.fbTimer);
  state.fbTimer = setTimeout(() => {
    if (state.pendingFeedback) {
      openFeedbackPopup(state.pendingFeedback);
    }
  }, delayMs);
}

function getFeedbackEstimates() {
  return state.pendingFeedback?.estimatesSnapshot || state.estimates || [];
}

function getCurrentFeedbackRide() {
  const list = getFeedbackEstimates();
  return list.find((r) => r.id === state.fbRideId) || list.find((r) => r.provider === state.fbProvider);
}

function setFeedbackProvider(providerId, preferredRideId = null) {
  state.fbProvider = providerId;
  el.fbProviderRow.querySelectorAll('.fb-prov-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.provider === providerId);
  });

  const rides = getFeedbackEstimates().filter((r) => r.provider === providerId);
  el.fbRideSelect.innerHTML = rides
    .map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.name)} (Est. ${formatINR(r.fare)})</option>`)
    .join('');

  if (preferredRideId && rides.some((r) => r.id === preferredRideId)) {
    state.fbRideId = preferredRideId;
  } else {
    state.fbRideId = rides[0]?.id || null;
  }
  el.fbRideSelect.value = state.fbRideId || '';
  syncFeedbackPredictedFare();
}

function syncFeedbackPredictedFare() {
  const ride = getCurrentFeedbackRide();
  const est = ride ? ride.fare : 0;
  el.fbPredictedLabel.textContent = formatINR(est);
  if (!el.fbActualFare.value && est > 0) {
    el.fbActualFare.placeholder = `${Math.round(est)}`;
  }
}

function openFeedbackPopup(pending) {
  if (!pending) return;
  state.pendingFeedback = pending;
  el.fbActualFare.value = '';
  setFeedbackProvider(pending.provider, pending.rideId);

  const chips = pending.context?.chips || state.context?.chips || [];
  el.fbContextTags.innerHTML = chips
    .map((c) => `<span class="ctx-chip ${escapeHtml(c.kind)}">${escapeHtml(c.label)}</span>`)
    .join('');

  el.feedbackPopup.classList.remove('hidden');
}

function dismissFeedbackPopup() {
  clearTimeout(state.fbTimer);
  el.feedbackPopup.classList.add('hidden');
  state.pendingFeedback = null;
  savePendingFeedback(null);
}

function handleSubmitFeedback() {
  const actual = Number(el.fbActualFare.value);
  if (!actual || actual < 15 || actual > 15000) {
    showToast('Enter a valid fare between ₹15 and ₹15,000');
    el.fbActualFare.focus();
    return;
  }
  const ride = getCurrentFeedbackRide();
  const pending = state.pendingFeedback;
  if (!ride || !pending) return;

  const { stats } = recordFeedbackSample({
    provider: ride.provider,
    rideId: ride.id,
    rideName: ride.name,
    cityId: pending.cityId || state.cityId,
    distanceKm: pending.distanceKm,
    durationMin: pending.durationMin,
    baselineFare: ride.baselineFare,
    predictedFare: ride.fare,
    actualFare: actual,
    context: pending.context || state.context,
    pickupShort: pending.pickupShort,
    dropShort: pending.dropShort,
  });

  dismissFeedbackPopup();
  if (state.route) {
    recalculateEstimates();
  }
  showToast(
    `Model updated • ${stats.count} ride${stats.count > 1 ? 's' : ''} learned (avg ±₹${stats.maeINR})`,
    3400
  );
}

function openMlModal() {
  renderMlModal();
  el.mlModal.classList.remove('hidden');
}

function renderMlModal() {
  const stats = getModelStats();
  el.mlStatCount.textContent = String(stats.count);
  el.mlStatMae.textContent = stats.maeINR != null ? `±₹${stats.maeINR}` : '—';
  el.mlStatStage.textContent = stats.count === 0 ? 'Base' : stats.stage;

  if (state.context) {
    const items = [
      { label: `Weather: ${state.context.weatherLabel}`, kind: state.context.isRain ? 'rain' : 'weather' },
      { label: `Traffic: ${state.context.trafficLevel} (${state.context.avgSpeedKmh} km/h)`, kind: state.context.trafficLevel === 'Heavy' ? 'traffic-high' : 'neutral' },
      { label: `Day: ${state.context.dayLabel} ${state.context.timeLabel}`, kind: state.context.isPeakHour ? 'peak' : 'neutral' },
      { label: state.context.isHoliday ? `Holiday: ${state.context.holidayName}` : 'Holiday: No', kind: state.context.isHoliday ? 'holiday' : 'neutral' },
    ];
    el.mlLiveFeatures.innerHTML = items
      .map((i) => `<span class="ctx-chip ${i.kind}">${escapeHtml(i.label)}</span>`)
      .join('');
  } else {
    el.mlLiveFeatures.innerHTML = '<span class="ctx-chip">Pick a route to capture live features</span>';
  }

  el.mlProvCounts.innerHTML = ['uber', 'rapido', 'greensm']
    .map((pid) => {
      const p = PROVIDERS[pid];
      return `
        <div class="ml-prov-tile">
          <span style="display:inline-flex;align-items:center;gap:6px;"><i class="dot" style="background:${p.dotColor}"></i>${escapeHtml(p.name)}</span>
          <strong>${stats.byProvider[pid] || 0}</strong>
        </div>`;
    })
    .join('');

  if (stats.recent.length === 0) {
    el.mlRecentList.innerHTML =
      '<li class="sug-empty">No user fares logged yet. Choose a ride or tap "+ Report a fare now" to start training!</li>';
  } else {
    el.mlRecentList.innerHTML = stats.recent
      .map((s) => {
        const diff = s.actualFare - s.predictedFare;
        const abs = Math.abs(diff);
        const cls = abs <= 20 ? 'ml-err-good' : abs <= 45 ? 'ml-err-warn' : 'ml-err-high';
        const sign = diff > 0 ? '+' : diff < 0 ? '−' : '';
        const ctxNote = [
          s.context?.isRain ? 'Rain' : null,
          s.context?.isHoliday ? 'Holiday' : null,
          s.context?.trafficLevel ? `${s.context.trafficLevel} traffic` : null,
        ].filter(Boolean).join(' • ');
        return `
          <li class="ml-recent-item">
            <div class="ml-recent-left">
              <div class="ml-recent-title">${escapeHtml(s.rideName)} • ${s.distanceKm} km</div>
              <div class="ml-recent-sub">${escapeHtml(ctxNote || 'Standard context')}</div>
            </div>
            <div class="ml-recent-right">
              <div>₹${s.actualFare} <span style="font-weight:500;color:var(--text-tertiary);font-size:11px;">(est. ₹${s.predictedFare})</span></div>
              <div class="${cls}" style="font-size:10.5px;">${diff === 0 ? 'Exact' : `${sign}₹${abs}`}</div>
            </div>
          </li>`;
      })
      .join('');
  }

  el.btnMlLogNow.disabled = !state.route || state.estimates.length === 0;
  el.btnExportJson.disabled = stats.count === 0;
  el.btnExportCsv.disabled = stats.count === 0;
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* ==================== Boot ==================== */

function init() {
  initMap();
  wireEvents();
  renderQuickPlaces();
  detectAndSetCurrentLocation({ quietFail: true });
  const pending = loadPendingFeedback();
  if (pending) {
    state.pendingFeedback = pending;
    setTimeout(() => openFeedbackPopup(pending), 900);
  }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
