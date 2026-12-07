'use strict';
// Knoppen, select menus en modals van het ticketsysteem.
const {
  ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, StringSelectMenuBuilder,
} = require('discord.js');
const { TicketPanel, Ticket } = require('../../database/models');
const tickets = require('./tickets');
const transcript = require('./transcript');
const ui = require('../core/ui');
const { shortId } = require('../core/utils');

// Tijdelijke opslag van het onderwerp tussen modal en prioriteitskeuze.
const pending = new Map();

function subjectModal(t, panelId, panelName) {
  return new ModalBuilder()
    .setCustomId(`tkt-modal:${panelId}`)
    .setTitle(t('tickets.modal.title', { panel: panelName }).slice(0, 45))
    .addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('subject').setLabel(t('tickets.modal.subject')).setStyle(TextInputStyle.Paragraph).setMaxLength(500).setRequired(true),
    ));
}

async function getTicketAndPanel(interaction) {
  const ticket = await Ticket.findOne({ channelId: interaction.channelId, open: true }).lean();
  if (!ticket) return {};
  const panel = await TicketPanel.findOne({ guildId: ticket.guildId, panelId: ticket.panelId }).lean();
  return { ticket, panel };
}

async function finishCreate(interaction, ctx, panelId, subject, priority) {
  await interaction.deferReply(ui.EPHEMERAL);
  const res = await tickets.create(interaction.guild, interaction.user, panelId, { subject, priority }, ctx.t);
  if (res.error) return interaction.editReply(ui.error(ctx.t(res.error, res.vars)));
  return interaction.editReply(ui.success(ctx.t('tickets.created', { channel: `${res.channel}` })));
}

module.exports = {
  components: {
    // Panel select menu
    'tkt-open': async (interaction, ctx) => {
      const panelId = interaction.values[0];
      const panel = await TicketPanel.findOne({ guildId: interaction.guildId, panelId }).lean();
      if (!panel) return interaction.reply(ui.error(ctx.t('tickets.errors.panel_missing'), { ephemeral: true }));
      return interaction.showModal(subjectModal(ctx.t, panelId, panel.name));
    },

    // Onderwerp ingevuld
    'tkt-modal': async (interaction, ctx, [panelId]) => {
      const subject = interaction.fields.getTextInputValue('subject');
      const panel = await TicketPanel.findOne({ guildId: interaction.guildId, panelId }).lean();
      if (!panel) return interaction.reply(ui.error(ctx.t('tickets.errors.panel_missing'), { ephemeral: true }));
      if (!panel.priorityEnabled) return finishCreate(interaction, ctx, panelId, subject);
      const key = shortId(10);
      pending.set(key, { panelId, subject, userId: interaction.user.id });
      setTimeout(() => pending.delete(key), 10 * 60 * 1000).unref();
      const menu = new StringSelectMenuBuilder()
        .setCustomId(`tkt-prio:${key}`)
        .setPlaceholder(ctx.t('tickets.priority.placeholder'))
        .addOptions(Object.entries(tickets.PRIORITIES).map(([k, e]) => ({ label: ctx.t(`tickets.priority.${k}`), description: ctx.t(`tickets.priority.${k}_desc`), value: k, emoji: e })));
      return interaction.reply(ui.msg({ description: ctx.t('tickets.priority.choose'), rows: [new ActionRowBuilder().addComponents(menu)] }, { ephemeral: true }));
    },

    // Prioriteit gekozen bij het aanmaken
    'tkt-prio': async (interaction, ctx, [key]) => {
      const p = pending.get(key);
      if (!p || p.userId !== interaction.user.id) return interaction.reply(ui.error(ctx.t('errors.expired'), { ephemeral: true }));
      pending.delete(key);
      await interaction.update(ui.msg({ description: ctx.t('tickets.creating') }, { ephemeral: true })).catch(() => {});
      const res = await tickets.create(interaction.guild, interaction.user, p.panelId, { subject: p.subject, priority: interaction.values[0] }, ctx.t);
      if (res.error) return interaction.editReply(ui.error(ctx.t(res.error, res.vars)));
      return interaction.editReply(ui.success(ctx.t('tickets.created', { channel: `${res.channel}` })));
    },

    // Sluiten -> modal met reden
    'tkt-close': async (interaction, ctx) => {
      const { ticket, panel } = await getTicketAndPanel(interaction);
      if (!ticket) return interaction.reply(ui.error(ctx.t('tickets.errors.not_ticket'), { ephemeral: true }));
      if (ticket.userId !== interaction.user.id && !tickets.isStaff(interaction.member, panel)) {
        return interaction.reply(ui.error(ctx.t('tickets.errors.no_permission'), { ephemeral: true }));
      }
      return interaction.showModal(new ModalBuilder().setCustomId('tkt-closemodal').setTitle(ctx.t('tickets.close_modal.title')).addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('reason').setLabel(ctx.t('common.reason')).setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500)),
      ));
    },

    'tkt-closemodal': async (interaction, ctx) => {
      const reason = interaction.fields.getTextInputValue('reason') || null;
      await interaction.reply(ui.info(ctx.t('tickets.generating')));
      const ok = await tickets.close(interaction.channel, interaction.user, reason, ctx.t);
      if (!ok) return interaction.editReply(ui.error(ctx.t('tickets.errors.not_ticket')));
    },

    'tkt-claim': async (interaction, ctx) => {
      const { ticket, panel } = await getTicketAndPanel(interaction);
      if (!ticket) return interaction.reply(ui.error(ctx.t('tickets.errors.not_ticket'), { ephemeral: true }));
      if (!tickets.isStaff(interaction.member, panel)) return interaction.reply(ui.error(ctx.t('tickets.errors.staff_only'), { ephemeral: true }));
      const res = await Ticket.findOneAndUpdate({ _id: ticket._id, claimedBy: null }, { claimedBy: interaction.user.id }, { new: true });
      if (!res) return interaction.reply(ui.warning(ctx.t('tickets.already_claimed', { user: `<@${ticket.claimedBy}>` }), { ephemeral: true }));
      return interaction.reply(ui.success(ctx.t('tickets.claimed', { user: `${interaction.user}` })));
    },

    'tkt-transcript': async (interaction, ctx) => {
      const { ticket, panel } = await getTicketAndPanel(interaction);
      if (!ticket) return interaction.reply(ui.error(ctx.t('tickets.errors.not_ticket'), { ephemeral: true }));
      if (!tickets.isStaff(interaction.member, panel)) return interaction.reply(ui.error(ctx.t('tickets.errors.staff_only'), { ephemeral: true }));
      await interaction.deferReply(ui.EPHEMERAL);
      const file = await transcript.generate(interaction.channel, ticket, ctx.t);
      return interaction.editReply(ui.payload(ui.container({ description: ctx.t('tickets.transcript.ready') }), { files: [file] }));
    },

    'tkt-setprio': async (interaction, ctx) => {
      const { ticket, panel } = await getTicketAndPanel(interaction);
      if (!ticket) return interaction.reply(ui.error(ctx.t('tickets.errors.not_ticket'), { ephemeral: true }));
      if (!tickets.isStaff(interaction.member, panel)) return interaction.reply(ui.error(ctx.t('tickets.errors.staff_only'), { ephemeral: true }));
      const priority = interaction.values[0];
      await Ticket.updateOne({ _id: ticket._id }, { priority });
      const user = await interaction.client.users.fetch(ticket.userId).catch(() => interaction.user);
      // Hernoemen is door Discord beperkt tot 2x per 10 min, dus niet op wachten.
      interaction.channel.setName(tickets.channelName({ number: ticket.number, priority }, user)).catch(() => {});
      return interaction.reply(ui.info(ctx.t('tickets.priority.changed', { priority: `${tickets.PRIORITIES[priority]} ${ctx.t(`tickets.priority.${priority}`)}`, user: `${interaction.user}` })));
    },
  },
};
