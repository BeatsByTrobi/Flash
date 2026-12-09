'use strict';
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const ui = require('../../modules/core/ui');
const animals = require('../../modules/fun/animals');
const { ic } = require('../../modules/core/emojis');

/** Gedeeld door /fun animal, /fun dog en /fun cat. */
async function build(t, type) {
  const r = await animals.animal(type);
  if (!r?.image) throw new Error('NO_IMAGE');
  return ui.container({
    title: `${t(`fun.animals.${type}`)}`,
    description: r.fact ? `${ic('info')} ${r.fact}` : undefined,
    image: r.image,
    rows: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`animal-next:${type}`).setLabel(t('fun.next')).setEmoji(ic('next')).setStyle(ButtonStyle.Secondary))],
  });
}

async function run(interaction, { t }, type) {
  await interaction.deferReply();
  try {
    return await interaction.editReply(ui.payload(await build(t, type)));
  } catch {
    return interaction.editReply(ui.error(t('errors.api')));
  }
}

module.exports = {
  data: new SlashCommandBuilder().setName('animal').setDescription('Een willekeurige dierenfoto.')
    .addStringOption((o) => o.setName('type').setDescription('Dier').setRequired(true).addChoices(...animals.ANIMALS.map((a) => ({ name: a, value: a })))),
  cooldown: 3,
  execute: (i, ctx) => run(i, ctx, i.options.getString('type')),
  run,
  components: {
    'animal-next': async (interaction, { t }, [type]) => {
      try {
        return await interaction.update({ components: [await build(t, type)] });
      } catch {
        return interaction.reply(ui.error(t('errors.api'), { ephemeral: true }));
      }
    },
  },
};
