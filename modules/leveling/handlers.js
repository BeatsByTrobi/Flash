'use strict';
// Instelpaneel voor leveling (/leveling setup) en de bladerknoppen van de ranglijst.
const {
  ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, ChannelSelectMenuBuilder, RoleSelectMenuBuilder,
  ChannelType, ModalBuilder, TextInputBuilder, TextInputStyle, PermissionFlagsBits,
} = require('discord.js');
const ui = require('../core/ui');
const settings = require('../core/guildSettings');
const { ic, onoff } = require('../core/emojis');
const { Level } = require('../../database/models');
const { progress } = require('./leveling');

function panel(t, s) {
  const c = s.leveling;
  const rewards = [...c.rewards].sort((a, b) => a.level - b.level);
  const mults = c.multipliers || [];
  const rows = [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('lvl:toggle').setStyle(c.enabled ? ButtonStyle.Danger : ButtonStyle.Success)
        .setLabel(c.enabled ? t('leveling.panel.turn_off') : t('leveling.panel.turn_on')).setEmoji(ic('level')),
      new ButtonBuilder().setCustomId('lvl:voice').setStyle(c.voiceEnabled ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setLabel(t('leveling.panel.voice')).setEmoji(ic('mic')),
      new ButtonBuilder().setCustomId('lvl:stack').setStyle(c.stackRewards !== false ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setLabel(t('leveling.panel.stack')).setEmoji(ic('role')),
      new ButtonBuilder().setCustomId('lvl:msg').setStyle(ButtonStyle.Secondary).setLabel(t('leveling.panel.message')).setEmoji(ic('pencil')),
      new ButtonBuilder().setCustomId('lvl:xp').setStyle(ButtonStyle.Secondary).setLabel(t('leveling.panel.xp')).setEmoji(ic('gauge')),
    ),
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('lvl:mode').setPlaceholder(t('leveling.panel.mode_placeholder'))
      .addOptions(['current', 'channel', 'dm', 'off'].map((m) => ({ label: t(`leveling.modes.${m}`), value: m, default: c.announceMode === m })))),
    new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('lvl:chan').setPlaceholder(t('leveling.panel.channel_placeholder'))
      .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setMinValues(0).setMaxValues(1)
      .setDefaultChannels(c.announceChannelId ? [c.announceChannelId] : [])),
    new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('lvl:noxpch').setPlaceholder(t('leveling.panel.noxp_channels'))
      .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildCategory, ChannelType.GuildVoice, ChannelType.GuildForum)
      .setMinValues(0).setMaxValues(25).setDefaultChannels(c.noXpChannels.slice(0, 25))),
    new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId('lvl:noxprole').setPlaceholder(t('leveling.panel.noxp_roles'))
      .setMinValues(0).setMaxValues(25).setDefaultRoles(c.noXpRoles.slice(0, 25))),
  ];
  return ui.container({
    title: t('leveling.panel.title'),
    icon: 'level',
    subtitle: t('leveling.panel.subtitle'),
    description: [
      `${onoff(c.enabled)} **${t('leveling.panel.status')}** ${c.enabled ? t('common.enabled') : t('common.disabled')}`,
      `> ${ic('chat')} ${t('leveling.panel.xp_line', { min: c.xpMin, max: c.xpMax, cd: c.cooldownSeconds })}`,
      `> ${ic('mic')} ${c.voiceEnabled ? t('leveling.panel.voice_line', { xp: c.voicePerMinute }) : t('leveling.panel.voice_off')}`,
      `> ${ic('bell')} ${t(`leveling.modes.${c.announceMode}`)}${c.announceMode === 'channel' ? ` → ${c.announceChannelId ? `<#${c.announceChannelId}>` : t('common.not_set')}` : ''}`,
      '',
      `${ic('gift')} **${t('leveling.panel.rewards')}** ${c.stackRewards !== false ? t('leveling.panel.stacked') : t('leveling.panel.highest_only')}`,
      rewards.length ? rewards.slice(0, 20).map((r) => `> **${t('leveling.level')} ${r.level}** → <@&${r.roleId}>`).join('\n') : `> -# ${t('leveling.panel.no_rewards')}`,
      '',
      `${ic('sparkles')} **${t('leveling.panel.multipliers')}**`,
      mults.length ? mults.map((m) => `> <@&${m.roleId}> × **${m.multiplier}**`).join('\n') : `> -# ${t('leveling.panel.no_multipliers')}`,
    ].join('\n'),
    rows,
    footer: t('leveling.panel.footer'),
  });
}

async function refresh(interaction, t) {
  return interaction.update(ui.payload(panel(t, await settings.get(interaction.guildId))));
}

/** Ranglijst-pagina (10 per pagina). */
async function leaderboard(guild, t, page = 0) {
  const per = 10;
  const total = await Level.countDocuments({ guildId: guild.id, xp: { $gt: 0 } });
  const pages = Math.max(1, Math.ceil(total / per));
  page = Math.max(0, Math.min(page, pages - 1));
  const docs = await Level.find({ guildId: guild.id, xp: { $gt: 0 } }).sort({ xp: -1 }).skip(page * per).limit(per).lean();
  const medal = (i) => [ic('trophy'), ic('star'), ic('sparkles')][i] || `\`#${i + 1}\``;
  const lines = docs.map((d, i) => {
    const n = page * per + i;
    const p = progress(d.xp);
    return `${medal(n)} <@${d.userId}>\n> **${t('leveling.level')} ${p.level}** · ${d.xp.toLocaleString('en-US')} XP · ${d.messages} ${t('leveling.messages')}`;
  });
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`lvlb:${page - 1}`).setEmoji(ic('prev')).setStyle(ButtonStyle.Secondary).setDisabled(page <= 0),
    new ButtonBuilder().setCustomId('lvlb:noop').setLabel(`${page + 1}/${pages}`).setStyle(ButtonStyle.Secondary).setDisabled(true),
    new ButtonBuilder().setCustomId(`lvlb:${page + 1}`).setEmoji(ic('next')).setStyle(ButtonStyle.Secondary).setDisabled(page >= pages - 1),
  );
  return ui.container({
    title: t('leveling.leaderboard_title', { server: guild.name }),
    icon: 'trophy',
    thumbnail: guild.iconURL({ size: 128 }) || undefined,
    description: lines.join('\n') || t('leveling.leaderboard_empty'),
    rows: pages > 1 ? [row] : [],
    footer: t('leveling.leaderboard_footer', { count: total }),
  });
}

module.exports = {
  panel,
  leaderboard,
  components: {
    async lvlb(interaction, { t }, [page]) {
      if (page === 'noop') return interaction.deferUpdate();
      return interaction.update(ui.payload(await leaderboard(interaction.guild, t, Number(page) || 0)));
    },
    async lvl(interaction, { t }, [action]) {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply(ui.error(t('errors.user_permissions', { perms: 'Manage Server' }), { ephemeral: true }));
      }
      const gid = interaction.guildId;
      const s = await settings.get(gid);
      const c = s.leveling;
      const set = async (obj) => { await settings.update(gid, { $set: obj }); return refresh(interaction, t); };

      if (action === 'toggle') return set({ 'leveling.enabled': !c.enabled });
      if (action === 'voice') return set({ 'leveling.voiceEnabled': !c.voiceEnabled });
      if (action === 'stack') return set({ 'leveling.stackRewards': c.stackRewards === false });
      if (action === 'mode') return set({ 'leveling.announceMode': interaction.values[0] });
      if (action === 'chan') return set({ 'leveling.announceChannelId': interaction.values[0] || null, ...(interaction.values[0] ? { 'leveling.announceMode': 'channel' } : {}) });
      if (action === 'noxpch') return set({ 'leveling.noXpChannels': interaction.values });
      if (action === 'noxprole') return set({ 'leveling.noXpRoles': interaction.values });
      if (action === 'msg') {
        const input = new TextInputBuilder().setCustomId('m').setLabel(t('leveling.panel.message_label')).setStyle(TextInputStyle.Paragraph)
          .setRequired(false).setMaxLength(1500).setPlaceholder(t('leveling.default_message').slice(0, 100));
        if (c.message) input.setValue(c.message);
        return interaction.showModal(new ModalBuilder().setCustomId('lvl:savemsg').setTitle(t('leveling.panel.message'))
          .addComponents(new ActionRowBuilder().addComponents(input)));
      }
      if (action === 'savemsg') return set({ 'leveling.message': interaction.fields.getTextInputValue('m').trim() || null });
      if (action === 'xp') {
        const field = (id, label, value) => new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label)
          .setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(4).setValue(String(value)));
        return interaction.showModal(new ModalBuilder().setCustomId('lvl:savexp').setTitle(t('leveling.panel.xp')).addComponents(
          field('min', t('leveling.panel.xp_min'), c.xpMin),
          field('max', t('leveling.panel.xp_max'), c.xpMax),
          field('cd', t('leveling.panel.xp_cooldown'), c.cooldownSeconds),
          field('voice', t('leveling.panel.xp_voice'), c.voicePerMinute),
        ));
      }
      if (action === 'savexp') {
        const num = (id, lo, hi, def) => { const n = parseInt(interaction.fields.getTextInputValue(id), 10); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def; };
        const min = num('min', 1, 500, c.xpMin);
        const max = num('max', 1, 1000, c.xpMax);
        return set({
          'leveling.xpMin': Math.min(min, max), 'leveling.xpMax': Math.max(min, max),
          'leveling.cooldownSeconds': num('cd', 0, 3600, c.cooldownSeconds), 'leveling.voicePerMinute': num('voice', 0, 500, c.voicePerMinute),
        });
      }
    },
  },
};
