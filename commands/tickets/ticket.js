'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ui = require('../../modules/core/ui');
const settings = require('../../modules/core/guildSettings');
const tickets = require('../../modules/tickets/tickets');
const { TicketPanel, Ticket } = require('../../database/models');
const { shortId } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

const panelOpt = (o) => o.setName('panel').setDescription('Panel').setRequired(true).setAutocomplete(true);

module.exports = {
  data: new SlashCommandBuilder().setName('ticket').setDescription('Ticketsysteem.')
    .addSubcommandGroup((g) => g.setName('panel').setDescription('Ticketpanels beheren')
      .addSubcommand((s) => s.setName('create').setDescription('Nieuw panel aanmaken')
        .addStringOption((o) => o.setName('name').setDescription('Naam (bijv. Support)').setRequired(true).setMaxLength(80))
        .addRoleOption((o) => o.setName('staff_role').setDescription('Rol met toegang tot deze tickets').setRequired(true))
        .addChannelOption((o) => o.setName('category').setDescription('Categorie voor ticketkanalen').addChannelTypes(ChannelType.GuildCategory))
        .addStringOption((o) => o.setName('description').setDescription('Korte beschrijving').setMaxLength(100))
        .addStringOption((o) => o.setName('emoji').setDescription('Emoji').setMaxLength(60))
        .addBooleanOption((o) => o.setName('busy_indicator').setDescription('Drukte-indicator tonen'))
        .addBooleanOption((o) => o.setName('priority').setDescription('Prioriteitssysteem gebruiken'))
        .addStringOption((o) => o.setName('welcome').setDescription('Welkomsttekst in het ticket').setMaxLength(1000)))
      .addSubcommand((s) => s.setName('edit').setDescription('Panel aanpassen')
        .addStringOption(panelOpt)
        .addStringOption((o) => o.setName('name').setDescription('Naam').setMaxLength(80))
        .addStringOption((o) => o.setName('description').setDescription('Beschrijving').setMaxLength(100))
        .addStringOption((o) => o.setName('emoji').setDescription('Emoji').setMaxLength(60))
        .addChannelOption((o) => o.setName('category').setDescription('Categorie').addChannelTypes(ChannelType.GuildCategory))
        .addRoleOption((o) => o.setName('staff_role').setDescription('Staffrol toevoegen/verwijderen (toggle)'))
        .addBooleanOption((o) => o.setName('busy_indicator').setDescription('Drukte-indicator'))
        .addBooleanOption((o) => o.setName('priority').setDescription('Prioriteitssysteem'))
        .addStringOption((o) => o.setName('welcome').setDescription('Welkomsttekst').setMaxLength(1000)))
      .addSubcommand((s) => s.setName('delete').setDescription('Panel verwijderen').addStringOption(panelOpt))
      .addSubcommand((s) => s.setName('list').setDescription('Alle panels bekijken')))
    .addSubcommand((s) => s.setName('send').setDescription('Plaats het ticketbericht (alle panels in één bericht)')
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
    .addSubcommand((s) => s.setName('logchannel').setDescription('Kanaal voor ticketlogs en transcripts')
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('close').setDescription('Sluit dit ticket')
      .addStringOption((o) => o.setName('reason').setDescription('Reden').setMaxLength(500)))
    .addSubcommand((s) => s.setName('add').setDescription('Gebruiker aan dit ticket toevoegen')
      .addUserOption((o) => o.setName('user').setDescription('Gebruiker').setRequired(true)))
    .addSubcommand((s) => s.setName('remove').setDescription('Gebruiker uit dit ticket verwijderen')
      .addUserOption((o) => o.setName('user').setDescription('Gebruiker').setRequired(true)))
    .addSubcommand((s) => s.setName('rename').setDescription('Ticket hernoemen')
      .addStringOption((o) => o.setName('name').setDescription('Nieuwe naam').setRequired(true).setMaxLength(90))),
  cooldown: 3,
  async execute(interaction, { t }) {
    const group = interaction.options.getSubcommandGroup(false);
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;
    const opt = interaction.options;
    const manage = interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild);
    const adminOnly = group === 'panel' || ['send', 'logchannel'].includes(sub);
    if (adminOnly && !manage) return interaction.reply(ui.error(t('errors.user_permissions', { perms: 'Manage Server' }), { ephemeral: true }));

    if (group === 'panel') {
      if (sub === 'create') {
        if (await TicketPanel.countDocuments({ guildId: gid }) >= 25) return interaction.reply(ui.error(t('tickets.errors.panel_limit'), { ephemeral: true }));
        const panel = await TicketPanel.create({
          guildId: gid,
          panelId: shortId(6),
          name: opt.getString('name'),
          description: opt.getString('description'),
          emoji: opt.getString('emoji'),
          categoryId: opt.getChannel('category')?.id || null,
          staffRoleIds: [opt.getRole('staff_role').id],
          showBusyness: opt.getBoolean('busy_indicator') ?? false,
          priorityEnabled: opt.getBoolean('priority') ?? false,
          welcomeMessage: opt.getString('welcome'),
        });
        tickets.refreshPanels(interaction.guild);
        return interaction.reply(ui.success(t('tickets.panel.created', { name: panel.name, id: panel.panelId })));
      }
      if (sub === 'edit') {
        const panel = await TicketPanel.findOne({ guildId: gid, panelId: opt.getString('panel') });
        if (!panel) return interaction.reply(ui.error(t('tickets.errors.panel_missing'), { ephemeral: true }));
        for (const [o, f] of [['name', 'name'], ['description', 'description'], ['emoji', 'emoji'], ['welcome', 'welcomeMessage']]) if (opt.getString(o) !== null) panel[f] = opt.getString(o);
        if (opt.getChannel('category')) panel.categoryId = opt.getChannel('category').id;
        if (opt.getBoolean('busy_indicator') !== null) panel.showBusyness = opt.getBoolean('busy_indicator');
        if (opt.getBoolean('priority') !== null) panel.priorityEnabled = opt.getBoolean('priority');
        const role = opt.getRole('staff_role');
        if (role) panel.staffRoleIds = panel.staffRoleIds.includes(role.id) ? panel.staffRoleIds.filter((r) => r !== role.id) : [...panel.staffRoleIds, role.id];
        await panel.save();
        tickets.refreshPanels(interaction.guild);
        return interaction.reply(ui.success(t('tickets.panel.updated', { name: panel.name })));
      }
      if (sub === 'delete') {
        const res = await TicketPanel.findOneAndDelete({ guildId: gid, panelId: opt.getString('panel') });
        if (!res) return interaction.reply(ui.error(t('tickets.errors.panel_missing'), { ephemeral: true }));
        tickets.refreshPanels(interaction.guild);
        return interaction.reply(ui.success(t('tickets.panel.deleted', { name: res.name })));
      }
      const panels = await TicketPanel.find({ guildId: gid }).lean();
      const lines = await Promise.all(panels.map(async (p) => `${p.emoji || ic('support')} **${p.name}** (\`${p.panelId}\`)\n-# ${t('tickets.panel.staff')}: ${p.staffRoleIds.map((r) => `<@&${r}>`).join(' ') || '-'} • ${t('tickets.panel.category')}: ${p.categoryId ? `<#${p.categoryId}>` : '-'} • ${t('tickets.panel.busy')}: ${p.showBusyness ? ic('tick') : ic('cross')} • ${t('tickets.priority.label')}: ${p.priorityEnabled ? ic('tick') : ic('cross')} • ${t('tickets.panel.open')}: ${await Ticket.countDocuments({ guildId: gid, panelId: p.panelId, open: true })}`));
      return interaction.reply(ui.msg({ title: t('tickets.panel.list_title'), description: lines.join('\n\n') || t('tickets.panel.none') }, { ephemeral: true }));
    }

    if (sub === 'send') {
      const channel = opt.getChannel('channel');
      const payload = await tickets.buildPanelMessage(interaction.guild, t);
      if (!payload) return interaction.reply(ui.error(t('tickets.panel.none'), { ephemeral: true }));
      const msg = await channel.send(payload).catch(() => null);
      if (!msg) return interaction.reply(ui.error(t('errors.bot_cant_send', { channel: `${channel}` }), { ephemeral: true }));
      await settings.update(gid, { $push: { 'tickets.panelMessages': { $each: [{ channelId: channel.id, messageId: msg.id }], $slice: -10 } } });
      return interaction.reply(ui.success(t('tickets.panel.sent', { channel: `${channel}` }), { ephemeral: true }));
    }
    if (sub === 'logchannel') {
      const channel = opt.getChannel('channel');
      await settings.update(gid, { $set: { 'tickets.logChannelId': channel.id } });
      return interaction.reply(ui.success(t('tickets.logchannel_set', { channel: `${channel}` })));
    }

    // Commands binnen een ticket
    const ticket = await Ticket.findOne({ channelId: interaction.channelId, open: true }).lean();
    if (!ticket) return interaction.reply(ui.error(t('tickets.errors.not_ticket'), { ephemeral: true }));
    const panel = await TicketPanel.findOne({ guildId: gid, panelId: ticket.panelId }).lean();
    const staff = tickets.isStaff(interaction.member, panel);

    if (sub === 'close') {
      if (!staff && ticket.userId !== interaction.user.id) return interaction.reply(ui.error(t('tickets.errors.no_permission'), { ephemeral: true }));
      await interaction.reply(ui.info(t('tickets.generating')));
      return tickets.close(interaction.channel, interaction.user, opt.getString('reason'), t);
    }
    if (!staff) return interaction.reply(ui.error(t('tickets.errors.staff_only'), { ephemeral: true }));
    if (sub === 'add' || sub === 'remove') {
      const user = opt.getUser('user');
      if (sub === 'add') await interaction.channel.permissionOverwrites.edit(user.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true });
      else await interaction.channel.permissionOverwrites.delete(user.id);
      return interaction.reply(ui.success(t(sub === 'add' ? 'tickets.user_added' : 'tickets.user_removed', { user: `${user}` })));
    }
    if (sub === 'rename') {
      const name = opt.getString('name').toLowerCase().replace(/[^a-z0-9-]/g, '-');
      interaction.channel.setName(name).catch(() => {});
      return interaction.reply(ui.success(t('tickets.renamed', { name })));
    }
  },
  async autocomplete(interaction) {
    const q = interaction.options.getFocused().toLowerCase();
    const panels = await TicketPanel.find({ guildId: interaction.guildId }).lean();
    return interaction.respond(panels.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 25).map((p) => ({ name: p.name, value: p.panelId })));
  },
};
