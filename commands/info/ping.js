'use strict';
const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');

module.exports = {
  data: new SlashCommandBuilder().setName('ping').setDescription('Toont de latency van de bot.'),
  cooldown: 3,
  dmAllowed: true,
  async execute(interaction, { t }) {
    const start = Date.now();
    await interaction.deferReply();
    const rt = Date.now() - start;
    const mongoose = require('mongoose');
    const dbStart = Date.now();
    await mongoose.connection.db.admin().ping().catch(() => null);
    const db = Date.now() - dbStart;
    await interaction.editReply(ui.msg({
      title: '🏓 Pong!',
      fields: [
        { name: t('info.ping.ws'), value: `${interaction.client.ws.ping}ms` },
        { name: t('info.ping.roundtrip'), value: `${rt}ms` },
        { name: t('info.ping.database'), value: `${db}ms` },
        { name: t('info.shard'), value: `#${interaction.guild?.shardId ?? 0}` },
      ],
    }));
  },
};
