'use strict';
// Radio-browser (/radio browse): werelddeel -> land -> station, alles met menu's.
// Custom-ID's: rb:cont:<werelddeel>:<pagina>  rb:country  rb:st:<land>:<pagina>  rb:play  rb:stop  rb:home
const { ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } = require('discord.js');
const ui = require('../core/ui');
const radio = require('./radio');
const settings = require('../core/guildSettings');
const { ic } = require('../core/emojis');

const flag = (cc) => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : undefined);
const CONTS = ['europe', 'northamerica', 'southamerica', 'asia', 'africa', 'oceania'];

function nowPlaying(t, s, player) {
  const r = player?.get('radio');
  if (r) return `${ic('radio')} **${t('radio.browse.now')}:** ${r.stationName} · <#${player.voiceChannelId}>`;
  if (s.radio.enabled247 && s.radio.stationName) return `${ic('radio')} **${t('radio.browse.now')}:** ${s.radio.stationName} · <#${s.radio.voiceChannelId}>`;
  return `-# ${t('radio.browse.nothing')}`;
}

function contMenu(t, selected) {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('rb:contsel').setPlaceholder(t('radio.browse.pick_continent'))
    .addOptions(CONTS.map((c) => ({ label: t(`radio.continents.${c}`), value: c, emoji: ic('globe'), default: c === selected }))));
}

function stopRow(t) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('rb:home').setStyle(ButtonStyle.Secondary).setLabel(t('radio.browse.home')).setEmoji(ic('home')),
    new ButtonBuilder().setCustomId('rb:stop').setStyle(ButtonStyle.Danger).setLabel(t('radio.browse.stop')).setEmoji(ic('cross')),
  );
}

async function home(t, guild, client) {
  const s = await settings.get(guild.id);
  const player = client.lavalink?.getPlayer(guild.id);
  const list = await radio.countries().catch(() => []);
  const top = [...list].sort((a, b) => b.count - a.count).slice(0, 25);
  const rows = [contMenu(t)];
  if (top.length) {
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('rb:country').setPlaceholder(t('radio.browse.pick_popular_country'))
      .addOptions(top.map((c) => ({ label: c.name.slice(0, 100), value: c.code, description: t('radio.browse.stations', { count: c.count }), emoji: flag(c.code) })))));
  }
  rows.push(stopRow(t));
  return ui.container({
    title: t('radio.browse.title'),
    icon: 'radio',
    subtitle: t('radio.browse.subtitle', { countries: list.length, stations: list.reduce((a, c) => a + c.count, 0).toLocaleString('en-US') }),
    description: [nowPlaying(t, s, player), '', `> ${t('radio.browse.how')}`, `> ${t('radio.browse.how_247')}`].join('\n'),
    rows,
    footer: 'radio-browser.info',
  });
}

async function continent(t, cont, page = 0) {
  const list = (await radio.countries()).filter((c) => c.continent === cont).sort((a, b) => a.name.localeCompare(b.name));
  const pages = Math.max(1, Math.ceil(list.length / 25));
  page = Math.max(0, Math.min(page, pages - 1));
  const slice = list.slice(page * 25, page * 25 + 25);
  const rows = [contMenu(t, cont)];
  if (slice.length) {
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('rb:country').setPlaceholder(t('radio.browse.pick_country'))
      .addOptions(slice.map((c) => ({ label: c.name.slice(0, 100), value: c.code, description: t('radio.browse.stations', { count: c.count }), emoji: flag(c.code) })))));
  }
  const nav = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`rb:cont:${cont}:${page - 1}`).setEmoji(ic('prev')).setStyle(ButtonStyle.Secondary).setDisabled(page <= 0),
    new ButtonBuilder().setCustomId('rb:noop').setLabel(`${page + 1}/${pages}`).setStyle(ButtonStyle.Secondary).setDisabled(true),
    new ButtonBuilder().setCustomId(`rb:cont:${cont}:${page + 1}`).setEmoji(ic('next')).setStyle(ButtonStyle.Secondary).setDisabled(page >= pages - 1),
    new ButtonBuilder().setCustomId('rb:home').setStyle(ButtonStyle.Secondary).setLabel(t('radio.browse.home')).setEmoji(ic('home')),
  );
  rows.push(nav);
  return ui.container({
    title: t(`radio.continents.${cont}`),
    icon: 'globe',
    subtitle: t('radio.browse.countries', { count: list.length }),
    description: slice.map((c) => `${flag(c.code) || ic('dot')} **${c.name}** · ${c.count}`).join('\n') || t('radio.not_found'),
    rows,
  });
}

async function country(t, code, page = 0) {
  const all = await radio.countries().catch(() => []);
  const c = all.find((x) => x.code === code);
  const per = 25;
  const pages = Math.max(1, Math.ceil((c?.count || per) / per));
  page = Math.max(0, Math.min(page, pages - 1));
  const list = (await radio.byCountry(code, page, per)).filter((st) => st.url_resolved);
  const rows = [];
  if (list.length) {
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('rb:play').setPlaceholder(t('radio.browse.pick_station'))
      .addOptions(list.map((st) => ({
        label: st.name.trim().slice(0, 100) || '?',
        value: st.stationuuid,
        description: [st.tags?.split(',').slice(0, 3).join(', '), st.bitrate ? `${st.bitrate} kbps` : null].filter(Boolean).join(' · ').slice(0, 100) || undefined,
        emoji: ic('radio'),
      })))));
  }
  rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`rb:st:${code}:${page - 1}`).setEmoji(ic('prev')).setStyle(ButtonStyle.Secondary).setDisabled(page <= 0),
    new ButtonBuilder().setCustomId('rb:noop').setLabel(`${page + 1}/${pages}`).setStyle(ButtonStyle.Secondary).setDisabled(true),
    new ButtonBuilder().setCustomId(`rb:st:${code}:${page + 1}`).setEmoji(ic('next')).setStyle(ButtonStyle.Secondary).setDisabled(page >= pages - 1 || list.length < per),
    new ButtonBuilder().setCustomId(`rb:cont:${c?.continent || 'europe'}:0`).setStyle(ButtonStyle.Secondary).setLabel(t('radio.browse.back')).setEmoji(ic('globe')),
    new ButtonBuilder().setCustomId('rb:home').setStyle(ButtonStyle.Secondary).setLabel(t('radio.browse.home')).setEmoji(ic('home')),
  ));
  return ui.container({
    title: `${flag(code) || ''} ${c?.name || code}`.trim(),
    icon: 'radio',
    subtitle: t('radio.browse.stations', { count: c?.count ?? list.length }),
    description: list.slice(0, 15).map((st, i) => `\`${page * per + i + 1}.\` **${st.name.trim().slice(0, 60)}**${st.tags ? ` · *${st.tags.split(',').slice(0, 2).join(', ')}*` : ''}`).join('\n') || t('radio.not_found'),
    rows,
    footer: t('radio.browse.footer_station'),
  });
}

/** Station starten (gedeeld met /radio play). Gooit een foutcode als string. */
async function play(interaction, t, station) {
  const vc = interaction.member.voice?.channel;
  if (!vc) throw new Error('NOT_IN_VOICE');
  if (!station?.url_resolved) throw new Error('NOT_FOUND');
  const player = interaction.client.lavalink.getPlayer(interaction.guildId);
  if (player?.voiceChannelId && player.voiceChannelId !== vc.id && !interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) throw new Error('OTHER_CHANNEL');
  const data = {
    voiceChannelId: vc.id, textChannelId: interaction.channelId, streamUrl: station.url_resolved,
    stationName: station.name.trim(), stationUuid: station.stationuuid, is247: true, requester: interaction.user,
  };
  await radio.start(interaction.client, interaction.guildId, data);
  // Altijd 24/7: de bot blijft tot iemand /radio stop gebruikt, ook na een herstart.
  await settings.update(interaction.guildId, { $set: {
    'radio.enabled247': true, 'radio.voiceChannelId': vc.id, 'radio.textChannelId': interaction.channelId,
    'radio.streamUrl': data.streamUrl, 'radio.stationName': data.stationName, 'radio.stationUuid': data.stationUuid,
  } });
  return ui.container({
    title: data.stationName,
    icon: 'radio',
    thumbnail: station.favicon && /^https:\/\//.test(station.favicon) ? station.favicon : undefined,
    description: `${t('radio.playing', { channel: `${vc}` })}\n> ${t('radio.247_on')}`,
    fields: [
      { name: t('radio.info'), value: [station.country, station.tags?.split(',').slice(0, 3).join(', '), station.bitrate ? `${station.bitrate} kbps` : null, station.codec].filter(Boolean).join(' · ') || '-', icon: 'info' },
    ],
    rows: [stopRow(t)],
    footer: t('radio.requested_by', { user: interaction.user.username }),
  });
}

function errorKey(code) {
  return {
    NOT_IN_VOICE: 'music.errors.not_in_voice', OTHER_CHANNEL: 'music.errors.other_channel', NOT_FOUND: 'radio.not_found',
    NO_VOICE_PERMS: 'radio.errors.NO_VOICE_PERMS', STREAM_FAILED: 'radio.errors.STREAM_FAILED', MUSIC_DISABLED: 'music.errors.disabled',
  }[code] || 'radio.errors.GENERIC';
}

async function stop(interaction, t) {
  const s = await settings.get(interaction.guildId);
  const player = interaction.client.lavalink?.getPlayer(interaction.guildId);
  const vcId = player?.voiceChannelId || s.radio.voiceChannelId;
  const inSame = interaction.member.voice?.channelId && interaction.member.voice.channelId === vcId;
  if (!inSame && !interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) return 'radio.need_manage';
  await radio.stop(interaction.client, interaction.guildId);
  return null;
}

module.exports = {
  home, continent, country, play, stop, errorKey,
  components: {
    async rb(interaction, { t }, [action, a, b]) {
      if (!interaction.client.lavalink) return interaction.reply(ui.error(t('music.errors.disabled'), { ephemeral: true }));
      if (action === 'noop') return interaction.deferUpdate();
      if (action === 'stop') {
        const err = await stop(interaction, t);
        if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
        return interaction.update(ui.payload(await home(t, interaction.guild, interaction.client)));
      }
      if (action === 'play') {
        await interaction.deferReply();
        try {
          const station = await radio.byUuid(interaction.values[0]);
          return interaction.editReply(ui.payload(await play(interaction, t, station)));
        } catch (e) {
          return interaction.editReply(ui.error(t(errorKey(e.message))));
        }
      }
      await interaction.deferUpdate();
      let view;
      if (action === 'home') view = await home(t, interaction.guild, interaction.client);
      else if (action === 'contsel') view = await continent(t, interaction.values[0], 0);
      else if (action === 'cont') view = await continent(t, a, Number(b) || 0);
      else if (action === 'country') view = await country(t, interaction.values[0], 0);
      else if (action === 'st') view = await country(t, a, Number(b) || 0);
      if (view) return interaction.editReply(ui.payload(view));
    },
  },
};
