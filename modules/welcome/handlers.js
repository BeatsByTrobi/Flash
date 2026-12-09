'use strict';
// Bericht dat de bot stuurt als hij net aan een server is toegevoegd: korte uitleg,
// een handleiding in 3 stappen, een taalmenu en knoppen (uitnodigen, support, hulp).
const { ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits, PermissionsBitField, ChannelType } = require('discord.js');
const ui = require('../core/ui');
const i18n = require('../core/i18n');
const config = require('../core/config');
const settings = require('../core/guildSettings');
const logger = require('../core/logger');
const { ic } = require('../core/emojis');

const INVITE_PERMS = new PermissionsBitField([
  'ViewChannel', 'SendMessages', 'SendMessagesInThreads', 'CreatePublicThreads', 'ManageThreads', 'EmbedLinks', 'AttachFiles',
  'ReadMessageHistory', 'AddReactions', 'UseExternalEmojis', 'ManageMessages', 'ManageChannels', 'ManageRoles', 'ManageNicknames',
  'KickMembers', 'BanMembers', 'ModerateMembers', 'ViewAuditLog', 'Connect', 'Speak', 'ManageWebhooks', 'ManageGuildExpressions',
]).bitfield;

function inviteUrl(clientId = config.clientId) {
  return `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=${INVITE_PERMS}&scope=bot%20applications.commands`;
}

/** Discord-taal van de server -> onze taalcode (valt terug op de standaard). */
function guessLanguage(guild) {
  const loc = String(guild.preferredLocale || '');
  for (const l of i18n.available()) if (l.discordLocales.includes(loc) || loc.startsWith(l.code)) return l.code;
  return i18n.DEFAULT;
}

function build(t, client, guild) {
  const id = (name) => client.application?.commands.cache.find((c) => c.name === name)?.id;
  // Paden zoals gebruikers ze typen (categorie + subcommand).
  const cmd = (path) => { const i = id(path.split(' ')[0]); return i ? `</${path}:${i}>` : `\`/${path}\``; };
  const langs = i18n.available();
  const rows = [
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('join:lang').setPlaceholder(t('join.language_placeholder'))
      .addOptions(langs.slice(0, 25).map((l) => ({ label: l.name, value: l.code, emoji: ic('language'), default: l.code === t.lang })))),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(inviteUrl(client.user.id)).setLabel(t('join.invite')).setEmoji(ic('plus')),
      ...(config.supportServer && /^https:\/\//.test(config.supportServer)
        ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(config.supportServer).setLabel(t('join.support')).setEmoji(ic('support'))] : []),
      new ButtonBuilder().setCustomId('join:guide').setStyle(ButtonStyle.Secondary).setLabel(t('join.more')).setEmoji(ic('book')),
    ),
  ];
  return ui.container({
    title: t('join.title', { bot: client.user.username }),
    icon: 'bolt',
    subtitle: t('join.subtitle', { server: guild.name }),
    thumbnail: client.user.displayAvatarURL({ size: 256 }),
    description: [
      t('join.intro', { bot: client.user.username }),
      '',
      `### ${ic('rocket')} ${t('join.guide_title')}`,
      `> **1.** ${ic('language')} ${t('join.step1')}`,
      `> **2.** ${ic('gear')} ${t('join.step2', { automod: cmd('config automod setup'), leveling: cmd('level setup'), welcome: cmd('config welcome set') })}`,
      `> **3.** ${ic('info')} ${t('join.step3', { help: cmd('help') })}`,
    ].join('\n'),
    fields: [
      { name: t('join.f_mod'), value: t('join.v_mod'), icon: 'shield', inline: true },
      { name: t('join.f_level'), value: t('join.v_level'), icon: 'level', inline: true },
      { name: t('join.f_radio'), value: t('join.v_radio'), icon: 'radio', inline: true },
      { name: t('join.f_community'), value: t('join.v_community'), icon: 'users', inline: true },
      { name: t('join.f_fun'), value: t('join.v_fun'), icon: 'game', inline: true },
      { name: t('join.f_search'), value: t('join.v_search'), icon: 'search', inline: true },
    ],
    rows,
    footer: t('join.footer'),
  });
}

/** Het beste kanaal om de eerste boodschap in te zetten. */
function pickChannel(guild) {
  const me = guild.members.me;
  const can = (c) => c?.isTextBased() && c.type !== ChannelType.GuildVoice && c.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]);
  if (can(guild.systemChannel)) return guild.systemChannel;
  const text = guild.channels.cache.filter((c) => c.type === ChannelType.GuildText && can(c)).sort((a, b) => a.rawPosition - b.rawPosition);
  return text.find((c) => /general|algemeen|chat|lobby|welcome|welkom/i.test(c.name)) || text.first() || null;
}

async function onGuildJoin(client, guild) {
  const s = await settings.get(guild.id);
  if (s.joinMessageSent) return;
  let lang = s.language;
  if (!lang) {
    lang = guessLanguage(guild);
    await settings.update(guild.id, { $set: { language: lang } }).catch(() => {});
  }
  const channel = pickChannel(guild);
  if (!channel) return;
  try {
    await channel.send(ui.payload(build(i18n.bind(lang), client, guild)));
    await settings.update(guild.id, { $set: { joinMessageSent: true } });
  } catch (e) {
    logger.debug(`Welkomstbericht in ${guild.id} mislukt: ${e.message}`);
  }
}

module.exports = {
  build, onGuildJoin, inviteUrl, guessLanguage,
  components: {
    async join(interaction, ctx, [action]) {
      if (action === 'guide') {
        const t = ctx.t;
        return interaction.reply(ui.msg({
          title: t('join.guide_full_title'),
          icon: 'book',
          description: t.raw('join.guide_full').map((line) => i18n.format(line)).join('\n'),
        }, { ephemeral: true }));
      }
      if (action === 'lang') {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
          return interaction.reply(ui.error(ctx.t('errors.user_permissions', { perms: 'Manage Server' }), { ephemeral: true }));
        }
        const lang = interaction.values[0];
        await settings.update(interaction.guildId, { $set: { language: lang } });
        const t = i18n.bind(lang);
        await interaction.update(ui.payload(build(t, interaction.client, interaction.guild)));
        return interaction.followUp(ui.success(t('config.language.set', { language: i18n.available().find((l) => l.code === lang)?.name || lang }), { ephemeral: true }));
      }
    },
  },
};
