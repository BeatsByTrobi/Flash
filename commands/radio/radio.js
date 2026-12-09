'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const radio = require('../../modules/music/radio');
const browser = require('../../modules/music/handlers');
const settings = require('../../modules/core/guildSettings');

// Landcode bij de taal van de server, voor de vooraf geladen lijst in de autocomplete.
const LANG_COUNTRY = { nl: 'NL', en: 'GB', de: 'DE', fr: 'FR', es: 'ES' };

module.exports = {
  data: new SlashCommandBuilder().setName('radio').setDescription('Luister 24/7 naar radiostations uit de hele wereld.')
    .addSubcommand((s) => s.setName('browse').setDescription('Kies een land en station uit een menu'))
    .addSubcommand((s) => s.setName('play').setDescription('Speel een radiostation af (24/7)')
      .addStringOption((o) => o.setName('station').setDescription('Kies uit de lijst of zoek een station').setRequired(true).setAutocomplete(true)))
    .addSubcommand((s) => s.setName('stop').setDescription('Stop de radio en laat de bot het kanaal verlaten'))
    .addSubcommand((s) => s.setName('info').setDescription('Wat speelt er nu')),
  cooldown: 3,
  async execute(interaction, { t }) {
    const sub = interaction.options.getSubcommand();
    if (!interaction.client.lavalink) return interaction.reply(ui.error(t('music.errors.disabled'), { ephemeral: true }));

    if (sub === 'browse') {
      await interaction.deferReply();
      return interaction.editReply(ui.payload(await browser.home(t, interaction.guild, interaction.client)));
    }
    if (sub === 'info') {
      const s = await settings.get(interaction.guildId);
      const player = interaction.client.lavalink.getPlayer(interaction.guildId);
      return interaction.reply(ui.msg({
        title: 'Radio',
        icon: 'radio',
        fields: [
          { name: t('radio.station'), value: player?.get('radio')?.stationName || s.radio.stationName || '-', icon: 'music', inline: true },
          { name: t('common.channel'), value: player?.voiceChannelId ? `<#${player.voiceChannelId}>` : s.radio.voiceChannelId ? `<#${s.radio.voiceChannelId}>` : '-', icon: 'mic', inline: true },
          { name: '24/7', value: s.radio.enabled247 ? `${ui.ic('green')} ${t('common.enabled')}` : `${ui.ic('red')} ${t('common.disabled')}`, icon: 'clock', inline: true },
        ],
      }, { ephemeral: true }));
    }
    if (sub === 'stop') {
      const err = await browser.stop(interaction, t);
      if (err) return interaction.reply(ui.error(t(err), { ephemeral: true }));
      return interaction.reply(ui.success(t('radio.stopped')));
    }

    await interaction.deferReply();
    const q = interaction.options.getString('station');
    const station = await radio.byUuid(q).catch(() => null) || (await radio.search(q, 1).catch(() => []))[0];
    try {
      return interaction.editReply(ui.payload(await browser.play(interaction, t, station)));
    } catch (e) {
      return interaction.editReply(ui.error(t(browser.errorKey(e.message))));
    }
  },
  async autocomplete(interaction, { lang }) {
    const q = interaction.options.getFocused().trim();
    // Zonder zoekterm: meteen een lijst met populaire stations (eigen land eerst).
    const list = q.length < 2 ? await radio.popular(LANG_COUNTRY[lang]).catch(() => []) : await radio.search(q, 25).catch(() => []);
    return interaction.respond(list.filter((s) => s.url_resolved).slice(0, 25).map((s) => ({
      name: `${s.name.trim()}${s.countrycode ? ` · ${s.countrycode}` : ''}${s.tags ? ` · ${s.tags.split(',')[0]}` : ''}`.slice(0, 100),
      value: s.stationuuid,
    })));
  },
};
