/**
 * Live trip context signals for anticipative pricing:
 * - Real-time weather / rain via free keyless Open-Meteo API
 * - Day-of-week, peak hour, late night detection
 * - Indian national/major holiday calendar
 * - Traffic congestion level estimated from route speed & time/weather
 */

const INDIAN_FIXED_HOLIDAYS = {
  '01-01': "New Year's Day",
  '01-14': 'Makar Sankranti',
  '01-26': 'Republic Day',
  '05-01': 'May Day',
  '08-15': 'Independence Day',
  '10-02': 'Gandhi Jayanti',
  '12-25': 'Christmas',
};

// Floating major festivals (approximate Gregorian dates by year, extensible)
const INDIAN_FLOATING_HOLIDAYS = {
  2025: {
    '03-14': 'Holi',
    '03-31': 'Eid-ul-Fitr',
    '08-09': 'Raksha Bandhan',
    '10-02': 'Dussehra',
    '10-20': 'Diwali',
    '11-05': 'Guru Nanak Jayanti',
  },
  2026: {
    '03-04': 'Holi',
    '03-20': 'Eid-ul-Fitr',
    '08-28': 'Raksha Bandhan',
    '10-20': 'Dussehra',
    '11-08': 'Diwali',
    '11-24': 'Guru Nanak Jayanti',
  },
  2027: {
    '03-22': 'Holi',
    '03-10': 'Eid-ul-Fitr',
    '08-17': 'Raksha Bandhan',
    '10-09': 'Dussehra',
    '10-29': 'Diwali',
    '11-14': 'Guru Nanak Jayanti',
  },
};

export function getHolidayInfo(date = new Date()) {
  const year = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const key = `${mm}-${dd}`;
  const name = INDIAN_FIXED_HOLIDAYS[key] || INDIAN_FLOATING_HOLIDAYS[year]?.[key] || null;
  return {
    isHoliday: Boolean(name),
    holidayName: name,
  };
}

export async function fetchLiveWeather(lat, lng, signal) {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      lat.toFixed(4)
    )}&longitude=${encodeURIComponent(
      lng.toFixed(4)
    )}&current=temperature_2m,precipitation,rain,weather_code&timezone=auto`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`Weather HTTP ${res.status}`);
    const data = await res.json();
    const cur = data.current || {};
    const rainMm = Math.max(Number(cur.rain) || 0, Number(cur.precipitation) || 0);
    const code = Number(cur.weather_code) || 0;
    // WMO rain/drizzle/storm codes: 51-67, 80-82, 95-99
    const isRainCode =
      (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || (code >= 95 && code <= 99);
    const isRain = rainMm >= 0.2 || isRainCode;
    const isHeavyRain = rainMm >= 4.0 || code === 65 || code === 82 || code >= 95;

    let label = 'Clear';
    if (isHeavyRain) label = 'Heavy rain';
    else if (isRain) label = 'Rain';
    else if (code >= 45 && code <= 48) label = 'Fog / haze';
    else if (code >= 2 && code <= 3) label = 'Cloudy';

    return {
      loaded: true,
      tempC: cur.temperature_2m != null ? Math.round(cur.temperature_2m) : null,
      rainMm: Number(rainMm.toFixed(1)),
      weatherCode: code,
      isRain,
      isHeavyRain,
      label,
    };
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    return {
      loaded: false,
      tempC: null,
      rainMm: 0,
      weatherCode: 0,
      isRain: false,
      isHeavyRain: false,
      label: 'Weather offline',
    };
  }
}

export function buildTripContext({ route, weather, demandMode = 'auto', now = new Date() }) {
  const hour = now.getHours();
  const dayOfWeek = now.getDay(); // 0=Sun .. 6=Sat
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  const holiday = getHolidayInfo(now);

  const isMorningPeak = !isWeekend && !holiday.isHoliday && hour >= 8 && hour <= 11;
  const isEveningPeak = !isWeekend && !holiday.isHoliday && hour >= 17 && hour <= 21;
  const isPeakHour = isMorningPeak || isEveningPeak;
  const isNight = hour >= 23 || hour < 5;

  // Estimate speed from route distance & duration
  const avgSpeedKmh =
    route && route.durationMin > 0 ? route.distanceKm / (route.durationMin / 60) : 24;

  // Traffic intensity score [0..1]
  let trafficScore = 0.25;
  if (avgSpeedKmh < 16) trafficScore = 0.92;
  else if (avgSpeedKmh < 22) trafficScore = 0.68;
  else if (avgSpeedKmh < 28) trafficScore = 0.45;
  else trafficScore = 0.22;

  if (isPeakHour) trafficScore = Math.min(1, trafficScore + 0.16);
  if (weather?.isRain) trafficScore = Math.min(1, trafficScore + 0.18);
  if (demandMode === 'normal') trafficScore = 0.25;
  if (demandMode === 'busy') trafficScore = Math.max(trafficScore, 0.72);
  if (demandMode === 'peak') trafficScore = 0.95;

  let trafficLevel = 'Light';
  if (trafficScore >= 0.75) trafficLevel = 'Heavy';
  else if (trafficScore >= 0.45) trafficLevel = 'Moderate';

  // Rain intensity override if user explicitly simulates Peak / Rain
  const simulatedRain = demandMode === 'peak';
  const isRain = Boolean(weather?.isRain || simulatedRain);
  const isHeavyRain = Boolean(weather?.isHeavyRain || simulatedRain);

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayLabel = dayNames[dayOfWeek];
  const timeLabel = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

  // Compact display chips describing active context factors
  const chips = [];
  if (isHeavyRain) chips.push({ label: weather?.isHeavyRain ? 'Heavy rain' : 'Rain sim', kind: 'rain' });
  else if (isRain) chips.push({ label: `Rain ${weather?.rainMm ? `${weather.rainMm}mm` : ''}`.trim(), kind: 'rain' });
  else if (weather?.loaded) chips.push({ label: `${weather.label}${weather.tempC != null ? ` ${weather.tempC}°C` : ''}`, kind: 'weather' });

  chips.push({
    label: `${trafficLevel} traffic`,
    kind: trafficLevel === 'Heavy' ? 'traffic-high' : trafficLevel === 'Moderate' ? 'traffic-med' : 'neutral',
  });

  if (holiday.isHoliday) chips.push({ label: holiday.holidayName, kind: 'holiday' });
  else if (isWeekend) chips.push({ label: `${dayLabel} • Weekend`, kind: 'neutral' });
  else if (isPeakHour) chips.push({ label: isMorningPeak ? 'Morning peak' : 'Evening peak', kind: 'peak' });
  else if (isNight) chips.push({ label: 'Night tariff', kind: 'peak' });
  else chips.push({ label: `${dayLabel} ${timeLabel}`, kind: 'neutral' });

  return {
    hour,
    dayOfWeek,
    dayLabel,
    timeLabel,
    isWeekend,
    isHoliday: holiday.isHoliday,
    holidayName: holiday.holidayName,
    isMorningPeak,
    isEveningPeak,
    isPeakHour,
    isNight,
    isRain,
    isHeavyRain,
    rainMm: weather?.rainMm || (simulatedRain ? 5.0 : 0),
    weatherLabel: simulatedRain && !weather?.isRain ? 'Peak / Rain (sim)' : weather?.label || 'Clear',
    tempC: weather?.tempC ?? null,
    avgSpeedKmh: Number(avgSpeedKmh.toFixed(1)),
    trafficScore: Number(trafficScore.toFixed(2)),
    trafficLevel,
    demandMode,
    chips,
  };
}
