'use strict';
// Weer via Open-Meteo (gratis, geen API-sleutel): geocoding voor de autocomplete en de forecast-API.
const http = require('../core/http');

const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';

// Vooraf geladen steden: die zie je meteen als je /search weather typt, nog voordat je iets zoekt.
const POPULAR = [
  ['Amsterdam', 'NL', 52.374, 4.89], ['Rotterdam', 'NL', 51.922, 4.479], ['Den Haag', 'NL', 52.078, 4.288], ['Utrecht', 'NL', 52.091, 5.122],
  ['Eindhoven', 'NL', 51.441, 5.478], ['Groningen', 'NL', 53.219, 6.567], ['Brussel', 'BE', 50.85, 4.349], ['Antwerpen', 'BE', 51.22, 4.4],
  ['London', 'GB', 51.509, -0.126], ['Paris', 'FR', 48.853, 2.349], ['Berlin', 'DE', 52.524, 13.411], ['Madrid', 'ES', 40.417, -3.704],
  ['Rome', 'IT', 41.892, 12.511], ['Barcelona', 'ES', 41.389, 2.159], ['Vienna', 'AT', 48.208, 16.372], ['Stockholm', 'SE', 59.329, 18.069],
  ['New York', 'US', 40.714, -74.006], ['Los Angeles', 'US', 34.052, -118.244], ['Chicago', 'US', 41.85, -87.65], ['Toronto', 'CA', 43.701, -79.416],
  ['Tokyo', 'JP', 35.69, 139.692], ['Sydney', 'AU', -33.868, 151.207], ['Dubai', 'AE', 25.077, 55.309], ['Istanbul', 'TR', 41.014, 28.95],
  ['São Paulo', 'BR', -23.548, -46.636],
];

/** WMO-weercode -> sleutel (voor tekst en icoon). */
function condition(code) {
  if (code === 0) return 'clear';
  if (code <= 2) return 'partly';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'cloudy';
}
const ICON = { clear: 'sun', partly: 'partly', cloudy: 'cloud', fog: 'fog', drizzle: 'rain', rain: 'rain', snow: 'snow', storm: 'storm' };

const flag = (cc) => (cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '');

async function search(query, lang = 'en', count = 25) {
  const params = new URLSearchParams({ name: query, count: String(count), language: lang, format: 'json' });
  const res = await http.request(`${GEO}?${params}`, { timeout: 2500, cacheMs: 60 * 60 * 1000 });
  return (res.results || []).map((r) => ({
    name: r.name, region: r.admin1, country: r.country, cc: r.country_code, lat: r.latitude, lon: r.longitude, population: r.population || 0,
  }));
}

/** Waarde voor autocomplete: "lat,lon|Naam, Land" (max 100 tekens). */
const encode = (c) => `${c.lat.toFixed(3)},${c.lon.toFixed(3)}|${[c.name, c.region, c.cc].filter(Boolean).join(', ')}`.slice(0, 100);
function decode(value) {
  const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\|(.+)$/.exec(value || '');
  return m ? { lat: Number(m[1]), lon: Number(m[2]), label: m[3] } : null;
}

async function forecast(lat, lon, units = 'metric') {
  const imperial = units === 'imperial';
  const params = new URLSearchParams({
    latitude: String(lat), longitude: String(lon), timezone: 'auto', forecast_days: '5',
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,precipitation,is_day,pressure_msl,cloud_cover',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max',
    ...(imperial ? { temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', precipitation_unit: 'inch' } : {}),
  });
  return http.request(`${FORECAST}?${params}`, { timeout: 8000, cacheMs: 10 * 60 * 1000 });
}

module.exports = { POPULAR, condition, ICON, flag, search, encode, decode, forecast };
