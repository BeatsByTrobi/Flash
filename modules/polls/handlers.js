'use strict';
const { Poll } = require('../../database/models');
const polls = require('./polls');
const ui = require('../core/ui');

module.exports = {
  components: {
    'poll-vote': async (interaction, ctx, [id, idxStr]) => {
      const idx = Number(idxStr);
      const poll = await Poll.findOne({ _id: id, guildId: interaction.guildId }).catch(() => null);
      if (!poll || poll.ended) return interaction.reply(ui.warning(ctx.t('polls.closed'), { ephemeral: true }));
      if (poll.endsAt && poll.endsAt < new Date()) {
        await polls.end(interaction.client, poll);
        return interaction.reply(ui.warning(ctx.t('polls.closed'), { ephemeral: true }));
      }
      const uid = interaction.user.id;
      const already = poll.options[idx].votes.includes(uid);
      const update = {};
      if (already) {
        update.$pull = { [`options.${idx}.votes`]: uid };
      } else if (poll.multiple) {
        update.$addToSet = { [`options.${idx}.votes`]: uid };
      } else {
        // Eén stem: eerst overal weghalen, dan toevoegen.
        await Poll.updateOne({ _id: id }, { $pull: Object.fromEntries(poll.options.map((_, i) => [`options.${i}.votes`, uid])) });
        update.$addToSet = { [`options.${idx}.votes`]: uid };
      }
      const fresh = await Poll.findByIdAndUpdate(id, update, { new: true });
      await interaction.update({ components: [polls.render(ctx.t, fresh)] });
      return interaction.followUp(ui.info(already ? ctx.t('polls.vote_removed', { option: fresh.options[idx].label }) : ctx.t('polls.voted', { option: fresh.options[idx].label }), { ephemeral: true }));
    },

    'poll-voters': async (interaction, ctx, [id]) => {
      const poll = await Poll.findOne({ _id: id, guildId: interaction.guildId }).lean().catch(() => null);
      if (!poll) return interaction.reply(ui.error(ctx.t('errors.expired'), { ephemeral: true }));
      const mine = poll.options.filter((o) => o.votes.includes(interaction.user.id)).map((o) => `• ${o.label}`);
      let text = mine.length ? ctx.t('polls.your_votes', { list: mine.join('\n') }) : ctx.t('polls.no_vote');
      if (!poll.anonymous) {
        text += '\n\n' + poll.options.map((o, i) => `${polls.NUMBERS[i]} ${o.label}: ${o.votes.slice(0, 30).map((v) => `<@${v}>`).join(', ') || '-'}${o.votes.length > 30 ? ` +${o.votes.length - 30}` : ''}`).join('\n');
      }
      return interaction.reply(ui.info(text, { ephemeral: true }));
    },
  },
};
