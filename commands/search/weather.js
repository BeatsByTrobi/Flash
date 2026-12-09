'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const weather = require('../../modules/search/weather');

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const dir = (deg) => DIRS[Math.round(((deg % 360) / 45)) % 8];

module.exports = {
  data: new SlashCommandBuilder().setName('weather').setDescription('Het weer en de verwachting voor een stad.')
    .addStringOption((o) => o.setName('city').setDescription('Kies of zoek een stad').setRequired(true).setAutocomplete(true).setMaxLength(100))
    .addStringOption((o) => o.setName('units').setDescription('Eenheden').addChoices({ name: '°C, km/h', value: 'metric' }, { name: '°F, mph', value: 'imperial' })),
  dmAllowed: true,
  cooldown: 4,
  async execute(interaction, { t, lang }) {
    const value = interaction.options.getString('city');
    const units = interaction.options.getString('units') || 'metric';
    await interaction.deferReply();
    let place = weather.decode(value);
    if (!place) {
      const found = (await weather.search(value, lang, 1).catch(() => []))[0];
      if (!found) return interaction.editReply(ui.error(t('search.weather.not_found', { city: value })));
      place = { lat: found.lat, lon: found.lon, label: [found.name, found.region, found.cc].filter(Boolean).join(', ') };
    }
    let data;
    try { data = await weather.forecast(place.lat, place.lon, units); } catch { return interaction.editReply(ui.error(t('search.api_error'))); }
    const c = data.current;
    const u = data.current_units;
    const cond = weather.condition(c.weather_code);
    const icon = cond === 'clear' && !c.is_day ? 'moon' : weather.ICON[cond];
    const temp = (v) => `${Math.round(v)}${u.temperature_2m}`;
    const time = (iso) => iso.split('T')[1];
    const days = data.daily.time.map((d, i) => {
      const dc = weather.condition(data.daily.weather_code[i]);
      const name = i === 0 ? t('search.weather.today') : new Date(`${d}T12:00:00Z`).toLocaleDateString(lang === 'nl' ? 'nl-NL' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
      return `${ui.ic(weather.ICON[dc])} **${name}** · ${temp(data.daily.temperature_2m_min[i])} / **${temp(data.daily.temperature_2m_max[i])}** · ${ui.ic('drop')} ${data.daily.precipitation_probability_max[i] ?? 0}%`;
    });
    return interaction.editReply(ui.msg({
      title: place.label,
      icon: 'mappin',
      subtitle: `${t(`search.weather.conditions.${cond}`)} · ${data.timezone_abbreviation || data.timezone}`,
      description: `# ${ui.ic(icon)} ${temp(c.temperature_2m)}\n-# ${t('search.weather.feels_like', { temp: temp(c.apparent_temperature) })}`,
      fields: [
        { name: t('search.weather.humidity'), value: `${c.relative_humidity_2m}%`, icon: 'drop', inline: true },
        { name: t('search.weather.wind'), value: `${Math.round(c.wind_speed_10m)} ${u.wind_speed_10m} ${dir(c.wind_direction_10m)}`, icon: 'wind', inline: true },
        { name: t('search.weather.clouds'), value: `${c.cloud_cover}%`, icon: 'cloud', inline: true },
        { name: t('search.weather.pressure'), value: `${Math.round(c.pressure_msl)} hPa`, icon: 'gauge', inline: true },
        { name: t('search.weather.sun'), value: `${ui.ic('sunrise')} ${time(data.daily.sunrise[0])}  ${ui.ic('sunset')} ${time(data.daily.sunset[0])}`, icon: 'sun', inline: true },
        { name: 'UV', value: String(Math.round(data.daily.uv_index_max[0] ?? 0)), icon: 'thermo', inline: true },
        { name: t('search.weather.forecast'), value: days.join('\n'), icon: 'calendar' },
      ],
      footer: `Open-Meteo · ${place.lat.toFixed(2)}, ${place.lon.toFixed(2)}`,
    }));
  },
  async autocomplete(interaction, { lang }) {
    const q = interaction.options.getFocused().trim();
    if (q.length < 2) {
      return interaction.respond(weather.POPULAR.map(([name, cc, lat, lon]) => ({
        name: `${weather.flag(cc)} ${name}, ${cc}`, value: weather.encode({ name, cc, lat, lon }),
      })));
    }
    const list = await weather.search(q, lang, 25).catch(() => []);
    return interaction.respond(list.slice(0, 25).map((c) => ({
      name: `${weather.flag(c.cc)} ${[c.name, c.region, c.country].filter(Boolean).join(', ')}`.slice(0, 100),
      value: weather.encode(c),
    })));
  },
};
