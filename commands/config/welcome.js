'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ui = require('../../modules/core/ui');
const settings = require('../../modules/core/guildSettings');
const welcome = require('../../modules/welcome/welcome');

function kindGroup(g, kind) {
  return g.setName(kind).setDescription(kind === 'welcome' ? 'Welkomstberichten' : 'Vertrekberichten')
    .addSubcommand((s) => s.setName('set').setDescription('Kanaal en bericht instellen')
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addStringOption((o) => o.setName('message').setDescription('Bericht: {user} {user.name} {user.tag} {server} {memberCount} \\n').setMaxLength(1500)))
    .addSubcommand((s) => s.setName('disable').setDescription('Uitschakelen'))
    .addSubcommand((s) => s.setName('test').setDescription('Testbericht sturen'));
}

module.exports = {
  data: new SlashCommandBuilder().setName('greet').setDescription('Welkom-, leave- en autorole-instellingen.')
    .addSubcommandGroup((g) => kindGroup(g, 'welcome'))
    .addSubcommandGroup((g) => kindGroup(g, 'leave'))
    .addSubcommandGroup((g) => g.setName('autorole').setDescription('Automatische rollen bij joinen')
      .addSubcommand((s) => s.setName('toggle').setDescription('Rol toevoegen of verwijderen')
        .addRoleOption((o) => o.setName('role').setDescription('Rol').setRequired(true)))
      .addSubcommand((s) => s.setName('list').setDescription('Autoroles bekijken')))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  userPermissions: [PermissionFlagsBits.ManageGuild],
  async execute(interaction, { t }) {
    const group = interaction.options.getSubcommandGroup();
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;

    if (group === 'autorole') {
      const s = await settings.get(gid);
      if (sub === 'list') {
        return interaction.reply(ui.info(s.welcome.autoRoles.map((r) => `<@&${r}>`).join(' ') || t('common.none'), { ephemeral: true }));
      }
      const role = interaction.options.getRole('role');
      if (role.managed || role.id === gid) return interaction.reply(ui.error(t('config.greet.role_invalid'), { ephemeral: true }));
      if (role.position >= interaction.guild.members.me.roles.highest.position) return interaction.reply(ui.error(t('errors.role_too_high'), { ephemeral: true }));
      const has = s.welcome.autoRoles.includes(role.id);
      if (!has && s.welcome.autoRoles.length >= 10) return interaction.reply(ui.error(t('config.greet.role_limit'), { ephemeral: true }));
      await settings.update(gid, has ? { $pull: { 'welcome.autoRoles': role.id } } : { $addToSet: { 'welcome.autoRoles': role.id } });
      return interaction.reply(ui.success(t(has ? 'config.greet.role_removed' : 'config.greet.role_added', { role: `${role}` })));
    }

    if (sub === 'set') {
      const channel = interaction.options.getChannel('channel');
      if (!channel.permissionsFor(interaction.guild.members.me).has(PermissionFlagsBits.SendMessages)) return interaction.reply(ui.error(t('errors.bot_cant_send', { channel: `${channel}` }), { ephemeral: true }));
      const message = interaction.options.getString('message');
      await settings.update(gid, { $set: { [`${group}.enabled`]: true, [`${group}.channelId`]: channel.id, ...(message ? { [`${group}.message`]: message } : {}) } });
      return interaction.reply(ui.success(t('config.greet.set', { kind: t(`config.greet.${group}`), channel: `${channel}` })));
    }
    if (sub === 'disable') {
      await settings.update(gid, { $set: { [`${group}.enabled`]: false } });
      return interaction.reply(ui.success(t('config.greet.disabled', { kind: t(`config.greet.${group}`) })));
    }
    const s = await settings.get(gid);
    if (!s[group].channelId) return interaction.reply(ui.error(t('config.greet.not_set'), { ephemeral: true }));
    return interaction.reply(welcome.build(group, interaction.member, s));
  },
};
