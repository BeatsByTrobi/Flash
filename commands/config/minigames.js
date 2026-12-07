'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ui = require('../../modules/core/ui');
const settings = require('../../modules/core/guildSettings');
const minigames = require('../../modules/minigames');

const GAMES = ['counting', 'guessNumber', 'guessFlag', 'wordSnake'];
const choices = GAMES.map((g) => ({ name: g, value: g }));

module.exports = {
  data: new SlashCommandBuilder().setName('minigames').setDescription('Minigames per kanaal instellen.')
    .addSubcommand((s) => s.setName('setup').setDescription('Een minigame aan een kanaal koppelen')
      .addStringOption((o) => o.setName('game').setDescription('Minigame').setRequired(true).addChoices(...choices))
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('disable').setDescription('Een minigame uitschakelen')
      .addStringOption((o) => o.setName('game').setDescription('Minigame').setRequired(true).addChoices(...choices)))
    .addSubcommand((s) => s.setName('reset').setDescription('Stand van een minigame resetten')
      .addStringOption((o) => o.setName('game').setDescription('Minigame').setRequired(true).addChoices(...choices)))
    .addSubcommand((s) => s.setName('skip').setDescription('Huidige vlag/getal overslaan (onthult het antwoord)')
      .addStringOption((o) => o.setName('game').setDescription('Minigame').setRequired(true).addChoices({ name: 'guessNumber', value: 'guessNumber' }, { name: 'guessFlag', value: 'guessFlag' })))
    .addSubcommand((s) => s.setName('status').setDescription('Overzicht van alle minigames'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  userPermissions: [PermissionFlagsBits.ManageGuild],
  async execute(interaction, { t }) {
    const sub = interaction.options.getSubcommand();
    const game = interaction.options.getString('game');
    const gid = interaction.guildId;
    const name = (g) => t(`minigames.names.${g}`);

    if (sub === 'setup') {
      const channel = interaction.options.getChannel('channel');
      const need = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageMessages, PermissionFlagsBits.AddReactions, PermissionFlagsBits.ReadMessageHistory];
      if (!channel.permissionsFor(interaction.guild.members.me).has(need)) return interaction.reply(ui.error(t('config.minigames.bot_perms'), { ephemeral: true }));
      const s = await settings.get(gid);
      const taken = GAMES.find((g) => g !== game && s.minigames[g]?.channelId === channel.id);
      if (taken) return interaction.reply(ui.error(t('config.minigames.channel_taken', { game: name(taken) }), { ephemeral: true }));
      await settings.update(gid, { $set: { [`minigames.${game}.channelId`]: channel.id } });
      await interaction.reply(ui.success(t('config.minigames.set', { game: name(game), channel: `${channel}` })));
      await channel.send(ui.msg({ title: name(game), description: t(`minigames.rules.${game}`) })).catch(() => {});
      if (game === 'guessNumber') await minigames.startNumber(channel, gid, t);
      if (game === 'guessFlag') await minigames.startFlag(channel, gid, t);
      return;
    }
    if (sub === 'disable') {
      await settings.update(gid, { $set: { [`minigames.${game}.channelId`]: null } });
      return interaction.reply(ui.success(t('config.minigames.disabled', { game: name(game) })));
    }
    if (sub === 'reset') {
      const resets = {
        counting: { 'minigames.counting.current': 0, 'minigames.counting.lastUserId': null, 'minigames.counting.lastMessageId': null },
        guessNumber: { 'minigames.guessNumber.number': null, 'minigames.guessNumber.attempts': 0 },
        guessFlag: { 'minigames.guessFlag.code': null, 'minigames.guessFlag.attempts': 0 },
        wordSnake: { 'minigames.wordSnake.lastWord': null, 'minigames.wordSnake.lastUserId': null, 'minigames.wordSnake.used': [], 'minigames.wordSnake.count': 0 },
      };
      await settings.update(gid, { $set: resets[game] });
      return interaction.reply(ui.success(t('config.minigames.reset', { game: name(game) })));
    }
    if (sub === 'skip') {
      const s = await settings.get(gid);
      const ch = interaction.guild.channels.cache.get(s.minigames[game]?.channelId);
      if (!ch) return interaction.reply(ui.error(t('config.minigames.not_setup'), { ephemeral: true }));
      const answer = game === 'guessFlag' ? require('../../modules/minigames/flags').name(s.minigames.guessFlag.code || 'nl', t.lang) : s.minigames.guessNumber.number;
      await interaction.reply(ui.info(t('config.minigames.skipped', { answer })));
      if (game === 'guessFlag') await minigames.startFlag(ch, gid, t);
      else await minigames.startNumber(ch, gid, t);
      return;
    }
    const s = await settings.get(gid);
    const m = s.minigames;
    return interaction.reply(ui.msg({
      title: t('config.minigames.status_title'),
      fields: [
        { name: name('counting'), value: m.counting.channelId ? `<#${m.counting.channelId}> • ${t('config.minigames.current')}: **${m.counting.current}** • ${t('config.minigames.highscore')}: **${m.counting.highscore}**` : t('common.disabled') },
        { name: name('guessNumber'), value: m.guessNumber.channelId ? `<#${m.guessNumber.channelId}> • 1-${m.guessNumber.max}` : t('common.disabled') },
        { name: name('guessFlag'), value: m.guessFlag.channelId ? `<#${m.guessFlag.channelId}>` : t('common.disabled') },
        { name: name('wordSnake'), value: m.wordSnake.channelId ? `<#${m.wordSnake.channelId}> • ${t('config.minigames.words')}: **${m.wordSnake.count}**${m.wordSnake.lastWord ? ` • ${t('config.minigames.last_word')}: \`${m.wordSnake.lastWord}\`` : ''}` : t('common.disabled') },
      ],
    }));
  },
};
