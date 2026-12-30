/**
 * Anticipative fare, ETA, surge, and badge calculation engine.
 * Combines city tariff baselines + live context signals (rain, traffic,
 * holiday, weekend, peak hour, night) + online learned user feedback adjustments.
 */

import { CITY_PRESETS, PROVIDERS, RIDE_CATALOGUE } from './data.js';
import { getModelStats, predictAdjustment } from './ml.js';

export function getSurgeMultiplier(mode = 'auto', context = null) {
  if (mode === 'normal') return { mult: 1.0, label: 'Standard fares', level: 'normal' };
  if (mode === 'busy') return { mult: 1.25, label: 'Busy hours • 1.25×', level: 'high' };
  if (mode === 'peak') return { mult: 1.6, label: 'Peak / Rain • 1.6×', level: 'high' };

  let mult = 1.0;
  const reasons = [];

  if (context) {
    if (context.isHeavyRain) {
      mult += 0.35;
      reasons.push('heavy rain');
    } else if (context.isRain) {
      mult += 0.2;
      reasons.push('rain');
    }

    if (context.isHoliday) {
      mult += 0.16;
      reasons.push(context.holidayName || 'holiday');
    } else if (context.isPeakHour) {
      mult += 0.22;
      reasons.push('peak');
    } else if (context.isNight) {
      mult += 0.18;
      reasons.push('night');
    }

    if (context.trafficLevel === 'Heavy') {
      mult += 0.1;
      reasons.push('heavy traffic');
    }
  } else {
    const hour = new Date().getHours();
    if ((hour >= 9 && hour <= 10) || (hour >= 18 && hour <= 20)) {
      mult = 1.25;
      reasons.push('peak hours');
    } else if (hour >= 23 || hour < 5) {
      mult = 1.18;
      reasons.push('night tariff');
    }
  }

  mult = Math.min(2.1, Number(mult.toFixed(2)));
  if (mult <= 1.03) {
    return { mult: 1.0, label: 'Standard fares', level: 'normal' };
  }
  const reasonText = reasons.length ? reasons.slice(0, 2).join(' + ') : 'high demand';
  return {
    mult,
    label: `${reasonText.charAt(0).toUpperCase() + reasonText.slice(1)} • ~${mult.toFixed(2)}×`,
    level: 'high',
  };
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function roundTo5(val) {
  return Math.max(20, Math.round(val / 5) * 5);
}

export function formatINR(amount) {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatDropoffTime(etaMin, tripMin) {
  const date = new Date(Date.now() + (etaMin + tripMin) * 60000);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function computeRideEstimates({ route, cityId, demandMode, pickup, context = null }) {
  const city = CITY_PRESETS[cityId] || CITY_PRESETS.delhi;
  const surge = getSurgeMultiplier(demandMode, context);
  const stats = getModelStats();
  const seedBase = `${pickup?.lat?.toFixed(3) || 0},${pickup?.lng?.toFixed(3) || 0}`;

  const estimates = RIDE_CATALOGUE.filter(
    (ride) => !ride.cities || ride.cities.includes(city.id)
  ).map((ride) => {
    const provider = PROVIDERS[ride.provider];
    const seed = hashSeed(`${seedBase}-${ride.id}`);
    const [etaMin, etaMax] = ride.etaRange;
    const pickupEta = etaMin + (seed % (etaMax - etaMin + 1));

    const tripDurationMin = Math.max(4, Math.round(route.durationMin * ride.speedFactor));

    // Apply provider-specific surge factor and optional cap (Green SM)
    const rawSurge = 1 + (surge.mult - 1) * ride.surgeFactor;
    const effectiveSurge = ride.surgeCap ? Math.min(rawSurge, ride.surgeCap) : rawSurge;

    const rawBaseline =
      (ride.base + route.distanceKm * ride.perKm + tripDurationMin * ride.perMin) *
      city.priceMultiplier *
      effectiveSurge;

    const baselineFare = roundTo5(Math.max(ride.minFare * city.priceMultiplier, rawBaseline));

    // Apply learned online residual adjustment from user feedback loop
    const ml = predictAdjustment({
      provider: ride.provider,
      rideId: ride.id,
      distanceKm: route.distanceKm,
      context,
    });
    const fare = roundTo5(Math.max(ride.minFare * city.priceMultiplier * 0.85, baselineFare * ml.multiplier));

    // Shrink confidence interval slightly as the model learns more rides
    const spreadDown = stats.count >= 10 ? 0.96 : stats.count >= 3 ? 0.95 : 0.93;
    const spreadUp = stats.count >= 10 ? 1.05 : stats.count >= 3 ? 1.06 : 1.09;
    const fareLow = roundTo5(fare * spreadDown);
    const fareHigh = roundTo5(fare * spreadUp);

    const dropoffClock = formatDropoffTime(pickupEta, tripDurationMin);

    return {
      ...ride,
      providerInfo: provider,
      baselineFare,
      fare,
      fareLow,
      fareHigh,
      mlMultiplier: ml.multiplier,
      mlConfidence: ml.confidence,
      effectiveSurge,
      pickupEta,
      tripDurationMin,
      dropoffClock,
      badges: [],
    };
  });

  // Smart comparison badges
  if (estimates.length > 0) {
    const cheapest = [...estimates].sort((a, b) => a.fare - b.fare)[0];
    const fastest = [...estimates].sort(
      (a, b) => a.pickupEta + a.tripDurationMin - (b.pickupEta + b.tripDurationMin)
    )[0];

    for (const item of estimates) {
      if (item.id === cheapest.id) {
        item.badges.push({ label: 'Best value', kind: 'cheapest' });
      }
      if (item.id === fastest.id && item.id !== cheapest.id) {
        item.badges.push({ label: 'Fastest', kind: 'fastest' });
      }
      if (item.isElectric) {
        item.badges.push({ label: '100% EV', kind: 'ev' });
      }
      if (item.effectiveSurge > 1.15) {
        item.badges.push({ label: `${item.effectiveSurge.toFixed(2)}× surge`, kind: 'surge' });
      } else if (item.surgeCap && surge.mult > 1.12) {
        item.badges.push({ label: 'Capped surge', kind: 'ev' });
      }
      if (stats.count >= 1 && Math.abs(item.mlMultiplier - 1) >= 0.03) {
        item.badges.push({ label: 'Learned', kind: 'learned' });
      }
    }
  }

  return { estimates, surge, modelStats: stats };
}
