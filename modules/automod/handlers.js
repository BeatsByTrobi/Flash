'use strict';
// Het AutoMod-instelpaneel (/config automod setup): alles met knoppen en menu's, zonder subcommands.
const {
  ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, ChannelSelectMenuBuilder, RoleSelectMenuBuilder,
  ChannelType, ModalBuilder, TextInputBuilder, TextInputStyle, PermissionFlagsBits,
} = require('discord.js');
const ui = require('../core/ui');
const settings = require('../core/guildSettings');
const { ic, onoff } = require('../core/emojis');
const { PRESETS } = require('./automod');
const { normalizeWord } = require('./normalize');

const MODULES = ['words', 'links', 'invites', 'spam', 'caps', 'emojis', 'raid'];
const isOn = (a, m) => ({
  words: a.words.enabled, links: a.antiLink.enabled, invites: a.antiLink.enabled && !a.antiLink.allowInvites,
  spam: a.antiSpam.enabled, caps: a.caps?.enabled, emojis: a.emojis?.enabled, raid: a.raid?.enabled,
}[m]);

function panel(t, s) {
  const a = s.automod;
  const lines = [
    `${onoff(isOn(a, 'words'))} **${t('automod.panel.mod.words')}** · ${a.words.list.length} ${t('config.automod.words_count')}`,
    `${onoff(isOn(a, 'links'))} **${t('automod.panel.mod.links')}** · ${a.antiLink.allowedDomains.length ? a.antiLink.allowedDomains.slice(0, 5).map((d) => `\`${d}\``).join(' ') : t('automod.panel.no_domains')}`,
    `${onoff(isOn(a, 'invites'))} **${t('automod.panel.mod.invites')}**`,
    `${onoff(isOn(a, 'spam'))} **${t('automod.panel.mod.spam')}** · ${t('automod.panel.spam_info', { max: a.antiSpam.maxMessages, sec: a.antiSpam.intervalSeconds, dup: a.antiSpam.maxDuplicates, mentions: a.antiSpam.maxMentions })}`,
    `${onoff(isOn(a, 'caps'))} **${t('automod.panel.mod.caps')}** · ${a.caps?.percent ?? 70}%`,
    `${onoff(isOn(a, 'emojis'))} **${t('automod.panel.mod.emojis')}** · max ${a.emojis?.max ?? 10}`,
    `${onoff(isOn(a, 'raid'))} **${t('automod.panel.mod.raid')}** · ${t('automod.panel.raid_info', { max: a.raid?.maxMessages ?? 15, sec: a.raid?.intervalSeconds ?? 6 })}`,
  ];
  const action = a.antiSpam.action;
  const ignored = [...a.ignoredChannels.map((c) => `<#${c}>`), ...a.ignoredRoles.map((r) => `<@&${r}>`)].join(' ') || t('common.none');

  const rows = [
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('am:mods')
      .setPlaceholder(t('automod.panel.mods_placeholder')).setMinValues(0).setMaxValues(MODULES.length)
      .addOptions(MODULES.map((m) => ({ label: t(`automod.panel.mod.${m}`), value: m, description: t(`automod.panel.desc.${m}`).slice(0, 100), default: !!isOn(a, m) })))),
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('am:preset')
      .setPlaceholder(t('automod.panel.preset_placeholder'))
      .addOptions(Object.keys(PRESETS).map((p) => ({ label: t(`automod.panel.presets.${p}`), value: p, description: t(`automod.panel.presets.${p}_desc`).slice(0, 100) })))),
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('am:action')
      .setPlaceholder(t('automod.panel.action_placeholder'))
      .addOptions(['delete', 'warn', 'timeout'].map((v) => ({ label: t(`automod.actions.${v}`), value: v, default: v === action })))),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('am:toggle').setStyle(a.enabled ? ButtonStyle.Danger : ButtonStyle.Success)
        .setLabel(a.enabled ? t('automod.panel.turn_off') : t('automod.panel.turn_on')).setEmoji(ic('bolt')),
      new ButtonBuilder().setCustomId('am:warnfirst').setStyle(a.warnFirst !== false ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setLabel(t('automod.panel.warn_first')).setEmoji(ic(a.warnFirst !== false ? 'tick' : 'cross')),
      new ButtonBuilder().setCustomId('am:words').setStyle(ButtonStyle.Secondary).setLabel(t('automod.panel.edit_words')).setEmoji(ic('pencil')),
      new ButtonBuilder().setCustomId('am:domains').setStyle(ButtonStyle.Secondary).setLabel(t('automod.panel.edit_domains')).setEmoji(ic('link')),
    ),
    new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('am:ignch')
      .setPlaceholder(t('automod.panel.ignore_channels')).setMinValues(0).setMaxValues(25)
      .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildCategory, ChannelType.GuildForum, ChannelType.GuildVoice)
      .setDefaultChannels(a.ignoredChannels.slice(0, 25))),
    new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId('am:ignrole')
      .setPlaceholder(t('automod.panel.ignore_roles')).setMinValues(0).setMaxValues(25)
      .setDefaultRoles(a.ignoredRoles.slice(0, 25))),
  ];

  return ui.container({
    title: t('automod.panel.title'),
    icon: 'shield',
    subtitle: t('automod.panel.subtitle'),
    description: [
      `${onoff(a.enabled)} **AutoMod** ${a.enabled ? t('common.enabled') : t('common.disabled')}`,
      `> ${t('automod.panel.action_line', { action: t(`automod.actions.${action}`), timeout: a.timeoutSeconds })}`,
      `> ${t('automod.panel.warn_first_line', { state: a.warnFirst !== false ? t('common.enabled') : t('common.disabled') })}`,
      '',
      lines.join('\n'),
      '',
      `${ic('eye')} **${t('config.automod.ignored')}:** ${ignored}`,
    ].join('\n'),
    rows,
    footer: t('automod.panel.footer'),
  });
}

async function refresh(interaction, t) {
  const s = await settings.get(interaction.guildId);
  return interaction.update(ui.payload(panel(t, s)));
}

const guard = async (interaction, t) => {
  if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return true;
  await interaction.reply(ui.error(t('errors.user_permissions', { perms: 'Manage Server' }), { ephemeral: true }));
  return false;
};

module.exports = {
  panel,
  components: {
    async am(interaction, { t }, [action]) {
      if (!(await guard(interaction, t))) return;
      const gid = interaction.guildId;
      const s = await settings.get(gid);

      if (action === 'toggle') {
        await settings.update(gid, { $set: { 'automod.enabled': !s.automod.enabled } });
        return refresh(interaction, t);
      }
      if (action === 'warnfirst') {
        await settings.update(gid, { $set: { 'automod.warnFirst': s.automod.warnFirst === false } });
        return refresh(interaction, t);
      }
      if (action === 'mods') {
        const v = new Set(interaction.values);
        await settings.update(gid, { $set: {
          'automod.enabled': s.automod.enabled || v.size > 0,
          'automod.words.enabled': v.has('words'),
          'automod.antiLink.enabled': v.has('links') || v.has('invites'),
          'automod.antiLink.allowInvites': !v.has('invites'),
          'automod.antiSpam.enabled': v.has('spam'),
          'automod.caps.enabled': v.has('caps'),
          'automod.emojis.enabled': v.has('emojis'),
          'automod.raid.enabled': v.has('raid'),
        } });
        return refresh(interaction, t);
      }
      if (action === 'preset') {
        await settings.update(gid, { $set: PRESETS[interaction.values[0]] || PRESETS.balanced });
        return refresh(interaction, t);
      }
      if (action === 'action') {
        const v = interaction.values[0];
        await settings.update(gid, { $set: {
          'automod.antiSpam.action': v, 'automod.words.action': v, 'automod.antiLink.action': v,
          'automod.caps.action': v === 'timeout' ? 'warn' : v, 'automod.emojis.action': v === 'timeout' ? 'warn' : v,
        } });
        return refresh(interaction, t);
      }
      if (action === 'ignch') {
        await settings.update(gid, { $set: { 'automod.ignoredChannels': interaction.values } });
        return refresh(interaction, t);
      }
      if (action === 'ignrole') {
        await settings.update(gid, { $set: { 'automod.ignoredRoles': interaction.values } });
        return refresh(interaction, t);
      }
      if (action === 'words' || action === 'domains') {
        const isWords = action === 'words';
        const current = isWords ? s.automod.words.list.join(', ') : s.automod.antiLink.allowedDomains.join(', ');
        const input = new TextInputBuilder().setCustomId('v').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(4000)
          .setLabel(t(isWords ? 'automod.panel.words_label' : 'automod.panel.domains_label'))
          .setPlaceholder(t(isWords ? 'automod.panel.words_placeholder' : 'automod.panel.domains_placeholder'));
        if (current) input.setValue(current.slice(0, 4000));
        return interaction.showModal(new ModalBuilder().setCustomId(`am:save${action}`).setTitle(t(isWords ? 'automod.panel.edit_words' : 'automod.panel.edit_domains'))
          .addComponents(new ActionRowBuilder().addComponents(input)));
      }
      if (action === 'savewords') {
        const words = [...new Set(interaction.fields.getTextInputValue('v').split(/[,\n]/).map((w) => w.trim().toLowerCase()).filter((w) => normalizeWord(w.replace(/^\*/, '')).length >= 2))].slice(0, 500);
        await settings.update(gid, { $set: { 'automod.words.list': words, 'automod.words.enabled': words.length > 0 } });
        return refresh(interaction, t);
      }
      if (action === 'savedomains') {
        const domains = [...new Set(interaction.fields.getTextInputValue('v').split(/[,\s]+/)
          .map((d) => d.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0]).filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)))].slice(0, 100);
        await settings.update(gid, { $set: { 'automod.antiLink.allowedDomains': domains } });
        return refresh(interaction, t);
      }
    },
  },
};
