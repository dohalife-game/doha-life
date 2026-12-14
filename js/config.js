// Shared constants. Units are metres, +X = east, -Z = north. The origin is Souq Waqif (see tools/build_map.py).
export const BASE = 0.05;            // ground height of the (flat) city
export const CURB = 0.034;           // pavements are slightly lower than the road surface
export const WORLD = { minX: -17000, maxX: 12000, minZ: -23000, maxZ: 16000 }; // replaced by the real map extent on load

// Prayer times and sunrise/sunset in minutes after midnight. calendar.js puts the real times of today in here.
export const SUN = { rise: 6 * 60 + 5, set: 17 * 60 + 5 };
export const PRAYERS = [
  { name: 'Fajr', ar: 'الفجر', t: 4 * 60 + 45 },
  { name: 'Dhuhr', ar: 'الظهر', t: 11 * 60 + 35 },
  { name: 'Asr', ar: 'العصر', t: 14 * 60 + 45 },
  { name: 'Maghrib', ar: 'المغرب', t: 17 * 60 + 12 },
  { name: 'Isha', ar: 'العشاء', t: 18 * 60 + 42 },
];
