'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const ui = require('../../modules/core/ui');
const settings = require('../../modules/core/guildSettings');
const { ApplicationForm, ApplicationSubmission } = require('../../database/models');
const { shortId, chunk, ts } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

const formOpt = (o) => o.setName('form').setDescription('Formulier').setRequired(true).setAutocomplete(true);

module.exports = {
  data: new SlashCommandBuilder().setName('application').setDescription('Sollicitatiesysteem beheren.')
    .addSubcommand((s) => s.setName('create').setDescription('Nieuw sollicitatieformulier')
      .addStringOption((o) => o.setName('name').setDescription('Naam (bijv. Moderator)').setRequired(true).setMaxLength(60))
      .addStringOption((o) => o.setName('description').setDescription('Beschrijving').setMaxLength(300))
      .addRoleOption((o) => o.setName('role').setDescription('Rol die wordt gegeven bij goedkeuring'))
      .addChannelOption((o) => o.setName('log_channel').setDescription('Applicatielog voor dit formulier').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('question').setDescription('Vraag toevoegen (max 15)')
      .addStringOption(formOpt)
      .addStringOption((o) => o.setName('question').setDescription('Vraag').setRequired(true).setMaxLength(200)))
    .addSubcommand((s) => s.setName('remove-question').setDescription('Vraag verwijderen')
      .addStringOption(formOpt)
      .addIntegerOption((o) => o.setName('number').setDescription('Vraagnummer').setRequired(true).setMinValue(1)))
    .addSubcommand((s) => s.setName('view').setDescription('Formulier bekijken').addStringOption(formOpt))
    .addSubcommand((s) => s.setName('toggle').setDescription('Formulier openen/sluiten').addStringOption(formOpt))
    .addSubcommand((s) => s.setName('delete').setDescription('Formulier verwijderen').addStringOption(formOpt))
    .addSubcommand((s) => s.setName('logchannel').setDescription('Standaard applicatielog')
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('panel').setDescription('Plaats het sollicitatiebericht met knoppen')
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addStringOption((o) => o.setName('title').setDescription('Titel').setMaxLength(100))
      .addStringOption((o) => o.setName('text').setDescription('Tekst').setMaxLength(1500)))
    .addSubcommand((s) => s.setName('history').setDescription('Sollicitaties van een gebruiker')
      .addUserOption((o) => o.setName('user').setDescription('Gebruiker').setRequired(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  userPermissions: [PermissionFlagsBits.ManageGuild],
  async execute(interaction, { t }) {
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;
    const opt = interaction.options;
    const getForm = () => ApplicationForm.findOne({ guildId: gid, formId: opt.getString('form') });

    if (sub === 'create') {
      if (await ApplicationForm.countDocuments({ guildId: gid }) >= 25) return interaction.reply(ui.error(t('applications.errors.limit'), { ephemeral: true }));
      const form = await ApplicationForm.create({
        guildId: gid, formId: shortId(6), name: opt.getString('name'), description: opt.getString('description'),
        roleId: opt.getRole('role')?.id || null, logChannelId: opt.getChannel('log_channel')?.id || null,
      });
      return interaction.reply(ui.success(t('applications.created', { name: form.name })));
    }
    if (sub === 'logchannel') {
      await settings.update(gid, { $set: { 'applications.logChannelId': opt.getChannel('channel').id } });
      return interaction.reply(ui.success(t('applications.logchannel_set', { channel: `${opt.getChannel('channel')}` })));
    }
    if (sub === 'panel') {
      const forms = await ApplicationForm.find({ guildId: gid }).lean();
      if (!forms.length) return interaction.reply(ui.error(t('applications.errors.none'), { ephemeral: true }));
      const buttons = forms.slice(0, 25).map((f) => new ButtonBuilder().setCustomId(`app-apply:${f.formId}`).setLabel(f.name.slice(0, 80)).setStyle(ButtonStyle.Primary).setEmoji(ic('list')));
      const channel = opt.getChannel('channel');
      const msg = await channel.send(ui.msg({
        title: opt.getString('title') || t('applications.panel_title'),
        description: (opt.getString('text') || t('applications.panel_text')) + '\n\n' + forms.map((f) => `${ic('list')} **${f.name}**${f.open ? '' : ` (${t('applications.closed')})`}${f.description ? `\n${f.description}` : ''}`).join('\n\n'),
        thumbnail: interaction.guild.iconURL() || undefined,
        rows: chunk(buttons, 5).map((b) => new ActionRowBuilder().addComponents(b)),
      })).catch(() => null);
      if (!msg) return interaction.reply(ui.error(t('errors.bot_cant_send', { channel: `${channel}` }), { ephemeral: true }));
      return interaction.reply(ui.success(t('applications.panel_sent', { channel: `${channel}` }), { ephemeral: true }));
    }
    if (sub === 'history') {
      const user = opt.getUser('user');
      const subs = await ApplicationSubmission.find({ guildId: gid, userId: user.id }).sort({ createdAt: -1 }).limit(15).lean();
      return interaction.reply(ui.info(subs.map((s) => `• \`${s.formId}\` — ${t(`applications.status.${s.status}`)} • ${ts(s.createdAt)}`).join('\n') || t('common.none'), { ephemeral: true }));
    }

    const form = await getForm();
    if (!form) return interaction.reply(ui.error(t('applications.errors.not_found'), { ephemeral: true }));
    if (sub === 'question') {
      if (form.questions.length >= 15) return interaction.reply(ui.error(t('applications.errors.question_limit'), { ephemeral: true }));
      form.questions.push(opt.getString('question'));
      await form.save();
      return interaction.reply(ui.success(t('applications.question_added', { count: form.questions.length })));
    }
    if (sub === 'remove-question') {
      const n = opt.getInteger('number') - 1;
      if (!form.questions[n]) return interaction.reply(ui.error(t('applications.errors.question_missing'), { ephemeral: true }));
      form.questions.splice(n, 1);
      await form.save();
      return interaction.reply(ui.success(t('applications.question_removed')));
    }
    if (sub === 'toggle') {
      form.open = !form.open;
      await form.save();
      return interaction.reply(ui.success(t(form.open ? 'applications.opened' : 'applications.closed_now', { name: form.name })));
    }
    if (sub === 'delete') {
      await form.deleteOne();
      return interaction.reply(ui.success(t('applications.deleted', { name: form.name })));
    }
    return interaction.reply(ui.msg({
      title: `${ic('list')} ${form.name}`,
      description: form.description || undefined,
      fields: [
        { name: t('applications.questions'), value: form.questions.map((q, i) => `**${i + 1}.** ${q}`).join('\n') || t('common.none') },
        { name: t('common.status'), value: form.open ? t('applications.open') : t('applications.closed') },
        { name: t('common.role'), value: form.roleId ? `<@&${form.roleId}>` : '-' },
        { name: t('applications.log_channel'), value: form.logChannelId ? `<#${form.logChannelId}>` : t('applications.default_log') },
      ],
    }, { ephemeral: true }));
  },
  async autocomplete(interaction) {
    const q = interaction.options.getFocused().toLowerCase();
    const forms = await ApplicationForm.find({ guildId: interaction.guildId }).lean();
    return interaction.respond(forms.filter((f) => f.name.toLowerCase().includes(q)).slice(0, 25).map((f) => ({ name: f.name, value: f.formId })));
  },
};
