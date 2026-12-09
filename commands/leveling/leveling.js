'use strict';
const { SlashCommandBuilder, PermissionFlagsBits, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const ui = require('../../modules/core/ui');
const settings = require('../../modules/core/guildSettings');
const { Level } = require('../../database/models');
const leveling = require('../../modules/leveling/leveling');
const { panel } = require('../../modules/leveling/handlers');

module.exports = {
  data: new SlashCommandBuilder().setName('leveling').setDescription('Stel het level-systeem in.')
    .addSubcommand((s) => s.setName('setup').setDescription('Alles instellen met één paneel'))
    .addSubcommandGroup((g) => g.setName('reward').setDescription('Beloningsrollen per level')
      .addSubcommand((s) => s.setName('add').setDescription('Rol geven vanaf een level')
        .addIntegerOption((o) => o.setName('level').setDescription('Level').setRequired(true).setMinValue(1).setMaxValue(500))
        .addRoleOption((o) => o.setName('role').setDescription('Rol').setRequired(true)))
      .addSubcommand((s) => s.setName('remove').setDescription('Beloning verwijderen')
        .addRoleOption((o) => o.setName('role').setDescription('Rol').setRequired(true)))
      .addSubcommand((s) => s.setName('sync').setDescription('Rollen van een lid gelijktrekken met zijn level')
        .addUserOption((o) => o.setName('user').setDescription('Lid').setRequired(true))))
    .addSubcommand((s) => s.setName('multiplier').setDescription('XP-multiplier voor een rol (1 = uit)')
      .addRoleOption((o) => o.setName('role').setDescription('Rol').setRequired(true))
      .addNumberOption((o) => o.setName('multiplier').setDescription('Bijv. 1.5 of 2').setRequired(true).setMinValue(1).setMaxValue(10)))
    .addSubcommandGroup((g) => g.setName('xp').setDescription('XP van een lid aanpassen')
      .addSubcommand((s) => s.setName('add').setDescription('XP geven of afnemen')
        .addUserOption((o) => o.setName('user').setDescription('Lid').setRequired(true))
        .addIntegerOption((o) => o.setName('amount').setDescription('Hoeveelheid (negatief = afnemen)').setRequired(true).setMinValue(-1000000).setMaxValue(1000000)))
      .addSubcommand((s) => s.setName('set-level').setDescription('Level direct instellen')
        .addUserOption((o) => o.setName('user').setDescription('Lid').setRequired(true))
        .addIntegerOption((o) => o.setName('level').setDescription('Level').setRequired(true).setMinValue(0).setMaxValue(500)))
      .addSubcommand((s) => s.setName('reset').setDescription('Eén lid of de hele server resetten')
        .addUserOption((o) => o.setName('user').setDescription('Lid (leeg = hele server)'))))
    .addSubcommand((s) => s.setName('card-color').setDescription('Kleur van de rank-kaart')
      .addStringOption((o) => o.setName('hex').setDescription('Bijv. #FFC400 (leeg = standaard)').setMaxLength(7)))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  userPermissions: [PermissionFlagsBits.ManageGuild],
  async execute(interaction, { t }) {
    const group = interaction.options.getSubcommandGroup(false);
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;
    const opt = interaction.options;

    if (!group && sub === 'setup') return interaction.reply(ui.payload(panel(t, await settings.get(gid)), { ephemeral: true }));

    if (group === 'reward') {
      if (sub === 'sync') {
        const member = opt.getMember('user');
        if (!member) return interaction.reply(ui.error(t('errors.member_not_found'), { ephemeral: true }));
        const doc = await Level.findOne({ guildId: gid, userId: member.id }).lean();
        await leveling.syncRewards(member, leveling.progress(doc?.xp || 0).level, await settings.get(gid));
        return interaction.reply(ui.success(t('leveling.synced', { user: `${member}` }), { ephemeral: true }));
      }
      const role = opt.getRole('role');
      if (sub === 'remove') {
        await settings.update(gid, { $pull: { 'leveling.rewards': { roleId: role.id } } });
        return interaction.reply(ui.success(t('leveling.reward_removed', { role: `${role}` })));
      }
      if (role.managed || role.id === gid) return interaction.reply(ui.error(t('config.greet.role_invalid'), { ephemeral: true }));
      if (role.position >= interaction.guild.members.me.roles.highest.position) return interaction.reply(ui.error(t('errors.role_too_high'), { ephemeral: true }));
      const s = await settings.get(gid);
      if (s.leveling.rewards.length >= 50 && !s.leveling.rewards.some((r) => r.roleId === role.id)) return interaction.reply(ui.error(t('leveling.reward_limit'), { ephemeral: true }));
      const level = opt.getInteger('level');
      await settings.update(gid, { $pull: { 'leveling.rewards': { roleId: role.id } } });
      await settings.update(gid, { $push: { 'leveling.rewards': { level, roleId: role.id } } });
      return interaction.reply(ui.success(t('leveling.reward_added', { role: `${role}`, level })));
    }

    if (sub === 'multiplier') {
      const role = opt.getRole('role');
      const m = Math.round(opt.getNumber('multiplier') * 100) / 100;
      await settings.update(gid, { $pull: { 'leveling.multipliers': { roleId: role.id } } });
      if (m > 1) await settings.update(gid, { $push: { 'leveling.multipliers': { roleId: role.id, multiplier: m } } });
      return interaction.reply(ui.success(m > 1 ? t('leveling.multiplier_set', { role: `${role}`, m }) : t('leveling.multiplier_removed', { role: `${role}` })));
    }

    if (sub === 'card-color') {
      const hex = opt.getString('hex');
      if (hex && !/^#?[0-9a-f]{6}$/i.test(hex)) return interaction.reply(ui.error(t('leveling.bad_color'), { ephemeral: true }));
      await settings.update(gid, { $set: { 'leveling.cardColor': hex ? `#${hex.replace('#', '').toUpperCase()}` : null } });
      return interaction.reply(ui.success(t('leveling.color_set', { color: hex ? `#${hex.replace('#', '').toUpperCase()}` : t('leveling.default') })));
    }

    // xp-groep
    const user = opt.getUser('user');
    if (sub === 'reset' && !user) {
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`lvlreset:${interaction.user.id}`).setStyle(ButtonStyle.Danger).setLabel(t('leveling.reset_confirm')).setEmoji(ui.ic('warn')),
      );
      return interaction.reply(ui.payload(ui.container({ title: t('leveling.reset_title'), icon: 'warn', description: t('leveling.reset_warning'), color: 'error', rows: [row] }), { ephemeral: true }));
    }
    if (user.bot) return interaction.reply(ui.error(t('leveling.no_bots'), { ephemeral: true }));
    const member = opt.getMember('user');
    const s = await settings.get(gid);
    if (sub === 'reset') {
      await Level.deleteOne({ guildId: gid, userId: user.id });
      if (member) await leveling.syncRewards(member, 0, s);
      return interaction.reply(ui.success(t('leveling.reset_user', { user: `${user}` })));
    }
    const doc = await Level.findOne({ guildId: gid, userId: user.id }).lean();
    const newXp = sub === 'set-level' ? leveling.xpForLevel(opt.getInteger('level')) : Math.max(0, (doc?.xp || 0) + opt.getInteger('amount'));
    const p = leveling.progress(newXp);
    await Level.updateOne({ guildId: gid, userId: user.id }, { $set: { xp: newXp, level: p.level } }, { upsert: true });
    if (member) await leveling.syncRewards(member, p.level, s);
    return interaction.reply(ui.success(t('leveling.xp_set', { user: `${user}`, level: p.level, xp: newXp.toLocaleString('en-US') })));
  },
  components: {
    async lvlreset(interaction, { t }, [userId]) {
      if (interaction.user.id !== userId) return interaction.reply(ui.error(t('errors.not_your_button'), { ephemeral: true }));
      const res = await Level.deleteMany({ guildId: interaction.guildId });
      return interaction.update(ui.payload(ui.container({ title: t('leveling.reset_title'), icon: 'tick', color: 'success', description: t('leveling.reset_done', { count: res.deletedCount }) })));
    },
  },
};
