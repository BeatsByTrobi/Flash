'use strict';
// Sollicitaties: formulier in stappen van max. 5 vragen (Discord-limiet per modal),
// inzending naar het applicatielog met goedkeur-/afwijsknoppen en een DM met het resultaat.
const {
  ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits,
} = require('discord.js');
const { ApplicationForm, ApplicationSubmission } = require('../../database/models');
const settings = require('../core/guildSettings');
const i18n = require('../core/i18n');
const ui = require('../core/ui');
const { ts } = require('../core/utils');
const { ic } = require('../core/emojis');

const drafts = new Map(); // `${guild}:${user}:${form}` -> { answers: [], expires }
const draftKey = (i, formId) => `${i.guildId}:${i.user.id}:${formId}`;

function stepModal(t, form, step) {
  const qs = form.questions.slice(step * 5, step * 5 + 5);
  const modal = new ModalBuilder()
    .setCustomId(`app-submit:${form.formId}:${step}`)
    .setTitle(`${form.name} (${step + 1}/${Math.ceil(form.questions.length / 5)})`.slice(0, 45));
  qs.forEach((q, i) => modal.addComponents(new ActionRowBuilder().addComponents(
    new TextInputBuilder()
      .setCustomId(`q${step * 5 + i}`)
      .setLabel(q.length > 45 ? `${q.slice(0, 42)}...` : q)
      .setPlaceholder(q.slice(0, 100))
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(1000),
  )));
  return modal;
}

function reviewRows(t, id, disabled = false) {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`app-review:accept:${id}`).setLabel(t('applications.accept')).setEmoji(ic('tick')).setStyle(ButtonStyle.Success).setDisabled(disabled),
    new ButtonBuilder().setCustomId(`app-review:reject:${id}`).setLabel(t('applications.reject')).setEmoji(ic('cross')).setStyle(ButtonStyle.Danger).setDisabled(disabled),
  )];
}

function submissionContainer(t, form, sub, user) {
  const statusColor = { pending: 'info', accepted: 'success', rejected: 'error' }[sub.status];
  return ui.container({
    title: t('applications.log.title', { form: form.name }),
    thumbnail: user?.displayAvatarURL?.({ size: 128 }),
    description: `${t('common.user')}: <@${sub.userId}> (\`${sub.userId}\`)\n${t('applications.log.submitted')}: ${ts(sub.createdAt || Date.now())}`,
    fields: [
      ...sub.answers.map((a, i) => ({ name: `${i + 1}. ${a.question}`.slice(0, 256), value: ui.clip(a.answer, 1000) })),
      { name: t('common.status'), value: t(`applications.status.${sub.status}`) + (sub.reviewerId ? ` • <@${sub.reviewerId}>` : '') + (sub.reason ? `\n${t('common.reason')}: ${sub.reason}` : '') },
    ],
    color: statusColor,
    rows: sub.status === 'pending' ? reviewRows(t, sub._id.toString()) : undefined,
  });
}

function canReview(member) {
  return member.permissions.has(PermissionFlagsBits.ManageRoles) || member.permissions.has(PermissionFlagsBits.ManageGuild);
}

module.exports = {
  stepModal,
  components: {
    // Knop "Solliciteren" op het panel
    'app-apply': async (interaction, ctx, [formId]) => {
      const form = await ApplicationForm.findOne({ guildId: interaction.guildId, formId }).lean();
      if (!form || !form.questions.length) return interaction.reply(ui.error(ctx.t('applications.errors.not_found'), { ephemeral: true }));
      if (!form.open) return interaction.reply(ui.warning(ctx.t('applications.errors.closed'), { ephemeral: true }));
      const existing = await ApplicationSubmission.exists({ guildId: interaction.guildId, formId, userId: interaction.user.id, status: 'pending' });
      if (existing) return interaction.reply(ui.warning(ctx.t('applications.errors.pending'), { ephemeral: true }));
      if (form.roleId && interaction.member.roles.cache.has(form.roleId)) return interaction.reply(ui.warning(ctx.t('applications.errors.has_role'), { ephemeral: true }));
      drafts.set(draftKey(interaction, formId), { answers: [], expires: Date.now() + 30 * 60 * 1000 });
      return interaction.showModal(stepModal(ctx.t, form, 0));
    },

    // Volgende stap (na een knop omdat een modal niet direct een nieuwe modal mag openen)
    'app-next': async (interaction, ctx, [formId, step]) => {
      const form = await ApplicationForm.findOne({ guildId: interaction.guildId, formId }).lean();
      const draft = drafts.get(draftKey(interaction, formId));
      if (!form || !draft || draft.expires < Date.now()) return interaction.reply(ui.error(ctx.t('errors.expired'), { ephemeral: true }));
      return interaction.showModal(stepModal(ctx.t, form, Number(step)));
    },

    'app-submit': async (interaction, ctx, [formId, stepStr]) => {
      const step = Number(stepStr);
      const form = await ApplicationForm.findOne({ guildId: interaction.guildId, formId }).lean();
      const key = draftKey(interaction, formId);
      const draft = drafts.get(key);
      if (!form || !draft) return interaction.reply(ui.error(ctx.t('errors.expired'), { ephemeral: true }));
      form.questions.slice(step * 5, step * 5 + 5).forEach((q, i) => {
        draft.answers[step * 5 + i] = { question: q, answer: interaction.fields.getTextInputValue(`q${step * 5 + i}`) };
      });
      const totalSteps = Math.ceil(form.questions.length / 5);
      if (step + 1 < totalSteps) {
        return interaction.reply(ui.msg({
          description: ctx.t('applications.next_step', { step: step + 2, total: totalSteps }),
          rows: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`app-next:${formId}:${step + 1}`).setLabel(ctx.t('applications.continue')).setStyle(ButtonStyle.Primary))],
        }, { ephemeral: true }));
      }
      drafts.delete(key);

      const s = await settings.get(interaction.guildId);
      const channelId = form.logChannelId || s.applications.logChannelId;
      const channel = channelId && interaction.guild.channels.cache.get(channelId);
      if (!channel?.isTextBased()) return interaction.reply(ui.error(ctx.t('applications.errors.no_log'), { ephemeral: true }));

      const sub = await ApplicationSubmission.create({ guildId: interaction.guildId, formId, userId: interaction.user.id, answers: draft.answers.filter(Boolean) });
      const lt = i18n.bind(s.language || i18n.DEFAULT);
      const msg = await channel.send(ui.payload(submissionContainer(lt, form, sub, interaction.user)));
      await ApplicationSubmission.updateOne({ _id: sub._id }, { channelId: channel.id, messageId: msg.id });
      return interaction.reply(ui.success(ctx.t('applications.submitted', { form: form.name }), { ephemeral: true }));
    },

    // Goedkeuren / afwijzen -> modal met (optionele) reden
    'app-review': async (interaction, ctx, [action, id]) => {
      if (!canReview(interaction.member)) return interaction.reply(ui.error(ctx.t('errors.no_permission'), { ephemeral: true }));
      return interaction.showModal(new ModalBuilder().setCustomId(`app-decide:${action}:${id}`).setTitle(ctx.t(`applications.${action}`)).addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('reason').setLabel(ctx.t('common.reason')).setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500)),
      ));
    },

    'app-decide': async (interaction, ctx, [action, id]) => {
      if (!canReview(interaction.member)) return interaction.reply(ui.error(ctx.t('errors.no_permission'), { ephemeral: true }));
      const status = action === 'accept' ? 'accepted' : 'rejected';
      const reason = interaction.fields.getTextInputValue('reason') || null;
      const sub = await ApplicationSubmission.findOneAndUpdate(
        { _id: id, guildId: interaction.guildId, status: 'pending' },
        { status, reason, reviewerId: interaction.user.id },
        { new: true },
      ).lean().catch(() => null);
      if (!sub) return interaction.reply(ui.warning(ctx.t('applications.errors.already_reviewed'), { ephemeral: true }));
      const form = await ApplicationForm.findOne({ guildId: interaction.guildId, formId: sub.formId }).lean();
      const user = await interaction.client.users.fetch(sub.userId).catch(() => null);

      let roleNote = '';
      if (status === 'accepted' && form?.roleId) {
        const member = await interaction.guild.members.fetch(sub.userId).catch(() => null);
        const ok = member && await member.roles.add(form.roleId, `Sollicitatie goedgekeurd door ${interaction.user.tag}`).then(() => true).catch(() => false);
        roleNote = ok ? `\n${ctx.t('applications.role_given', { role: `<@&${form.roleId}>` })}` : `\n${ctx.t('applications.role_failed')}`;
      }

      await interaction.update({ components: [submissionContainer(ctx.t, form || { name: sub.formId }, sub, user)] });

      let dmOk = false;
      if (user) {
        dmOk = await user.send(ui.msg({
          title: ctx.t(`applications.dm.${status}_title`, { form: form?.name || sub.formId }),
          description: ctx.t(`applications.dm.${status}_body`, { server: interaction.guild.name }) + (reason ? `\n\n**${ctx.t('common.reason')}:** ${reason}` : ''),
          color: status === 'accepted' ? 'success' : 'error',
          thumbnail: interaction.guild.iconURL() || undefined,
        })).then(() => true).catch(() => false);
      }
      return interaction.followUp(ui.info(ctx.t('applications.reviewed', { status: ctx.t(`applications.status.${status}`) }) + roleNote + (dmOk ? '' : `\n${ctx.t('applications.dm_failed')}`), { ephemeral: true }));
    },
  },
};
