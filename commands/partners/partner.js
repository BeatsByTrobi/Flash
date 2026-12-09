'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const config = require('../../modules/core/config');
const partners = require('../../modules/partners/partners');
const { Partner } = require('../../database/models');
const { ts, parseDuration, formatDuration } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

const nameOpt = (o) => o.setName('name').setDescription('Naam van het partnerbericht').setRequired(true).setAutocomplete(true);

function contentModal(t, id, existing) {
  return new ModalBuilder().setCustomId(`partner-content:${id}`).setTitle(t('partners.modal_title')).addComponents(
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('content').setLabel(t('partners.modal_content')).setStyle(TextInputStyle.Paragraph).setMaxLength(3500).setRequired(true).setValue(existing?.content || '')),
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('image').setLabel(t('partners.modal_image')).setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(500).setValue(existing?.imageUrl || '')),
  );
}

module.exports = {
  data: new SlashCommandBuilder().setName('partner').setDescription('Automatische partner-/promotieberichten.')
    .addSubcommand((s) => s.setName('add').setDescription('Nieuw partnerbericht (tekst volgt in een venster)')
      .addStringOption((o) => o.setName('name').setDescription('Naam (bijv. de partnerserver)').setRequired(true).setMaxLength(60))
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addStringOption((o) => o.setName('interval').setDescription('Interval, bijv. 30m, 6h, 1d').setRequired(true))
      .addBooleanOption((o) => o.setName('delete_previous').setDescription('Vorig bericht verwijderen bij een nieuwe plaatsing')))
    .addSubcommand((s) => s.setName('edit').setDescription('Tekst aanpassen').addStringOption(nameOpt))
    .addSubcommand((s) => s.setName('interval').setDescription('Interval aanpassen').addStringOption(nameOpt)
      .addStringOption((o) => o.setName('interval').setDescription('Bijv. 2h').setRequired(true)))
    .addSubcommand((s) => s.setName('toggle').setDescription('Aan/uit zetten').addStringOption(nameOpt))
    .addSubcommand((s) => s.setName('send').setDescription('Nu direct plaatsen').addStringOption(nameOpt))
    .addSubcommand((s) => s.setName('remove').setDescription('Verwijderen').addStringOption(nameOpt))
    .addSubcommand((s) => s.setName('list').setDescription('Alle partnerberichten'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  userPermissions: [PermissionFlagsBits.ManageGuild],
  async execute(interaction, { t }) {
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;
    const min = (config.partners?.minIntervalMinutes || 30) * 60000;
    const parseInterval = (raw) => {
      const ms = parseDuration(raw);
      return ms && ms >= min && ms <= 30 * 86400000 ? Math.round(ms / 60000) : null;
    };

    if (sub === 'add') {
      if (await Partner.countDocuments({ guildId: gid }) >= (config.partners?.maxPerGuild || 10)) return interaction.reply(ui.error(t('partners.limit'), { ephemeral: true }));
      const minutes = parseInterval(interaction.options.getString('interval'));
      if (!minutes) return interaction.reply(ui.error(t('partners.invalid_interval', { min: formatDuration(min, t) }), { ephemeral: true }));
      const channel = interaction.options.getChannel('channel');
      if (!channel.permissionsFor(interaction.guild.members.me).has(PermissionFlagsBits.SendMessages)) return interaction.reply(ui.error(t('errors.bot_cant_send', { channel: `${channel}` }), { ephemeral: true }));
      const name = interaction.options.getString('name');
      if (await Partner.exists({ guildId: gid, name })) return interaction.reply(ui.error(t('partners.exists'), { ephemeral: true }));
      // Wordt pas actief na het invullen van de tekst.
      const p = await Partner.create({ guildId: gid, name, channelId: channel.id, content: '-', intervalMinutes: minutes, nextRunAt: new Date(Date.now() + minutes * 60000), enabled: false, deletePrevious: interaction.options.getBoolean('delete_previous') ?? false });
      return interaction.showModal(contentModal(t, p._id.toString()));
    }
    if (sub === 'list') {
      const list = await Partner.find({ guildId: gid }).sort({ name: 1 }).lean();
      return interaction.reply(ui.msg({
        title: t('partners.list_title'),
        description: list.map((p) => `${p.enabled ? ic('green') : ic('red')} **${p.name}** • <#${p.channelId}> • ${formatDuration(p.intervalMinutes * 60000, t)} • ${t('partners.next')}: ${p.enabled ? ts(p.nextRunAt) : '-'}`).join('\n') || t('common.none'),
      }, { ephemeral: true }));
    }
    const p = await Partner.findOne({ guildId: gid, name: interaction.options.getString('name') });
    if (!p) return interaction.reply(ui.error(t('partners.not_found'), { ephemeral: true }));
    if (sub === 'edit') return interaction.showModal(contentModal(t, p._id.toString(), p));
    if (sub === 'interval') {
      const minutes = parseInterval(interaction.options.getString('interval'));
      if (!minutes) return interaction.reply(ui.error(t('partners.invalid_interval', { min: formatDuration(min, t) }), { ephemeral: true }));
      p.intervalMinutes = minutes;
      p.nextRunAt = new Date(Date.now() + minutes * 60000);
      await p.save();
      return interaction.reply(ui.success(t('partners.updated', { name: p.name })));
    }
    if (sub === 'toggle') {
      p.enabled = !p.enabled;
      if (p.enabled) p.nextRunAt = new Date(Date.now() + 60000);
      await p.save();
      return interaction.reply(ui.success(t(p.enabled ? 'partners.enabled' : 'partners.disabled', { name: p.name })));
    }
    if (sub === 'send') {
      const id = await partners.post(interaction.client, p).catch(() => null);
      if (!id) return interaction.reply(ui.error(t('errors.bot_cant_send', { channel: `<#${p.channelId}>` }), { ephemeral: true }));
      p.lastMessageId = id;
      await p.save();
      return interaction.reply(ui.success(t('partners.sent', { channel: `<#${p.channelId}>` }), { ephemeral: true }));
    }
    await p.deleteOne();
    return interaction.reply(ui.success(t('partners.removed', { name: p.name })));
  },
  async autocomplete(interaction) {
    const q = interaction.options.getFocused().toLowerCase();
    const list = await Partner.find({ guildId: interaction.guildId }).lean();
    return interaction.respond(list.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 25).map((p) => ({ name: p.name, value: p.name })));
  },
  components: {
    'partner-content': async (interaction, { t }, [id]) => {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) return interaction.reply(ui.error(t('errors.no_permission'), { ephemeral: true }));
      const p = await Partner.findOne({ _id: id, guildId: interaction.guildId }).catch(() => null);
      if (!p) return interaction.reply(ui.error(t('partners.not_found'), { ephemeral: true }));
      const image = interaction.fields.getTextInputValue('image').trim();
      if (image && !/^https:\/\/\S+$/i.test(image)) return interaction.reply(ui.error(t('utility.embed.invalid_image'), { ephemeral: true }));
      const isNew = p.content === '-';
      p.content = interaction.fields.getTextInputValue('content');
      p.imageUrl = image || null;
      if (isNew) p.enabled = true;
      await p.save();
      // Voorbeeld tonen (ephemeral) en daarna een bevestiging.
      const preview = partners.build(t, p);
      await interaction.reply({ ...preview, flags: preview.flags | ui.EPHEMERAL.flags });
      return interaction.followUp(ui.success(t(isNew ? 'partners.created' : 'partners.updated', { name: p.name, time: ts(p.nextRunAt) }), { ephemeral: true }));
    },
  },
};
