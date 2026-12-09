'use strict';
// Ticketsysteem: meerdere panels per server in één bericht met select menu,
// optionele prioriteit, optionele drukte-indicator en HTML-transcripts.
const {
  ChannelType, PermissionFlagsBits, StringSelectMenuBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const { TicketPanel, Ticket } = require('../../database/models');
const settings = require('../core/guildSettings');
const i18n = require('../core/i18n');
const ui = require('../core/ui');
const config = require('../core/config');
const logger = require('../core/logger');
const logs = require('../logging/logger');
const transcript = require('./transcript');
const { ts } = require('../core/utils');
const { ic } = require('../core/emojis');

// Prioriteit -> icoon-sleutel. PRIORITIES geeft (lazy) het icoontje; in kanaalnamen kunnen
// geen eigen emoji's, daar gebruiken we de gewone emoji (PRIORITY_PLAIN).
const PRIORITY_KEYS = { low: 'green', medium: 'yellow', high: 'red', urgent: 'warn' };
const PRIORITIES = new Proxy(PRIORITY_KEYS, { get: (o, k) => (o[k] ? ic(o[k]) : undefined) });
const PRIORITY_PLAIN = { low: '🟢', medium: '🟡', high: '🔴', urgent: '⚠️' };

async function openCount(guildId, panelId) {
  return Ticket.countDocuments({ guildId, panelId, open: true });
}

/** 0 = rustig, 1 = normaal, 2 = druk, 3 = zeer druk */
function busyLevel(count) {
  const [a, b, c] = config.tickets?.busyThresholds || [3, 7, 12];
  return count >= c ? 3 : count >= b ? 2 : count >= a ? 1 : 0;
}

async function buildPanelMessage(guild, t) {
  const panels = await TicketPanel.find({ guildId: guild.id }).sort({ createdAt: 1 }).lean();
  if (!panels.length) return null;
  const lines = [];
  for (const p of panels) {
    let line = `${p.emoji || ic('support')} **${p.name}**${p.description ? `\n${p.description}` : ''}`;
    if (p.showBusyness) {
      const level = busyLevel(await openCount(guild.id, p.panelId));
      line += `\n-# ${t(`tickets.busy.${level}`)}`;
    }
    lines.push(line);
  }
  const menu = new StringSelectMenuBuilder()
    .setCustomId('tkt-open')
    .setPlaceholder(t('tickets.panel.placeholder'))
    .addOptions(panels.slice(0, 25).map((p) => {
      const o = { label: p.name.slice(0, 100), value: p.panelId, description: (p.description || t('tickets.panel.option_desc')).slice(0, 100) };
      if (p.emoji) o.emoji = p.emoji;
      return o;
    }));
  return ui.payload(ui.container({
    title: t('tickets.panel.title'),
    description: `${t('tickets.panel.description')}\n\n${lines.join('\n\n')}`,
    thumbnail: guild.iconURL() || undefined,
    rows: [new ActionRowBuilder().addComponents(menu)],
    footer: guild.name,
  }));
}

// Panels bijwerken (drukte-indicator), gedebounced per server.
const refreshTimers = new Map();
function refreshPanels(guild) {
  clearTimeout(refreshTimers.get(guild.id));
  refreshTimers.set(guild.id, setTimeout(async () => {
    refreshTimers.delete(guild.id);
    try {
      const s = await settings.get(guild.id);
      const t = i18n.bind(s.language || i18n.DEFAULT);
      const payload = await buildPanelMessage(guild, t);
      const keep = [];
      for (const ref of s.tickets.panelMessages || []) {
        const ch = guild.channels.cache.get(ref.channelId);
        const msg = ch && await ch.messages.fetch(ref.messageId).catch(() => null);
        if (!msg) continue;
        keep.push(ref);
        if (payload) await msg.edit({ components: payload.components }).catch(() => {});
      }
      if (keep.length !== (s.tickets.panelMessages || []).length) await settings.update(guild.id, { $set: { 'tickets.panelMessages': keep } });
    } catch (e) {
      logger.debug('Panel-refresh mislukt:', e.message);
    }
  }, 3000));
}

function isStaff(member, panel) {
  return member.permissions.has(PermissionFlagsBits.ManageChannels) || panel?.staffRoleIds?.some((r) => member.roles.cache.has(r));
}

function controlRow(t, priorityEnabled) {
  const rows = [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('tkt-close').setLabel(t('tickets.buttons.close')).setEmoji(ic('lock')).setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('tkt-claim').setLabel(t('tickets.buttons.claim')).setEmoji(ic('user')).setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('tkt-transcript').setLabel(t('tickets.buttons.transcript')).setEmoji(ic('scroll')).setStyle(ButtonStyle.Secondary),
  )];
  if (priorityEnabled) {
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
      .setCustomId('tkt-setprio')
      .setPlaceholder(t('tickets.priority.placeholder'))
      .addOptions(Object.entries(PRIORITIES).map(([k, e]) => ({ label: t(`tickets.priority.${k}`), value: k, emoji: e })))));
  }
  return rows;
}

function channelName(ticket, user) {
  const base = `ticket-${String(ticket.number).padStart(4, '0')}-${user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 90);
  return ticket.priority ? `${PRIORITY_PLAIN[ticket.priority] || ''}${base}` : base;
}

/** Maakt een ticketkanaal aan. Retourneert { channel } of { error: localeKey }. */
async function create(guild, user, panelId, { subject, priority } = {}, t) {
  const panel = await TicketPanel.findOne({ guildId: guild.id, panelId }).lean();
  if (!panel) return { error: 'tickets.errors.panel_missing' };

  const max = config.tickets?.maxOpenPerUser || 1;
  const open = await Ticket.find({ guildId: guild.id, userId: user.id, panelId, open: true }).lean();
  // Opruimen: tickets waarvan het kanaal handmatig verwijderd is.
  const stillOpen = open.filter((tk) => guild.channels.cache.has(tk.channelId));
  if (stillOpen.length !== open.length) {
    await Ticket.updateMany({ _id: { $in: open.filter((tk) => !guild.channels.cache.has(tk.channelId)).map((tk) => tk._id) } }, { open: false, closedAt: new Date() });
  }
  if (stillOpen.length >= max) return { error: 'tickets.errors.already_open', vars: { channel: `<#${stillOpen[0].channelId}>` } };

  const me = guild.members.me;
  if (!me.permissions.has([PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles])) return { error: 'tickets.errors.bot_perms' };

  const s = await settings.update(guild.id, { $inc: { 'tickets.counter': 1 } });
  const number = s.tickets.counter;
  const category = panel.categoryId && guild.channels.cache.get(panel.categoryId)?.type === ChannelType.GuildCategory ? panel.categoryId : null;
  const allow = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks];

  const channel = await guild.channels.create({
    name: channelName({ number, priority }, user),
    type: ChannelType.GuildText,
    parent: category,
    topic: t('tickets.topic', { user: user.tag, panel: panel.name, subject: subject || '-' }).slice(0, 1024),
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: user.id, allow },
      { id: me.id, allow: [...allow, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageMessages] },
      ...panel.staffRoleIds.filter((r) => guild.roles.cache.has(r)).map((r) => ({ id: r, allow: [...allow, PermissionFlagsBits.ManageMessages] })),
    ],
  });

  const ticket = await Ticket.create({ guildId: guild.id, channelId: channel.id, userId: user.id, panelId, number, subject: subject || null, priority: priority || null });

  const staffPing = panel.staffRoleIds.filter((r) => guild.roles.cache.has(r)).map((r) => `<@&${r}>`).join(' ');
  await channel.send(ui.payload(ui.container({
    title: t('tickets.opened.title', { number, panel: panel.name }),
    description: (panel.welcomeMessage || t('tickets.opened.description', { user: `${user}` })) + (staffPing ? `\n\n${staffPing}` : ''),
    fields: [
      { name: t('tickets.subject'), value: subject || t('common.none') },
      priority ? { name: t('tickets.priority.label'), value: `${PRIORITIES[priority]} ${t(`tickets.priority.${priority}`)}` } : null,
    ],
    rows: controlRow(t, panel.priorityEnabled),
    footer: t('tickets.opened.footer'),
  }), { allowedMentions: { users: [user.id], roles: panel.staffRoleIds } }));

  logs.send(guild, 'tickets', (lt) => ({
    title: lt('logs.ticket_open.title', { number }),
    fields: [
      { name: lt('common.user'), value: `${user} (\`${user.id}\`)` },
      { name: lt('tickets.panel.label'), value: panel.name },
      { name: lt('common.channel'), value: `${channel}` },
      priority ? { name: lt('tickets.priority.label'), value: lt(`tickets.priority.${priority}`) } : null,
    ],
  }), { kind: 'create' });

  refreshPanels(guild);
  return { channel, ticket };
}

/** Sluit een ticket: transcript maken, loggen, DM sturen en kanaal verwijderen. */
async function close(channel, closer, reason, t) {
  const ticket = await Ticket.findOneAndUpdate(
    { channelId: channel.id, open: true },
    { open: false, closedBy: closer.id, closeReason: reason || null, closedAt: new Date() },
    { new: true },
  );
  if (!ticket) return false;
  const guild = channel.guild;
  const s = await settings.get(guild.id);
  const file = await transcript.generate(channel, ticket, t);

  const summary = ui.container({
    title: t('logs.ticket_close.title', { number: ticket.number }),
    fields: [
      { name: t('common.user'), value: `<@${ticket.userId}> (\`${ticket.userId}\`)` },
      { name: t('tickets.closed_by'), value: `${closer}` },
      { name: t('common.reason'), value: reason || t('common.no_reason') },
      ticket.claimedBy ? { name: t('tickets.claimed_by'), value: `<@${ticket.claimedBy}>` } : null,
      { name: t('tickets.opened_at'), value: ts(ticket.createdAt, 'f') },
    ],
    color: 'error',
  });

  // Transcript naar het ticket-logkanaal (of anders het algemene ticket-logtype).
  const logChannel = s.tickets.logChannelId && guild.channels.cache.get(s.tickets.logChannelId);
  if (logChannel?.isTextBased()) {
    await logChannel.send(ui.payload(summary, { files: [file] })).catch((e) => logger.debug('Transcript log mislukt:', e.message));
  } else {
    logs.send(guild, 'tickets', () => ({
      title: t('logs.ticket_close.title', { number: ticket.number }),
      description: `<@${ticket.userId}> • ${closer} • ${reason || t('common.no_reason')}`,
    }), { kind: 'delete', files: [file] });
  }

  // Transcript per DM naar de aanmaker.
  const user = await guild.client.users.fetch(ticket.userId).catch(() => null);
  if (user) {
    const dmFile = await transcript.generate(channel, ticket, t).catch(() => null);
    await user.send(ui.payload(ui.container({
      title: t('tickets.dm.title', { number: ticket.number, server: guild.name }),
      description: t('tickets.dm.body', { reason: reason || t('common.no_reason') }),
      color: 'info',
    }), { files: dmFile ? [dmFile] : [] })).catch(() => {});
  }

  await channel.send(ui.warning(t('tickets.closing'))).catch(() => {});
  setTimeout(() => channel.delete(`Ticket #${ticket.number} gesloten`).catch(() => {}), 5000).unref();
  refreshPanels(guild);
  return true;
}

module.exports = { PRIORITIES, buildPanelMessage, refreshPanels, create, close, isStaff, channelName, controlRow, busyLevel };
