'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ui = require('../../modules/core/ui');
const settings = require('../../modules/core/guildSettings');
const qotd = require('../../modules/qotd/qotd');

module.exports = {
  data: new SlashCommandBuilder().setName('qotd').setDescription('Vraag van de dag instellen.')
    .addSubcommand((s) => s.setName('setup').setDescription('Kanaal, tijd en ping-rol instellen')
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addIntegerOption((o) => o.setName('hour').setDescription('Uur (0-23) waarop de vraag komt').setMinValue(0).setMaxValue(23))
      .addStringOption((o) => o.setName('timezone').setDescription('Tijdzone, bijv. Europe/Amsterdam').setAutocomplete(true))
      .addRoleOption((o) => o.setName('role').setDescription('Rol die gepingd wordt'))
      .addBooleanOption((o) => o.setName('thread').setDescription('Automatisch een thread openen voor antwoorden')))
    .addSubcommand((s) => s.setName('now').setDescription('Plaats nu meteen een vraag'))
    .addSubcommand((s) => s.setName('add').setDescription('Eigen vraag in de wachtrij zetten')
      .addStringOption((o) => o.setName('question').setDescription('Vraag').setRequired(true).setMaxLength(300)))
    .addSubcommand((s) => s.setName('preview').setDescription('Bekijk een willekeurige vraag uit de API'))
    .addSubcommand((s) => s.setName('status').setDescription('Huidige instellingen'))
    .addSubcommand((s) => s.setName('disable').setDescription('Vraag van de dag uitzetten'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  userPermissions: [PermissionFlagsBits.ManageGuild],
  async execute(interaction, { t }) {
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;
    const opt = interaction.options;

    if (sub === 'setup') {
      const channel = opt.getChannel('channel');
      if (!channel.permissionsFor(interaction.guild.members.me).has(PermissionFlagsBits.SendMessages)) return interaction.reply(ui.error(t('errors.bot_cant_send', { channel: `${channel}` }), { ephemeral: true }));
      const tz = opt.getString('timezone');
      if (tz && !qotd.TIMEZONES.includes(tz)) return interaction.reply(ui.error(t('qotd.bad_timezone'), { ephemeral: true }));
      const set = { 'qotd.enabled': true, 'qotd.channelId': channel.id };
      if (opt.getInteger('hour') !== null) set['qotd.hour'] = opt.getInteger('hour');
      if (tz) set['qotd.timezone'] = tz;
      if (opt.getRole('role')) set['qotd.roleId'] = opt.getRole('role').id;
      if (opt.getBoolean('thread') !== null) set['qotd.thread'] = opt.getBoolean('thread');
      const s = await settings.update(gid, { $set: set });
      return interaction.reply(ui.success(t('qotd.setup_done', { channel: `${channel}`, hour: String(s.qotd.hour).padStart(2, '0'), timezone: s.qotd.timezone })));
    }
    if (sub === 'disable') {
      await settings.update(gid, { $set: { 'qotd.enabled': false } });
      return interaction.reply(ui.success(t('qotd.disabled')));
    }
    if (sub === 'add') {
      const s = await settings.get(gid);
      if (s.qotd.custom.length >= 100) return interaction.reply(ui.error(t('qotd.queue_full'), { ephemeral: true }));
      await settings.update(gid, { $push: { 'qotd.custom': opt.getString('question').trim() } });
      return interaction.reply(ui.success(t('qotd.added', { count: s.qotd.custom.length + 1 }), { ephemeral: true }));
    }
    if (sub === 'preview') {
      await interaction.deferReply({ ephemeral: true });
      const q = await qotd.fetchQuestion(Math.floor(Math.random() * 5));
      return interaction.editReply(q ? ui.info(`**${q.text}**`, { title: t(`qotd.types.${q.type}`) }) : ui.error(t('qotd.api_down')));
    }
    if (sub === 'now') {
      const s = await settings.get(gid);
      if (!s.qotd.channelId) return interaction.reply(ui.error(t('qotd.not_set'), { ephemeral: true }));
      await interaction.deferReply({ ephemeral: true });
      try {
        const msg = await qotd.post(interaction.client, gid, { force: true });
        return interaction.editReply(ui.success(t('qotd.posted', { url: msg.url })));
      } catch (e) {
        return interaction.editReply(ui.error(t(e.message === 'NO_PERMS' ? 'qotd.no_perms' : 'qotd.not_set')));
      }
    }
    const s = await settings.get(gid);
    const q = s.qotd;
    const next = qotd.localNow(q.timezone);
    return interaction.reply(ui.msg({
      title: t('qotd.status_title'),
      icon: 'question',
      fields: [
        { name: t('common.status'), value: q.enabled ? `${ui.ic('green')} ${t('common.enabled')}` : `${ui.ic('red')} ${t('common.disabled')}`, inline: true },
        { name: t('common.channel'), value: q.channelId ? `<#${q.channelId}>` : t('common.not_set'), inline: true },
        { name: t('qotd.time'), value: `${String(q.hour).padStart(2, '0')}:00 (${q.timezone})`, inline: true },
        { name: t('common.role'), value: q.roleId ? `<@&${q.roleId}>` : t('common.none'), inline: true },
        { name: t('qotd.thread'), value: q.thread ? ui.ic('tick') : ui.ic('cross'), inline: true },
        { name: t('qotd.posted_count'), value: String(q.counter), inline: true },
        { name: t('qotd.queue'), value: q.custom.length ? q.custom.slice(0, 5).map((x, i) => `${i + 1}. ${x}`).join('\n') : t('qotd.queue_empty') },
      ],
      footer: q.lastPostedDay === next.day ? t('qotd.posted_today') : t('qotd.next_today', { hour: String(q.hour).padStart(2, '0') }),
    }, { ephemeral: true }));
  },
  async autocomplete(interaction) {
    const q = interaction.options.getFocused().toLowerCase();
    const popular = ['Europe/Amsterdam', 'Europe/Brussels', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Asia/Tokyo', 'Australia/Sydney', 'UTC'];
    const list = q ? qotd.TIMEZONES.filter((z) => z.toLowerCase().includes(q)) : popular;
    return interaction.respond(list.slice(0, 25).map((z) => ({ name: z, value: z })));
  },
};
