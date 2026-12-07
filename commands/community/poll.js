'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const { Poll } = require('../../database/models');
const polls = require('../../modules/polls/polls');
const { parseDuration } = require('../../modules/core/utils');

module.exports = {
  data: new SlashCommandBuilder().setName('poll').setDescription('Polls maken en beheren.')
    .addSubcommand((s) => s.setName('create').setDescription('Nieuwe poll')
      .addStringOption((o) => o.setName('question').setDescription('Vraag').setRequired(true).setMaxLength(200))
      .addStringOption((o) => o.setName('options').setDescription('Opties gescheiden door | (2-10), bijv. Ja | Nee | Misschien').setRequired(true).setMaxLength(800))
      .addStringOption((o) => o.setName('duration').setDescription('Duur, bijv. 30m, 1d (leeg = geen einde)'))
      .addBooleanOption((o) => o.setName('multiple').setDescription('Meerdere keuzes toestaan'))
      .addBooleanOption((o) => o.setName('anonymous').setDescription('Stemmers verbergen')))
    .addSubcommand((s) => s.setName('end').setDescription('Poll beëindigen')
      .addStringOption((o) => o.setName('message_id').setDescription('Bericht-ID van de poll').setRequired(true))),
  cooldown: 10,
  async execute(interaction, { t }) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'end') {
      const poll = await Poll.findOne({ guildId: interaction.guildId, messageId: interaction.options.getString('message_id').trim() });
      if (!poll) return interaction.reply(ui.error(t('polls.not_found'), { ephemeral: true }));
      if (poll.creatorId !== interaction.user.id && !interaction.memberPermissions.has(PermissionFlagsBits.ManageMessages)) {
        return interaction.reply(ui.error(t('errors.no_permission'), { ephemeral: true }));
      }
      await polls.end(interaction.client, poll);
      return interaction.reply(ui.success(t('polls.ended_now'), { ephemeral: true }));
    }
    const options = [...new Set(interaction.options.getString('options').split('|').map((o) => o.trim()).filter(Boolean))].map((o) => o.slice(0, 80));
    if (options.length < 2 || options.length > 10) return interaction.reply(ui.error(t('polls.invalid_options'), { ephemeral: true }));
    const durRaw = interaction.options.getString('duration');
    const dur = durRaw ? parseDuration(durRaw) : null;
    if (durRaw && (!dur || dur < 60000 || dur > 30 * 86400000)) return interaction.reply(ui.error(t('polls.invalid_duration'), { ephemeral: true }));

    const poll = await Poll.create({
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      creatorId: interaction.user.id,
      question: interaction.options.getString('question'),
      options: options.map((label) => ({ label, votes: [] })),
      multiple: interaction.options.getBoolean('multiple') ?? false,
      anonymous: interaction.options.getBoolean('anonymous') ?? false,
      endsAt: dur ? new Date(Date.now() + dur) : null,
    });
    const msg = await interaction.reply({ ...ui.payload(polls.render(t, poll)), withResponse: true });
    poll.messageId = msg.resource.message.id;
    await poll.save();
  },
};
