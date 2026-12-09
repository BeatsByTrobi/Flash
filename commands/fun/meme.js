'use strict';
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const ui = require('../../modules/core/ui');
const animals = require('../../modules/fun/animals');
const config = require('../../modules/core/config');
const { ic } = require('../../modules/core/emojis');

async function build(t, sub) {
  const m = await animals.meme(sub);
  return ui.container({
    title: ui.clip(m.title, 200),
    image: m.url,
    footer: `r/${m.subreddit} • ${ic('up')} ${m.ups ?? 0} • u/${m.author}`,
    rows: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`meme-next:${sub || ''}`).setLabel(t('fun.next')).setEmoji(ic('next')).setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Reddit').setURL(m.postLink),
    )],
  });
}

module.exports = {
  data: new SlashCommandBuilder().setName('meme').setDescription('Een willekeurige meme.')
    .addStringOption((o) => o.setName('subreddit').setDescription('Subreddit').addChoices(...(config.apis.memeSubreddits || ['memes']).slice(0, 25).map((s) => ({ name: s, value: s })))),
  cooldown: 4,
  async execute(interaction, { t }) {
    await interaction.deferReply();
    try {
      return interaction.editReply(ui.payload(await build(t, interaction.options.getString('subreddit'))));
    } catch {
      return interaction.editReply(ui.error(t('errors.api')));
    }
  },
  components: {
    'meme-next': async (interaction, { t }, [sub]) => {
      try {
        return interaction.update({ components: [await build(t, sub || null)] });
      } catch {
        return interaction.reply(ui.error(t('errors.api'), { ephemeral: true }));
      }
    },
  },
};
