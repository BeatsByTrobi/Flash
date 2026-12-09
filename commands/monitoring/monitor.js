'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ui = require('../../modules/core/ui');
const config = require('../../modules/core/config');
const settings = require('../../modules/core/guildSettings');
const monitors = require('../../modules/monitoring/monitors');
const { check } = require('../../modules/monitoring/checkers');
const { Monitor } = require('../../database/models');
const { ts, parseDuration, formatDuration } = require('../../modules/core/utils');

const nameOpt = (o) => o.setName('name').setDescription('Monitor').setRequired(true).setAutocomplete(true);

module.exports = {
  data: new SlashCommandBuilder().setName('monitor').setDescription('Status-monitors voor websites, hosting en Minecraft-servers.')
    .addSubcommand((s) => s.setName('add').setDescription('Nieuwe monitor')
      .addStringOption((o) => o.setName('name').setDescription('Naam').setRequired(true).setMaxLength(50))
      .addStringOption((o) => o.setName('type').setDescription('Type').setRequired(true).addChoices(
        { name: 'website (HTTP/HTTPS)', value: 'http' }, { name: 'TCP-poort (host:port)', value: 'tcp' },
        { name: 'Minecraft Java', value: 'minecraft' }, { name: 'Minecraft Bedrock', value: 'bedrock' },
      ))
      .addStringOption((o) => o.setName('target').setDescription('URL of adres, bijv. https://site.nl of play.server.nl:25565').setRequired(true).setMaxLength(200))
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal voor meldingen').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addStringOption((o) => o.setName('interval').setDescription('Controle-interval, bijv. 1m, 5m (standaard 5m)'))
      .addRoleOption((o) => o.setName('ping_role').setDescription('Rol die gepingd wordt bij statuswijziging')))
    .addSubcommand((s) => s.setName('remove').setDescription('Monitor verwijderen').addStringOption(nameOpt))
    .addSubcommand((s) => s.setName('toggle').setDescription('Monitor pauzeren/hervatten').addStringOption(nameOpt))
    .addSubcommand((s) => s.setName('check').setDescription('Nu direct controleren').addStringOption(nameOpt))
    .addSubcommand((s) => s.setName('list').setDescription('Alle monitors'))
    .addSubcommand((s) => s.setName('panel').setDescription('Live statuspanel plaatsen')
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  userPermissions: [PermissionFlagsBits.ManageGuild],
  cooldown: 4,
  async execute(interaction, { t }) {
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;
    const opt = interaction.options;

    if (sub === 'add') {
      if (await Monitor.countDocuments({ guildId: gid }) >= (config.monitoring?.maxPerGuild || 15)) return interaction.reply(ui.error(t('monitoring.limit'), { ephemeral: true }));
      const minS = config.monitoring?.minIntervalSeconds || 60;
      const ms = opt.getString('interval') ? parseDuration(opt.getString('interval')) : 300000;
      if (!ms || ms < minS * 1000 || ms > 86400000) return interaction.reply(ui.error(t('monitoring.invalid_interval', { min: formatDuration(minS * 1000, t) }), { ephemeral: true }));
      const type = opt.getString('type');
      const target = opt.getString('target').trim();
      if (type === 'http' && !/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(:\d+)?(\/\S*)?$/i.test(target)) return interaction.reply(ui.error(t('monitoring.invalid_target'), { ephemeral: true }));
      if (type !== 'http' && !/^[\w.-]+(:\d{1,5})?$/.test(target)) return interaction.reply(ui.error(t('monitoring.invalid_target'), { ephemeral: true }));
      if (type === 'tcp' && !/:\d+$/.test(target)) return interaction.reply(ui.error(t('monitoring.tcp_port'), { ephemeral: true }));
      const name = opt.getString('name');
      if (await Monitor.exists({ guildId: gid, name })) return interaction.reply(ui.error(t('monitoring.exists'), { ephemeral: true }));
      await interaction.deferReply();
      const first = await check(type, target);
      if (first.error === 'PRIVATE_ADDRESS') return interaction.editReply(ui.error(t('monitoring.private')));
      await Monitor.create({
        guildId: gid, name, type, target, channelId: opt.getChannel('channel').id, intervalSeconds: Math.round(ms / 1000),
        mentionRoleId: opt.getRole('ping_role')?.id || null,
        status: first.up ? 'up' : 'down', lastLatency: first.latency, lastError: first.error, lastInfo: first.info,
        lastCheckAt: new Date(), lastChangeAt: new Date(), nextCheckAt: new Date(Date.now() + ms), totalChecks: 1, upChecks: first.up ? 1 : 0,
      });
      monitors.updatePanel(interaction.client, gid).catch(() => {});
      return interaction.editReply(ui.success(t('monitoring.added', { name, status: `${monitors.ICON[first.up ? 'up' : 'down']} ${first.up ? `${first.latency}ms` : monitors.errorText(t, first.error)}`, interval: formatDuration(ms, t) })));
    }
    if (sub === 'list') {
      const list = await Monitor.find({ guildId: gid }).sort({ name: 1 }).lean();
      return interaction.reply(ui.msg({
        title: t('monitoring.list_title'),
        description: list.map((m) => `${m.enabled ? monitors.ICON[m.status] : monitors.ICON.paused} ${monitors.TYPE_ICON[m.type]} **${m.name}** — \`${m.target}\`\n-# ${t('monitoring.uptime')}: ${monitors.uptime(m)} • ${formatDuration(m.intervalSeconds * 1000, t)} • <#${m.channelId}> • ${m.lastCheckAt ? ts(m.lastCheckAt) : '-'}`).join('\n') || t('monitoring.none'),
      }, { ephemeral: true }));
    }
    if (sub === 'panel') {
      const channel = opt.getChannel('channel');
      const msg = await channel.send(await monitors.panelPayload(gid, t)).catch(() => null);
      if (!msg) return interaction.reply(ui.error(t('errors.bot_cant_send', { channel: `${channel}` }), { ephemeral: true }));
      await settings.update(gid, { $set: { 'monitorPanel.channelId': channel.id, 'monitorPanel.messageId': msg.id } });
      return interaction.reply(ui.success(t('monitoring.panel_sent', { channel: `${channel}` }), { ephemeral: true }));
    }

    const m = await Monitor.findOne({ guildId: gid, name: opt.getString('name') });
    if (!m) return interaction.reply(ui.error(t('monitoring.not_found'), { ephemeral: true }));
    if (sub === 'remove') {
      await m.deleteOne();
      monitors.updatePanel(interaction.client, gid).catch(() => {});
      return interaction.reply(ui.success(t('monitoring.removed', { name: m.name })));
    }
    if (sub === 'toggle') {
      m.enabled = !m.enabled;
      m.nextCheckAt = new Date();
      await m.save();
      return interaction.reply(ui.success(t(m.enabled ? 'monitoring.resumed' : 'monitoring.paused', { name: m.name })));
    }
    await interaction.deferReply();
    const r = await check(m.type, m.target);
    return interaction.editReply(ui.msg({
      title: `${monitors.ICON[r.up ? 'up' : 'down']} ${m.name}`,
      fields: [
        { name: t('monitoring.target'), value: `\`${m.target}\` (${monitors.TYPE_ICON[m.type]} ${m.type})` },
        { name: t('common.status'), value: r.up ? t('monitoring.online') : t('monitoring.offline') },
        r.up ? { name: t('monitoring.latency'), value: `${r.latency}ms${r.info ? ` • ${r.info}` : ''}` } : { name: t('monitoring.error'), value: monitors.errorText(t, r.error) },
        { name: t('monitoring.uptime'), value: monitors.uptime(m) },
      ],
      color: r.up ? 'success' : 'error',
    }));
  },
  async autocomplete(interaction) {
    const q = interaction.options.getFocused().toLowerCase();
    const list = await Monitor.find({ guildId: interaction.guildId }).lean();
    return interaction.respond(list.filter((m) => m.name.toLowerCase().includes(q)).slice(0, 25).map((m) => ({ name: m.name, value: m.name })));
  },
};
