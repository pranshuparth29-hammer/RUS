/**
 * Provider configs, verified deep-link builders, city tariff presets,
 * ride catalogue definitions, and fallback popular landmarks.
 */

export const CITY_PRESETS = {
  delhi: {
    id: 'delhi',
    name: 'Delhi NCR',
    center: [28.6139, 77.2090],
    zoom: 12,
    priceMultiplier: 1.0,
    popularPlaces: [
      {
        name: 'Indira Gandhi International Airport (T3)',
        short: 'IGI Airport T3',
        address: 'Indira Gandhi International Airport, Terminal 3, New Delhi',
        lat: 28.5562,
        lng: 77.1000,
      },
      {
        name: 'Connaught Place',
        short: 'Connaught Place',
        address: 'Rajiv Chowk, Connaught Place, New Delhi',
        lat: 28.6315,
        lng: 77.2167,
      },
      {
        name: 'CyberHub, Gurugram',
        short: 'DLF CyberHub',
        address: 'DLF Cyber City, Phase 2, Gurugram, Haryana',
        lat: 28.4950,
        lng: 77.0895,
      },
      {
        name: 'Select Citywalk, Saket',
        short: 'Saket Mall',
        address: 'Saket District Centre, New Delhi',
        lat: 28.5284,
        lng: 77.2190,
      },
      {
        name: 'New Delhi Railway Station',
        short: 'New Delhi Stn',
        address: 'Ajmeri Gate, New Delhi Railway Station',
        lat: 28.6429,
        lng: 77.2191,
      },
      {
        name: 'Noida Sector 18 Metro',
        short: 'Noida Sec 18',
        address: 'Sector 18, Noida, Uttar Pradesh',
        lat: 28.5708,
        lng: 77.3261,
      },
    ],
  },
  bengaluru: {
    id: 'bengaluru',
    name: 'Bengaluru',
    center: [12.9716, 77.5946],
    zoom: 12,
    priceMultiplier: 1.12,
    popularPlaces: [
      {
        name: 'Kempegowda International Airport',
        short: 'BLR Airport',
        address: 'Devanahalli, Bengaluru, Karnataka',
        lat: 13.1986,
        lng: 77.7066,
      },
      {
        name: 'MG Road Metro Station',
        short: 'MG Road',
        address: 'Mahatma Gandhi Rd, Bengaluru',
        lat: 12.9756,
        lng: 77.6066,
      },
      {
        name: 'Indiranagar 100 Feet Road',
        short: 'Indiranagar',
        address: '100 Feet Rd, Indiranagar, Bengaluru',
        lat: 12.9719,
        lng: 77.6412,
      },
      {
        name: 'Koramangala Sony Signal',
        short: 'Koramangala',
        address: '80 Feet Rd, Koramangala, Bengaluru',
        lat: 12.9369,
        lng: 77.6245,
      },
      {
        name: 'Manyata Tech Park',
        short: 'Manyata Tech',
        address: 'Nagavara, Hebbal, Bengaluru',
        lat: 13.0451,
        lng: 77.6203,
      },
    ],
  },
  mumbai: {
    id: 'mumbai',
    name: 'Mumbai',
    center: [19.0760, 72.8777],
    zoom: 12,
    priceMultiplier: 1.16,
    popularPlaces: [
      {
        name: 'CSMIA Airport Terminal 2',
        short: 'Mumbai Airport T2',
        address: 'Sahar, Andheri East, Mumbai',
        lat: 19.0896,
        lng: 72.8656,
      },
      {
        name: 'Bandra Kurla Complex (BKC)',
        short: 'BKC',
        address: 'Bandra East, Mumbai, Maharashtra',
        lat: 19.0653,
        lng: 72.8687,
      },
      {
        name: 'Gateway of India',
        short: 'Gateway of India',
        address: 'Apollo Bandar, Colaba, Mumbai',
        lat: 18.9220,
        lng: 72.8347,
      },
      {
        name: 'Andheri Railway Station',
        short: 'Andheri Stn',
        address: 'Andheri West, Mumbai',
        lat: 19.1197,
        lng: 72.8464,
      },
      {
        name: 'Lower Parel (Phoenix Palladium)',
        short: 'Lower Parel',
        address: 'Senapati Bapat Marg, Lower Parel, Mumbai',
        lat: 18.9945,
        lng: 72.8244,
      },
    ],
  },
};

export function detectPlatform() {
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  if (/iPad|iPhone|iPod/.test(ua)) return 'ios';
  return 'desktop';
}

export const PROVIDERS = {
  uber: {
    id: 'uber',
    name: 'Uber',
    dotColor: '#f5f5f7',
    accent: '#111111',
    playStore: 'https://play.google.com/store/apps/details?id=com.ubercab',
    appStore: 'https://apps.apple.com/app/uber-request-a-ride/id368677368',
    prefillLevel: 'full',
    handoffNote:
      'Uber supports official Universal Links, so your pickup and drop coordinates will open pre-filled in the Uber app (or mobile web if not installed).',
    buildDeepLink(pickup, drop) {
      const params = new URLSearchParams({
        action: 'setPickup',
        'pickup[latitude]': pickup.lat.toFixed(6),
        'pickup[longitude]': pickup.lng.toFixed(6),
        'pickup[nickname]': pickup.short || pickup.name,
        'pickup[formatted_address]': pickup.address || pickup.name,
        'dropoff[latitude]': drop.lat.toFixed(6),
        'dropoff[longitude]': drop.lng.toFixed(6),
        'dropoff[nickname]': drop.short || drop.name,
        'dropoff[formatted_address]': drop.address || drop.name,
      });
      const universalUrl = `https://m.uber.com/ul/?${params.toString()}`;
      return {
        primaryUrl: universalUrl,
        webUrl: universalUrl,
        autoCopy: false,
      };
    },
  },

  rapido: {
    id: 'rapido',
    name: 'Rapido',
    dotColor: '#f5b700',
    accent: '#d99700',
    playStore: 'https://play.google.com/store/apps/details?id=com.rapido.passenger',
    appStore: 'https://apps.apple.com/in/app/rapido-bike-taxi-auto-cabs/id1489793188',
    prefillLevel: 'partial',
    handoffNote:
      'Rapido launches via Android intent / rapido:// link. Because custom schemes vary by app version, we also copy your pickup & drop for quick pasting if needed.',
    buildDeepLink(pickup, drop, ride) {
      const platform = detectPlatform();
      const rideType = ride?.category === 'auto' ? 'auto' : ride?.category === 'bike' ? 'bike' : 'cab';
      const query = `type=${rideType}&pickup=${pickup.lat.toFixed(5)},${pickup.lng.toFixed(5)}&drop=${drop.lat.toFixed(5)},${drop.lng.toFixed(5)}`;
      const fallbackWeb = 'https://www.rapido.bike/';
      if (platform === 'android') {
        const intentUrl = `intent://ride?${query}#Intent;scheme=rapido;package=com.rapido.passenger;S.browser_fallback_url=${encodeURIComponent(this.playStore)};end`;
        return {
          primaryUrl: intentUrl,
          webUrl: fallbackWeb,
          autoCopy: true,
        };
      }
      if (platform === 'ios') {
        return {
          primaryUrl: `rapido://ride?${query}`,
          webUrl: fallbackWeb,
          autoCopy: true,
        };
      }
      return {
        primaryUrl: fallbackWeb,
        webUrl: fallbackWeb,
        autoCopy: true,
      };
    },
  },

  greensm: {
    id: 'greensm',
    name: 'Green SM',
    dotColor: '#00bfa5',
    accent: '#00bfa5',
    playStore: 'https://play.google.com/store/apps/details?id=com.gsm.customer',
    appStore: 'https://apps.apple.com/app/green-sm-electric-mobility/id6444330362',
    prefillLevel: 'copy',
    handoffNote:
      'Green SM does not publish a public URL parameter scheme for pre-filling pickup/drop from third-party web apps. We auto-copied your exact route so you can paste it in one tap inside Green SM.',
    buildDeepLink() {
      const platform = detectPlatform();
      const fallbackWeb = 'https://greensmindia.com/';
      if (platform === 'android') {
        const intentUrl = `intent://#Intent;package=com.gsm.customer;S.browser_fallback_url=${encodeURIComponent(this.playStore)};end`;
        return {
          primaryUrl: intentUrl,
          webUrl: fallbackWeb,
          autoCopy: true,
        };
      }
      if (platform === 'ios') {
        return {
          primaryUrl: this.appStore,
          webUrl: fallbackWeb,
          autoCopy: true,
        };
      }
      return {
        primaryUrl: fallbackWeb,
        webUrl: fallbackWeb,
        autoCopy: true,
      };
    },
  },
};

/**
 * Ride catalogue across all 3 apps.
 * Tariffs calibrated for Indian metro ride-hailing (INR):
 *  - base: base fare in INR
 *  - perKm: rate per km
 *  - perMin: rate per minute
 *  - minFare: floor fare
 *  - surgeCap: optional cap (Green SM implements capped/lower surge)
 */
export const RIDE_CATALOGUE = [
  // RAPIDO
  {
    id: 'rapido-bike',
    provider: 'rapido',
    name: 'Rapido Bike',
    subtitle: 'Quick solo ride through traffic',
    category: 'bike',
    icon: 'bike',
    seats: 1,
    base: 18,
    perKm: 6.2,
    perMin: 0.7,
    minFare: 25,
    etaRange: [2, 5],
    speedFactor: 0.78, // bikes beat peak traffic
    surgeFactor: 0.85,
  },
  {
    id: 'rapido-auto',
    provider: 'rapido',
    name: 'Rapido Auto',
    subtitle: 'Door-to-door three-wheeler',
    category: 'auto',
    icon: 'auto',
    seats: 3,
    base: 26,
    perKm: 11.2,
    perMin: 1.0,
    minFare: 35,
    etaRange: [2, 6],
    speedFactor: 0.96,
    surgeFactor: 0.9,
  },
  {
    id: 'rapido-cab-eco',
    provider: 'rapido',
    name: 'Rapido Cab Economy',
    subtitle: 'Zero-commission budget AC cab',
    category: 'cab',
    icon: 'hatchback',
    seats: 4,
    base: 42,
    perKm: 12.2,
    perMin: 1.2,
    minFare: 75,
    etaRange: [4, 9],
    speedFactor: 1.0,
    surgeFactor: 0.85,
  },
  {
    id: 'rapido-cab-prem',
    provider: 'rapido',
    name: 'Rapido Cab Premium',
    subtitle: 'Comfy sedan with AC',
    category: 'cab',
    icon: 'sedan',
    seats: 4,
    base: 58,
    perKm: 15.2,
    perMin: 1.5,
    minFare: 105,
    etaRange: [5, 10],
    speedFactor: 1.0,
    surgeFactor: 0.9,
  },

  // UBER
  {
    id: 'uber-moto',
    provider: 'uber',
    name: 'Uber Moto',
    subtitle: 'Affordable bike rides',
    category: 'bike',
    icon: 'bike',
    seats: 1,
    base: 20,
    perKm: 6.8,
    perMin: 0.75,
    minFare: 29,
    etaRange: [2, 6],
    speedFactor: 0.8,
    surgeFactor: 1.0,
  },
  {
    id: 'uber-auto',
    provider: 'uber',
    name: 'Uber Auto',
    subtitle: 'Everyday auto rides',
    category: 'auto',
    icon: 'auto',
    seats: 3,
    base: 28,
    perKm: 11.8,
    perMin: 1.1,
    minFare: 40,
    etaRange: [2, 5],
    speedFactor: 0.96,
    surgeFactor: 1.0,
  },
  {
    id: 'uber-go',
    provider: 'uber',
    name: 'Uber Go',
    subtitle: 'Affordable compact AC cars',
    category: 'cab',
    icon: 'hatchback',
    seats: 4,
    base: 46,
    perKm: 13.0,
    perMin: 1.35,
    minFare: 85,
    etaRange: [3, 7],
    speedFactor: 1.0,
    surgeFactor: 1.0,
  },
  {
    id: 'uber-premier',
    provider: 'uber',
    name: 'Uber Premier',
    subtitle: 'Comfortable sedans, top drivers',
    category: 'cab',
    icon: 'sedan',
    seats: 4,
    base: 64,
    perKm: 16.4,
    perMin: 1.7,
    minFare: 120,
    etaRange: [4, 8],
    speedFactor: 1.0,
    surgeFactor: 1.05,
  },
  {
    id: 'uber-xl',
    provider: 'uber',
    name: 'Uber XL',
    subtitle: 'Spacious SUVs for groups',
    category: 'suv',
    icon: 'suv',
    seats: 6,
    base: 95,
    perKm: 22.0,
    perMin: 2.2,
    minFare: 175,
    etaRange: [5, 11],
    speedFactor: 1.02,
    surgeFactor: 1.1,
  },

  // GREEN SM
  {
    id: 'greensm-limo',
    provider: 'greensm',
    name: 'Green SM Limo',
    subtitle: '100% electric VinFast MPV • Low surge',
    category: 'suv',
    icon: 'ev',
    seats: 6,
    base: 60,
    perKm: 15.8,
    perMin: 1.45,
    minFare: 115,
    etaRange: [4, 9],
    speedFactor: 1.0,
    surgeFactor: 0.45, // capped/structured surge model
    surgeCap: 1.15,
    isElectric: true,
    cities: ['delhi', 'bengaluru', 'mumbai'],
  },
  {
    id: 'greensm-city',
    provider: 'greensm',
    name: 'Green SM EV Cab',
    subtitle: 'Quiet zero-emission electric ride',
    category: 'cab',
    icon: 'ev',
    seats: 4,
    base: 48,
    perKm: 13.4,
    perMin: 1.25,
    minFare: 90,
    etaRange: [4, 8],
    speedFactor: 1.0,
    surgeFactor: 0.4,
    surgeCap: 1.12,
    isElectric: true,
    cities: ['delhi', 'bengaluru', 'mumbai'],
  },
];
