'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const radio = require('../../modules/music/radio');
const settings = require('../../modules/core/guildSettings');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('radio').setDescription('Luister naar radiostations, ook 24/7.')
    .addSubcommand((s) => s.setName('play').setDescription('Speel een radiostation af')
      .addStringOption((o) => o.setName('station').setDescription('Zoek een station').setRequired(true).setAutocomplete(true))
      .addBooleanOption((o) => o.setName('24_7').setDescription('24/7 in dit kanaal blijven (Manage Server nodig)')))
    .addSubcommand((s) => s.setName('stop').setDescription('Stop de radio (en 24/7)'))
    .addSubcommand((s) => s.setName('info').setDescription('Huidige radio-instellingen')),
  cooldown: 4,
  async execute(interaction, { t }) {
    const sub = interaction.options.getSubcommand();
    if (!interaction.client.lavalink) return interaction.reply(ui.error(t('music.errors.disabled'), { ephemeral: true }));

    if (sub === 'info') {
      const s = await settings.get(interaction.guildId);
      const player = interaction.client.lavalink.getPlayer(interaction.guildId);
      return interaction.reply(ui.msg({
        title: `${ic('headphones')} Radio`,
        fields: [
          { name: t('radio.station'), value: player?.get('radio')?.stationName || s.radio.stationName || '-' },
          { name: '24/7', value: s.radio.enabled247 ? `${ic('tick')} <#${s.radio.voiceChannelId}>` : ic('cross') },
        ],
      }, { ephemeral: true }));
    }
    if (sub === 'stop') {
      const s = await settings.get(interaction.guildId);
      if (s.radio.enabled247 && !interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) return interaction.reply(ui.error(t('radio.need_manage'), { ephemeral: true }));
      await radio.stop(interaction.client, interaction.guildId);
      return interaction.reply(ui.success(t('radio.stopped')));
    }

    const vc = interaction.member.voice?.channel;
    if (!vc) return interaction.reply(ui.error(t('music.errors.not_in_voice'), { ephemeral: true }));
    const is247 = interaction.options.getBoolean('24_7') ?? false;
    if (is247 && !interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) return interaction.reply(ui.error(t('radio.need_manage'), { ephemeral: true }));
    await interaction.deferReply();
    const station = await radio.byUuid(interaction.options.getString('station')).catch(() => null)
      || (await radio.search(interaction.options.getString('station'), 1).catch(() => []))[0];
    if (!station?.url_resolved) return interaction.editReply(ui.error(t('radio.not_found')));
    const data = { voiceChannelId: vc.id, textChannelId: interaction.channelId, streamUrl: station.url_resolved, stationName: station.name.trim(), stationUuid: station.stationuuid, is247, requester: interaction.user };
    try {
      await radio.start(interaction.client, interaction.guildId, data);
    } catch (e) {
      return interaction.editReply(ui.error(t(`radio.errors.${['NO_VOICE_PERMS', 'STREAM_FAILED'].includes(e.message) ? e.message : 'GENERIC'}`)));
    }
    await settings.update(interaction.guildId, { $set: {
      'radio.enabled247': is247, 'radio.voiceChannelId': vc.id, 'radio.textChannelId': interaction.channelId,
      'radio.streamUrl': data.streamUrl, 'radio.stationName': data.stationName, 'radio.stationUuid': data.stationUuid,
    } });
    return interaction.editReply(ui.msg({
      title: `${ic('headphones')} ${data.stationName}`,
      thumbnail: station.favicon && /^https:\/\//.test(station.favicon) ? station.favicon : undefined,
      description: t('radio.playing', { channel: `${vc}` }) + (is247 ? `\n${t('radio.247_on')}` : ''),
      fields: [{ name: t('radio.info'), value: [station.country, station.tags?.split(',').slice(0, 3).join(', '), station.bitrate ? `${station.bitrate} kbps` : null].filter(Boolean).join(' • ') || '-' }],
      footer: 'radio-browser.info',
    }));
  },
  async autocomplete(interaction) {
    const q = interaction.options.getFocused();
    if (!q || q.length < 2) return interaction.respond([]);
    const list = await radio.search(q, 25).catch(() => []);
    return interaction.respond(list.filter((s) => s.url_resolved).slice(0, 25).map((s) => ({ name: `${s.name.trim()} ${s.countrycode ? `(${s.countrycode})` : ''}`.slice(0, 100), value: s.stationuuid })));
  },
};
