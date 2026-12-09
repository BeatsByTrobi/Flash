'use strict';
// Suggesties en bugreports: inzending via modal, bericht met stemknoppen en staff-knoppen.
const {
  ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits,
} = require('discord.js');
const { Feedback } = require('../../database/models');
const settings = require('../core/guildSettings');
const i18n = require('../core/i18n');
const ui = require('../core/ui');
const { bar } = require('../core/utils');
const { ic } = require('../core/emojis');

const STATUSES = {
  suggestion: ['approved', 'denied', 'considered', 'implemented'],
  bug: ['confirmed', 'fixed', 'invalid', 'duplicate'],
};
const STATUS_COLOR = { open: 'info', approved: 'success', implemented: 'success', fixed: 'success', confirmed: 'warning', considered: 'warning', denied: 'error', invalid: 'error', duplicate: 'error' };

function modal(t, type) {
  const m = new ModalBuilder().setCustomId(`fb-modal:${type}`).setTitle(t(`feedback.${type}.modal_title`));
  m.addComponents(
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('title').setLabel(t('feedback.field_title')).setStyle(TextInputStyle.Short).setMaxLength(100).setRequired(true)),
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('content').setLabel(t(`feedback.${type}.field_content`)).setStyle(TextInputStyle.Paragraph).setMaxLength(1500).setRequired(true)),
  );
  if (type === 'bug') {
    m.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('extra').setLabel(t('feedback.bug.field_steps')).setStyle(TextInputStyle.Paragraph).setMaxLength(1000).setRequired(false)));
  }
  return m;
}

function render(t, fb, user) {
  const up = fb.upvotes.length;
  const down = fb.downvotes.length;
  const total = up + down;
  const rows = [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`fb-vote:up:${fb._id}`).setEmoji(ic('up')).setLabel(String(up)).setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`fb-vote:down:${fb._id}`).setEmoji(ic('down')).setLabel(String(down)).setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`fb-manage:${fb._id}`).setEmoji(ic('gear')).setLabel(t('feedback.manage')).setStyle(ButtonStyle.Secondary),
    ),
  ];
  return ui.container({
    title: `${fb.type === 'bug' ? ic('code') : ic('info')} ${t(`feedback.${fb.type}.title`, { number: fb.number })}: ${fb.title}`,
    thumbnail: user?.displayAvatarURL?.({ size: 128 }),
    description: fb.content,
    fields: [
      fb.extra ? { name: t('feedback.bug.field_steps'), value: fb.extra } : null,
      { name: t('feedback.votes'), value: `${ic('up')} ${up} • ${ic('down')} ${down}\n\`${bar(up, total || 1)}\` ${total ? Math.round((up / total) * 100) : 0}%` },
      { name: t('common.status'), value: t(`feedback.status.${fb.status}`) + (fb.reviewerId ? ` • <@${fb.reviewerId}>` : '') + (fb.reason ? `\n${t('common.reason')}: ${fb.reason}` : '') },
      { name: t('common.author'), value: `<@${fb.userId}>` },
    ],
    color: STATUS_COLOR[fb.status] || 'info',
    rows,
  });
}

async function updateMessage(guild, fb, t) {
  const ch = guild.channels.cache.get(fb.channelId);
  const msg = ch && await ch.messages.fetch(fb.messageId).catch(() => null);
  const user = await guild.client.users.fetch(fb.userId).catch(() => null);
  if (msg) await msg.edit({ components: [render(t, fb, user)] }).catch(() => {});
}

module.exports = {
  modal,
  components: {
    'fb-modal': async (interaction, ctx, [type]) => {
      const s = await settings.get(interaction.guildId);
      const channelId = type === 'bug' ? s.feedback.bugChannelId : s.feedback.suggestionChannelId;
      const channel = channelId && interaction.guild.channels.cache.get(channelId);
      if (!channel?.isTextBased()) return interaction.reply(ui.error(ctx.t(`feedback.${type}.not_setup`), { ephemeral: true }));
      const g = await settings.update(interaction.guildId, { $inc: { 'feedback.counter': 1 } });
      const fb = await Feedback.create({
        guildId: interaction.guildId,
        type,
        number: g.feedback.counter,
        userId: interaction.user.id,
        title: interaction.fields.getTextInputValue('title'),
        content: interaction.fields.getTextInputValue('content'),
        extra: type === 'bug' ? interaction.fields.getTextInputValue('extra') || null : null,
        channelId: channel.id,
      });
      const lt = i18n.bind(s.language || i18n.DEFAULT);
      const msg = await channel.send(ui.payload(render(lt, fb, interaction.user)));
      await Feedback.updateOne({ _id: fb._id }, { messageId: msg.id });
      if (channel.permissionsFor(interaction.guild.members.me).has(PermissionFlagsBits.CreatePublicThreads)) {
        msg.startThread({ name: `${fb.title}`.slice(0, 90) }).catch(() => {});
      }
      return interaction.reply(ui.success(ctx.t(`feedback.${type}.sent`, { number: fb.number, channel: `${channel}` }), { ephemeral: true }));
    },

    'fb-vote': async (interaction, ctx, [dir, id]) => {
      const fb = await Feedback.findOne({ _id: id, guildId: interaction.guildId }).catch(() => null);
      if (!fb) return interaction.reply(ui.error(ctx.t('errors.expired'), { ephemeral: true }));
      const uid = interaction.user.id;
      const [own, other] = dir === 'up' ? ['upvotes', 'downvotes'] : ['downvotes', 'upvotes'];
      // Toggle: nogmaals klikken haalt je stem weg.
      const update = fb[own].includes(uid) ? { $pull: { [own]: uid } } : { $addToSet: { [own]: uid }, $pull: { [other]: uid } };
      const fresh = await Feedback.findByIdAndUpdate(id, update, { new: true });
      const user = await interaction.client.users.fetch(fresh.userId).catch(() => null);
      return interaction.update({ components: [render(ctx.t, fresh, user)] });
    },

    'fb-manage': async (interaction, ctx, [id]) => {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageMessages)) return interaction.reply(ui.error(ctx.t('errors.no_permission'), { ephemeral: true }));
      const fb = await Feedback.findOne({ _id: id, guildId: interaction.guildId }).lean().catch(() => null);
      if (!fb) return interaction.reply(ui.error(ctx.t('errors.expired'), { ephemeral: true }));
      const row = new ActionRowBuilder().addComponents(STATUSES[fb.type].map((st) => new ButtonBuilder()
        .setCustomId(`fb-status:${st}:${id}`)
        .setLabel(ctx.t(`feedback.status.${st}`).replace(/^\S+\s/, '').slice(0, 80))
        .setStyle(['denied', 'invalid', 'duplicate'].includes(st) ? ButtonStyle.Danger : ['approved', 'implemented', 'fixed'].includes(st) ? ButtonStyle.Success : ButtonStyle.Secondary)));
      return interaction.reply(ui.msg({ description: ctx.t('feedback.choose_status'), rows: [row] }, { ephemeral: true }));
    },

    'fb-status': async (interaction, ctx, [status, id]) => {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageMessages)) return interaction.reply(ui.error(ctx.t('errors.no_permission'), { ephemeral: true }));
      return interaction.showModal(new ModalBuilder().setCustomId(`fb-decide:${status}:${id}`).setTitle(ctx.t('feedback.decide_title')).addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('reason').setLabel(ctx.t('common.reason')).setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500)),
      ));
    },

    'fb-decide': async (interaction, ctx, [status, id]) => {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageMessages)) return interaction.reply(ui.error(ctx.t('errors.no_permission'), { ephemeral: true }));
      const reason = interaction.fields.getTextInputValue('reason') || null;
      const fb = await Feedback.findOneAndUpdate({ _id: id, guildId: interaction.guildId }, { status, reason, reviewerId: interaction.user.id }, { new: true }).catch(() => null);
      if (!fb) return interaction.reply(ui.error(ctx.t('errors.expired'), { ephemeral: true }));
      const s = await settings.get(interaction.guildId);
      const lt = i18n.bind(s.language || i18n.DEFAULT);
      await updateMessage(interaction.guild, fb, lt);
      if (s.feedback.dmOnDecision) {
        const user = await interaction.client.users.fetch(fb.userId).catch(() => null);
        user?.send(ui.msg({
          title: lt(`feedback.${fb.type}.dm_title`, { number: fb.number, server: interaction.guild.name }),
          description: `**${fb.title}**\n${lt('common.status')}: ${lt(`feedback.status.${status}`)}${reason ? `\n${lt('common.reason')}: ${reason}` : ''}`,
          color: STATUS_COLOR[status],
        })).catch(() => {});
      }
      return interaction.reply(ui.success(ctx.t('feedback.updated', { status: ctx.t(`feedback.status.${status}`) }), { ephemeral: true }));
    },
  },
};
