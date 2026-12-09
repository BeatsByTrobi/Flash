'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const ui = require('../../modules/core/ui');
const settings = require('../../modules/core/guildSettings');
const welcome = require('../../modules/welcome/welcome');

function kindGroup(g, kind) {
  return g.setName(kind).setDescription(kind === 'welcome' ? 'Welkomstberichten' : 'Vertrekberichten')
    .addSubcommand((s) => s.setName('set').setDescription('Kanaal en bericht instellen')
      .addChannelOption((o) => o.setName('channel').setDescription('Kanaal').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addStringOption((o) => o.setName('message').setDescription('Bericht: {user} {user.name} {user.tag} {server} {memberCount} \\n').setMaxLength(1500)))
    .addSubcommand((s) => s.setName('edit').setDescription('Titel, tekst, regels, voettekst en banner aanpassen'))
    .addSubcommand((s) => s.setName('color').setDescription('Kleur van de zijbalk')
      .addStringOption((o) => o.setName('hex').setDescription('Bijv. #FFC400 (leeg = standaard)').setMaxLength(7)))
    .addSubcommand((s) => s.setName('reset').setDescription('Opmaak terugzetten naar standaard'))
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
    if (sub === 'edit') {
      const s = await settings.get(gid);
      const c = s[group];
      const input = (id, label, style, value, max, placeholder) => {
        const i = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(false).setMaxLength(max);
        if (value) i.setValue(String(value).slice(0, max));
        if (placeholder) i.setPlaceholder(placeholder.slice(0, 100));
        return new ActionRowBuilder().addComponents(i);
      };
      return interaction.showModal(new ModalBuilder().setCustomId(`greetedit:${group}`).setTitle(t('config.greet.edit_title', { kind: t(`config.greet.${group}`) }).slice(0, 45)).addComponents(
        input('title', t('config.greet.f_title'), TextInputStyle.Short, c.title, 200, t(`welcome.title_${group}`, { server: interaction.guild.name })),
        input('message', t('config.greet.f_message'), TextInputStyle.Paragraph, c.message, 1500, t('config.greet.f_message_ph')),
        input('lines', t('config.greet.f_lines'), TextInputStyle.Paragraph, c.lines, 1500, t('config.greet.f_lines_ph')),
        input('footer', t('config.greet.f_footer'), TextInputStyle.Short, c.footer, 200, '{server} • play.example.com'),
        input('image', t('config.greet.f_image'), TextInputStyle.Short, c.imageUrl, 500, 'https://…/banner.png'),
      ));
    }
    if (sub === 'color') {
      const hex = interaction.options.getString('hex');
      if (hex && !/^#?[0-9a-f]{6}$/i.test(hex)) return interaction.reply(ui.error(t('leveling.bad_color'), { ephemeral: true }));
      await settings.update(gid, { $set: { [`${group}.color`]: hex ? `#${hex.replace('#', '').toUpperCase()}` : null } });
      return interaction.reply(ui.success(t('config.greet.saved')));
    }
    if (sub === 'reset') {
      await settings.update(gid, { $set: { [`${group}.title`]: null, [`${group}.message`]: null, [`${group}.lines`]: null, [`${group}.footer`]: null, [`${group}.imageUrl`]: null, [`${group}.color`]: null } });
      return interaction.reply(ui.success(t('config.greet.reset')));
    }
    if (sub === 'disable') {
      await settings.update(gid, { $set: { [`${group}.enabled`]: false } });
      return interaction.reply(ui.success(t('config.greet.disabled', { kind: t(`config.greet.${group}`) })));
    }
    const s = await settings.get(gid);
    if (!s[group].channelId) return interaction.reply(ui.error(t('config.greet.not_set'), { ephemeral: true }));
    return interaction.reply(welcome.build(group, interaction.member, s));
  },
  components: {
    // Opslaan uit de bewerk-modal en direct een voorbeeld laten zien.
    async greetedit(interaction, { t }, [kind]) {
      if (!['welcome', 'leave'].includes(kind) || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return;
      const v = (id) => interaction.fields.getTextInputValue(id).trim() || null;
      const image = v('image');
      if (image && !/^https:\/\/\S+$/i.test(image)) return interaction.reply(ui.error(t('config.greet.bad_image'), { ephemeral: true }));
      const s = await settings.update(interaction.guildId, { $set: {
        [`${kind}.title`]: v('title'), [`${kind}.message`]: v('message'), [`${kind}.lines`]: v('lines'),
        [`${kind}.footer`]: v('footer'), [`${kind}.imageUrl`]: image,
      } });
      const preview = welcome.build(kind, interaction.member, s);
      await interaction.reply({ ...preview, flags: preview.flags | (1 << 6) });
      return interaction.followUp(ui.success(t(s[kind].enabled ? 'config.greet.saved' : 'config.greet.saved_disabled'), { ephemeral: true }));
    },
  },
};
