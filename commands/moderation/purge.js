'use strict';
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ui = require('../../modules/core/ui');
const logs = require('../../modules/logging/logger');

const TWO_WEEKS = 14 * 86400000 - 60000;

module.exports = {
  data: new SlashCommandBuilder().setName('purge').setDescription('Verwijder meerdere berichten tegelijk.')
    .addIntegerOption((o) => o.setName('amount').setDescription('Aantal berichten (1-1000)').setRequired(true).setMinValue(1).setMaxValue(1000))
    .addUserOption((o) => o.setName('user').setDescription('Alleen berichten van deze gebruiker'))
    .addStringOption((o) => o.setName('filter').setDescription('Extra filter').addChoices(
      { name: 'bots', value: 'bots' }, { name: 'humans', value: 'humans' }, { name: 'links', value: 'links' },
      { name: 'attachments', value: 'attachments' }, { name: 'embeds', value: 'embeds' },
    ))
    .addStringOption((o) => o.setName('contains').setDescription('Alleen berichten die deze tekst bevatten').setMaxLength(100))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  userPermissions: [PermissionFlagsBits.ManageMessages],
  botPermissions: [PermissionFlagsBits.ManageMessages, PermissionFlagsBits.ReadMessageHistory],
  cooldown: 5,
  async execute(interaction, { t }) {
    const amount = interaction.options.getInteger('amount');
    const user = interaction.options.getUser('user');
    const filter = interaction.options.getString('filter');
    const contains = interaction.options.getString('contains')?.toLowerCase();
    await interaction.deferReply(ui.EPHEMERAL);

    const match = (m) => {
      if (m.pinned || Date.now() - m.createdTimestamp > TWO_WEEKS) return false;
      if (user && m.author.id !== user.id) return false;
      if (filter === 'bots' && !m.author.bot) return false;
      if (filter === 'humans' && m.author.bot) return false;
      if (filter === 'links' && !/https?:\/\//i.test(m.content)) return false;
      if (filter === 'attachments' && !m.attachments.size) return false;
      if (filter === 'embeds' && !m.embeds.length) return false;
      if (contains && !m.content.toLowerCase().includes(contains)) return false;
      return true;
    };

    let deleted = 0;
    let before;
    let scanned = 0;
    // Discord bulk delete: max 100 per keer en alleen berichten jonger dan 14 dagen.
    while (deleted < amount && scanned < 5000) {
      const batch = await interaction.channel.messages.fetch({ limit: 100, before });
      if (!batch.size) break;
      scanned += batch.size;
      before = batch.last().id;
      const targets = [...batch.values()].filter(match).slice(0, amount - deleted);
      if (targets.length) {
        const res = await interaction.channel.bulkDelete(targets, true);
        deleted += res.size;
      }
      if (Date.now() - batch.last().createdTimestamp > TWO_WEEKS) break;
    }

    logs.send(interaction.guild, 'moderation', (lt) => ({
      title: lt('logs.purge.title'),
      description: lt('logs.purge.body', { count: deleted, channel: `${interaction.channel}`, user: `${interaction.user}` }),
    }), { kind: 'delete' });
    return interaction.editReply(ui.success(t('mod.purge.success', { count: deleted })));
  },
};
