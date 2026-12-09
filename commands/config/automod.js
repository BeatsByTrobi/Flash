'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const settings = require('../../modules/core/guildSettings');
const { normalizeWord } = require('../../modules/automod/normalize');
const { ic } = require('../../modules/core/emojis');

const actions = [{ name: 'delete', value: 'delete' }, { name: 'warn', value: 'warn' }, { name: 'timeout', value: 'timeout' }];

module.exports = {
  data: new SlashCommandBuilder().setName('automod').setDescription('Stel AutoMod in.')
    .addSubcommand((s) => s.setName('toggle').setDescription('AutoMod in- of uitschakelen')
      .addBooleanOption((o) => o.setName('enabled').setDescription('Aan of uit').setRequired(true)))
    .addSubcommandGroup((g) => g.setName('words').setDescription('Woordenfilter')
      .addSubcommand((s) => s.setName('add').setDescription('Woord(en) toevoegen, gescheiden door komma\'s')
        .addStringOption((o) => o.setName('words').setDescription('Woorden').setRequired(true).setMaxLength(1000)))
      .addSubcommand((s) => s.setName('remove').setDescription('Woord verwijderen')
        .addStringOption((o) => o.setName('word').setDescription('Woord').setRequired(true)))
      .addSubcommand((s) => s.setName('list').setDescription('Gefilterde woorden bekijken'))
      .addSubcommand((s) => s.setName('config').setDescription('Woordenfilter aan/uit en actie')
        .addBooleanOption((o) => o.setName('enabled').setDescription('Aan of uit').setRequired(true))
        .addStringOption((o) => o.setName('action').setDescription('Actie').addChoices(...actions))))
    .addSubcommandGroup((g) => g.setName('links').setDescription('Anti-link')
      .addSubcommand((s) => s.setName('config').setDescription('Anti-link instellen')
        .addBooleanOption((o) => o.setName('enabled').setDescription('Aan of uit').setRequired(true))
        .addBooleanOption((o) => o.setName('allow_invites').setDescription('Discord-invites toestaan'))
        .addStringOption((o) => o.setName('action').setDescription('Actie').addChoices(...actions)))
      .addSubcommand((s) => s.setName('allow').setDescription('Domein toestaan of weer verbieden (toggle)')
        .addStringOption((o) => o.setName('domain').setDescription('Bijv. youtube.com').setRequired(true))))
    .addSubcommand((s) => s.setName('spam').setDescription('Anti-spam instellen')
      .addBooleanOption((o) => o.setName('enabled').setDescription('Aan of uit').setRequired(true))
      .addIntegerOption((o) => o.setName('max_messages').setDescription('Max berichten per interval').setMinValue(2).setMaxValue(30))
      .addIntegerOption((o) => o.setName('interval').setDescription('Interval in seconden').setMinValue(2).setMaxValue(60))
      .addIntegerOption((o) => o.setName('max_duplicates').setDescription('Max identieke berichten').setMinValue(2).setMaxValue(10))
      .addIntegerOption((o) => o.setName('max_mentions').setDescription('Max mentions per bericht').setMinValue(1).setMaxValue(50))
      .addStringOption((o) => o.setName('action').setDescription('Actie').addChoices(...actions)))
    .addSubcommand((s) => s.setName('timeout').setDescription('Duur van de automatische time-out')
      .addIntegerOption((o) => o.setName('seconds').setDescription('Seconden').setRequired(true).setMinValue(10).setMaxValue(2419200)))
    .addSubcommand((s) => s.setName('ignore').setDescription('Kanaal of rol uitzonderen (toggle)')
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal'))
      .addRoleOption((o) => o.setName('role').setDescription('Rol')))
    .addSubcommand((s) => s.setName('status').setDescription('Huidige AutoMod-instellingen'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  userPermissions: [PermissionFlagsBits.ManageGuild],
  async execute(interaction, { t }) {
    const group = interaction.options.getSubcommandGroup(false);
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;
    const opt = interaction.options;
    const done = (key, vars) => interaction.reply(ui.success(t(key, vars)));

    if (!group && sub === 'toggle') {
      await settings.update(gid, { $set: { 'automod.enabled': opt.getBoolean('enabled') } });
      return done(opt.getBoolean('enabled') ? 'config.automod.enabled' : 'config.automod.disabled');
    }
    if (group === 'words') {
      if (sub === 'add') {
        const words = opt.getString('words').split(',').map((w) => w.trim().toLowerCase()).filter((w) => normalizeWord(w).length >= 2).slice(0, 100);
        if (!words.length) return interaction.reply(ui.error(t('config.automod.words_invalid'), { ephemeral: true }));
        const s = await settings.get(gid);
        if (s.automod.words.list.length + words.length > 500) return interaction.reply(ui.error(t('config.automod.words_limit'), { ephemeral: true }));
        await settings.update(gid, { $addToSet: { 'automod.words.list': { $each: words } }, $set: { 'automod.words.enabled': true } });
        return interaction.reply(ui.success(t('config.automod.words_added', { count: words.length }), { ephemeral: true }));
      }
      if (sub === 'remove') {
        await settings.update(gid, { $pull: { 'automod.words.list': opt.getString('word').trim().toLowerCase() } });
        return interaction.reply(ui.success(t('config.automod.word_removed'), { ephemeral: true }));
      }
      if (sub === 'list') {
        const s = await settings.get(gid);
        return interaction.reply(ui.msg({ title: t('config.automod.words_title'), description: s.automod.words.list.map((w) => `||${w}||`).join(', ') || t('common.none') }, { ephemeral: true }));
      }
      const set = { 'automod.words.enabled': opt.getBoolean('enabled') };
      if (opt.getString('action')) set['automod.words.action'] = opt.getString('action');
      await settings.update(gid, { $set: set });
      return done('config.automod.saved');
    }
    if (group === 'links') {
      if (sub === 'allow') {
        const domain = opt.getString('domain').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
        const s = await settings.get(gid);
        const has = s.automod.antiLink.allowedDomains.includes(domain);
        await settings.update(gid, has ? { $pull: { 'automod.antiLink.allowedDomains': domain } } : { $addToSet: { 'automod.antiLink.allowedDomains': domain } });
        return done(has ? 'config.automod.domain_removed' : 'config.automod.domain_added', { domain });
      }
      const set = { 'automod.antiLink.enabled': opt.getBoolean('enabled') };
      if (opt.getBoolean('allow_invites') !== null) set['automod.antiLink.allowInvites'] = opt.getBoolean('allow_invites');
      if (opt.getString('action')) set['automod.antiLink.action'] = opt.getString('action');
      await settings.update(gid, { $set: set });
      return done('config.automod.saved');
    }
    if (sub === 'spam') {
      const set = { 'automod.antiSpam.enabled': opt.getBoolean('enabled') };
      const map = { max_messages: 'maxMessages', interval: 'intervalSeconds', max_duplicates: 'maxDuplicates', max_mentions: 'maxMentions' };
      for (const [o, f] of Object.entries(map)) if (opt.getInteger(o) !== null) set[`automod.antiSpam.${f}`] = opt.getInteger(o);
      if (opt.getString('action')) set['automod.antiSpam.action'] = opt.getString('action');
      await settings.update(gid, { $set: set });
      return done('config.automod.saved');
    }
    if (sub === 'timeout') {
      await settings.update(gid, { $set: { 'automod.timeoutSeconds': opt.getInteger('seconds') } });
      return done('config.automod.saved');
    }
    if (sub === 'ignore') {
      const ch = opt.getChannel('channel');
      const role = opt.getRole('role');
      if (!ch && !role) return interaction.reply(ui.error(t('config.automod.ignore_need'), { ephemeral: true }));
      const s = await settings.get(gid);
      const ops = {};
      if (ch) ops[s.automod.ignoredChannels.includes(ch.id) ? '$pull' : '$addToSet'] = { 'automod.ignoredChannels': ch.id };
      if (role) {
        const op = s.automod.ignoredRoles.includes(role.id) ? '$pull' : '$addToSet';
        ops[op] = { ...(ops[op] || {}), 'automod.ignoredRoles': role.id };
      }
      await settings.update(gid, ops);
      return done('config.automod.saved');
    }
    // status
    const a = (await settings.get(gid)).automod;
    const onoff = (v) => (v ? ic('green') : ic('red'));
    return interaction.reply(ui.msg({
      title: t('config.automod.status_title'),
      description: `${onoff(a.enabled)} **AutoMod** ${a.enabled ? t('common.enabled') : t('common.disabled')}`,
      fields: [
        { name: `${onoff(a.words.enabled)} ${t('config.automod.words')}`, value: `${t('automod.action')}: ${t(`automod.actions.${a.words.action}`)} • ${a.words.list.length} ${t('config.automod.words_count')}` },
        { name: `${onoff(a.antiLink.enabled)} ${t('config.automod.links')}`, value: `${t('automod.action')}: ${t(`automod.actions.${a.antiLink.action}`)} • Invites: ${a.antiLink.allowInvites ? ic('tick') : ic('cross')}\n${t('config.automod.allowed')}: ${a.antiLink.allowedDomains.join(', ') || '-'}` },
        { name: `${onoff(a.antiSpam.enabled)} ${t('config.automod.spam')}`, value: `${a.antiSpam.maxMessages}/${a.antiSpam.intervalSeconds}s • dup ${a.antiSpam.maxDuplicates} • @ ${a.antiSpam.maxMentions} • ${t(`automod.actions.${a.antiSpam.action}`)}` },
        { name: t('config.automod.timeout'), value: `${a.timeoutSeconds}s` },
        { name: t('config.automod.ignored'), value: [...a.ignoredChannels.map((c) => `<#${c}>`), ...a.ignoredRoles.map((r) => `<@&${r}>`)].join(' ') || '-' },
      ],
    }, { ephemeral: true }));
  },
};
