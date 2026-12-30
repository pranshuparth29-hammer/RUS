/**
 * Online Anticipative Pricing Model (in-browser residual ridge learner).
 *
 * Predicts a multiplicative correction factor over each ride's baseline tariff
 * using real context features: rain, traffic score, peak hour, night, weekend,
 * holiday, and distance.
 *
 * Every submitted user fare sample is persisted in a clean ML-ready schema
 * (exportable as JSON/CSV for offline neural-net / LightGBM training later).
 */

const SAMPLES_KEY = 'ridehub_feedback_samples_v1';
const MODEL_KEY = 'ridehub_adaptive_weights_v1';

// Feature vector order (normalized roughly to [0..1])
export const FEATURE_NAMES = [
  'bias',
  'distNorm',
  'traffic',
  'isRain',
  'isHeavyRain',
  'isPeakHour',
  'isNight',
  'isWeekend',
  'isHoliday',
];

const FEATURE_COUNT = FEATURE_NAMES.length;
const LEARNING_RATE = 0.08;
const L2_REG = 0.04;
const MAX_DELTA_LOG = Math.log(1.65); // Clamp learned adjustment to ±~65%

export function encodeFeatures({ distanceKm, context }) {
  return [
    1.0, // bias (provider base offset)
    Math.min(1.0, Math.max(0, (distanceKm || 5) / 30)),
    Math.min(1.0, Math.max(0, context?.trafficScore ?? 0.3)),
    context?.isRain ? 1.0 : 0.0,
    context?.isHeavyRain ? 1.0 : 0.0,
    context?.isPeakHour ? 1.0 : 0.0,
    context?.isNight ? 1.0 : 0.0,
    context?.isWeekend ? 1.0 : 0.0,
    context?.isHoliday ? 1.0 : 0.0,
  ];
}

function emptyWeights() {
  return Array(FEATURE_COUNT).fill(0);
}

function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

export function loadSamples() {
  try {
    const raw = localStorage.getItem(SAMPLES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSamples(samples) {
  try {
    localStorage.setItem(SAMPLES_KEY, JSON.stringify(samples.slice(-500)));
  } catch {
    // ignore quota issues
  }
}

function loadModelState() {
  try {
    const raw = localStorage.getItem(MODEL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.globalWeights && parsed.providerWeights && parsed.rideWeights) {
        return parsed;
      }
    }
  } catch {
    // fall through
  }
  return {
    globalWeights: emptyWeights(),
    providerWeights: {},
    rideWeights: {},
    sampleCount: 0,
    updatedAt: null,
  };
}

function saveModelState(model) {
  try {
    localStorage.setItem(MODEL_KEY, JSON.stringify(model));
  } catch {
    // ignore quota issues
  }
}

function ensureVec(map, key) {
  if (!Array.isArray(map[key]) || map[key].length !== FEATURE_COUNT) {
    map[key] = emptyWeights();
  }
  return map[key];
}

/**
 * Fits the hierarchical log-residual model cleanly across all stored samples
 * (fast: < 2ms for hundreds of samples). Re-training on the stored history
 * prevents drift and handles deletions/edits cleanly.
 */
export function retrainModel(samples = loadSamples()) {
  const model = {
    globalWeights: emptyWeights(),
    providerWeights: {},
    rideWeights: {},
    sampleCount: samples.length,
    updatedAt: new Date().toISOString(),
  };

  if (samples.length === 0) {
    saveModelState(model);
    return model;
  }

  const epochs = Math.min(35, 10 + Math.floor(samples.length / 2));

  for (let epoch = 0; epoch < epochs; epoch++) {
    const lr = LEARNING_RATE / (1 + epoch * 0.06);
    for (const s of samples) {
      if (!s.baselineFare || s.baselineFare <= 0 || !s.actualFare || s.actualFare <= 0) continue;
      // Target in log-ratio space with soft clipping against accidental typos
      const rawLogErr = Math.log(s.actualFare / s.baselineFare);
      const target = Math.max(-MAX_DELTA_LOG, Math.min(MAX_DELTA_LOG, rawLogErr));
      const x = Array.isArray(s.features) && s.features.length === FEATURE_COUNT
        ? s.features
        : encodeFeatures({ distanceKm: s.distanceKm, context: s.context });

      const pVec = ensureVec(model.providerWeights, s.provider);
      const rVec = ensureVec(model.rideWeights, s.rideId);

      // Hierarchical prediction: global + provider + ride-specific
      const pred = dot(model.globalWeights, x) + dot(pVec, x) + dot(rVec, x);
      // Huber-like error damping so outliers don't skew predictions
      let err = target - pred;
      if (Math.abs(err) > 0.35) {
        err = Math.sign(err) * 0.35;
      }

      for (let i = 0; i < FEATURE_COUNT; i++) {
        // Stronger regularization on narrower scopes
        model.globalWeights[i] += lr * 0.35 * (err * x[i] - L2_REG * model.globalWeights[i]);
        pVec[i] += lr * 0.45 * (err * x[i] - L2_REG * 1.4 * pVec[i]);
        rVec[i] += lr * 0.5 * (err * x[i] - L2_REG * 1.8 * rVec[i]);
      }
    }
  }

  saveModelState(model);
  return model;
}

export function getModelState() {
  return loadModelState();
}

/**
 * Predicts multiplicative adjustment factor for a specific ride & trip context.
 */
export function predictAdjustment({ provider, rideId, distanceKm, context }) {
  const model = loadModelState();
  if (!model.sampleCount) {
    return { multiplier: 1.0, sampleCount: 0, rideSampleCount: 0, confidence: 'Base model' };
  }

  const x = encodeFeatures({ distanceKm, context });
  const pVec = model.providerWeights[provider] || emptyWeights();
  const rVec = model.rideWeights[rideId] || emptyWeights();

  const logAdj = dot(model.globalWeights, x) + dot(pVec, x) + dot(rVec, x);
  const clamped = Math.max(-MAX_DELTA_LOG, Math.min(MAX_DELTA_LOG, logAdj));
  const multiplier = Math.exp(clamped);

  let confidence = 'Base model';
  if (model.sampleCount >= 15) confidence = `Trained (${model.sampleCount})`;
  else if (model.sampleCount >= 5) confidence = `Adaptive (${model.sampleCount})`;
  else if (model.sampleCount >= 1) confidence = `Calibrating (${model.sampleCount})`;

  return {
    multiplier,
    sampleCount: model.sampleCount,
    confidence,
  };
}

export function recordFeedbackSample({
  provider,
  rideId,
  rideName,
  cityId,
  distanceKm,
  durationMin,
  baselineFare,
  predictedFare,
  actualFare,
  context,
  pickupShort,
  dropShort,
}) {
  const samples = loadSamples();
  const sample = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    provider,
    rideId,
    rideName,
    cityId,
    pickupShort: pickupShort || '',
    dropShort: dropShort || '',
    distanceKm: Number((distanceKm || 0).toFixed(2)),
    durationMin: Math.round(durationMin || 0),
    baselineFare: Math.round(baselineFare),
    predictedFare: Math.round(predictedFare),
    actualFare: Math.round(actualFare),
    errorINR: Math.round(actualFare - predictedFare),
    absErrorPct: predictedFare > 0 ? Number((Math.abs(actualFare - predictedFare) / predictedFare * 100).toFixed(1)) : 0,
    features: encodeFeatures({ distanceKm, context }),
    context: {
      hour: context?.hour ?? new Date().getHours(),
      dayOfWeek: context?.dayOfWeek ?? new Date().getDay(),
      isWeekend: Boolean(context?.isWeekend),
      isHoliday: Boolean(context?.isHoliday),
      holidayName: context?.holidayName || null,
      isPeakHour: Boolean(context?.isPeakHour),
      isNight: Boolean(context?.isNight),
      isRain: Boolean(context?.isRain),
      isHeavyRain: Boolean(context?.isHeavyRain),
      rainMm: context?.rainMm || 0,
      trafficScore: context?.trafficScore ?? 0.3,
      trafficLevel: context?.trafficLevel || 'Moderate',
    },
  };

  samples.push(sample);
  saveSamples(samples);
  const model = retrainModel(samples);
  return { sample, stats: getModelStats(samples), model };
}

export function resetModelData() {
  localStorage.removeItem(SAMPLES_KEY);
  localStorage.removeItem(MODEL_KEY);
  return getModelStats([]);
}

export function getModelStats(samples = loadSamples()) {
  const count = samples.length;
  if (count === 0) {
    return {
      count: 0,
      maeINR: null,
      mapePct: null,
      stage: 'Base model',
      byProvider: { uber: 0, rapido: 0, greensm: 0 },
      recent: [],
    };
  }

  // Rolling accuracy on the latest 25 samples
  const window = samples.slice(-25);
  const maeINR = Math.round(
    window.reduce((acc, s) => acc + Math.abs((s.actualFare || 0) - (s.predictedFare || 0)), 0) /
      window.length
  );
  const mapePct = Number(
    (
      window.reduce((acc, s) => acc + (s.absErrorPct || 0), 0) /
      window.length
    ).toFixed(1)
  );

  const byProvider = { uber: 0, rapido: 0, greensm: 0 };
  for (const s of samples) {
    if (byProvider[s.provider] != null) byProvider[s.provider]++;
  }

  let stage = 'Base model';
  if (count >= 15) stage = 'Trained';
  else if (count >= 5) stage = 'Adaptive';
  else stage = 'Calibrating';

  return {
    count,
    maeINR,
    mapePct,
    stage,
    byProvider,
    recent: [...samples].reverse().slice(0, 6),
  };
}

export function exportSamplesAsJSON() {
  return JSON.stringify(loadSamples(), null, 2);
}

export function exportSamplesAsCSV() {
  const samples = loadSamples();
  const headers = [
    'timestamp',
    'cityId',
    'provider',
    'rideId',
    'distanceKm',
    'durationMin',
    'hour',
    'dayOfWeek',
    'isWeekend',
    'isHoliday',
    'isPeakHour',
    'isNight',
    'isRain',
    'isHeavyRain',
    'rainMm',
    'trafficScore',
    'baselineFare',
    'predictedFare',
    'actualFare',
  ];
  const rows = samples.map((s) =>
    [
      s.timestamp,
      s.cityId,
      s.provider,
      s.rideId,
      s.distanceKm,
      s.durationMin,
      s.context?.hour ?? '',
      s.context?.dayOfWeek ?? '',
      s.context?.isWeekend ? 1 : 0,
      s.context?.isHoliday ? 1 : 0,
      s.context?.isPeakHour ? 1 : 0,
      s.context?.isNight ? 1 : 0,
      s.context?.isRain ? 1 : 0,
      s.context?.isHeavyRain ? 1 : 0,
      s.context?.rainMm ?? 0,
      s.context?.trafficScore ?? '',
      s.baselineFare,
      s.predictedFare,
      s.actualFare,
    ].join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}
