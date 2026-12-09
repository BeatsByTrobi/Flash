'use strict';
const { SlashCommandBuilder, AttachmentBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const ui = require('../../modules/core/ui');
const mc = require('../../modules/integrations/minecraft');
const { num } = require('../../modules/core/utils');
const { ic } = require('../../modules/core/emojis');

module.exports = {
  data: new SlashCommandBuilder().setName('minecraft').setDescription('Minecraft-spelers en -servers.')
    .addSubcommand((s) => s.setName('player').setDescription('Spelerinformatie')
      .addStringOption((o) => o.setName('name').setDescription('Gebruikersnaam of UUID').setRequired(true).setMaxLength(36)))
    .addSubcommand((s) => s.setName('skin').setDescription('Skin van een speler')
      .addStringOption((o) => o.setName('name').setDescription('Gebruikersnaam of UUID').setRequired(true).setMaxLength(36)))
    .addSubcommand((s) => s.setName('server').setDescription('Serverstatus en info')
      .addStringOption((o) => o.setName('address').setDescription('Adres, bijv. play.hypixel.net').setRequired(true).setMaxLength(100))
      .addStringOption((o) => o.setName('edition').setDescription('Editie').addChoices({ name: 'Java', value: 'java' }, { name: 'Bedrock', value: 'bedrock' }))),
  cooldown: 5,
  async execute(interaction, { t, lang }) {
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply();

    if (sub === 'server') {
      const address = interaction.options.getString('address');
      const edition = interaction.options.getString('edition') || 'java';
      let s;
      try {
        s = await mc.server(address, edition);
      } catch (e) {
        return interaction.editReply(ui.error(e.message === 'PRIVATE_ADDRESS' ? t('monitoring.private') : t('games.minecraft.offline', { address })));
      }
      const files = [];
      let thumb;
      if (s.favicon?.startsWith('data:image/png;base64,')) {
        files.push(new AttachmentBuilder(Buffer.from(s.favicon.split(',')[1], 'base64'), { name: 'icon.png' }));
        thumb = 'attachment://icon.png';
      }
      const sample = s.players?.sample?.map((p) => p.name).slice(0, 12).join(', ');
      return interaction.editReply(ui.payload(ui.container({
        title: `${ic('green')} ${s.host}${s.port !== (edition === 'java' ? 25565 : 19132) ? `:${s.port}` : ''}`,
        thumbnail: thumb,
        description: s.motd?.clean ? `\`\`\`\n${ui.clip(s.motd.clean, 400)}\n\`\`\`` : undefined,
        fields: [
          { name: t('games.minecraft.players'), value: `**${num(s.players.online, lang)}** / ${num(s.players.max, lang)}${sample ? `\n-# ${sample}` : ''}` },
          { name: t('games.minecraft.version'), value: `${s.version.name} (protocol ${s.version.protocol})` },
          { name: t('games.minecraft.edition'), value: edition === 'java' ? 'Java' : `Bedrock${s.gameMode ? ` • ${s.gameMode}` : ''}` },
          s.roundTripLatency ? { name: t('monitoring.latency'), value: `${s.roundTripLatency}ms` } : null,
          s.srvRecord ? { name: 'SRV', value: `${s.srvRecord.host}:${s.srvRecord.port}` } : null,
        ],
        color: 'success',
      }), { files }));
    }

    let p;
    try {
      p = await mc.player(interaction.options.getString('name').trim());
    } catch {
      return interaction.editReply(ui.error(t('errors.api')));
    }
    if (!p) return interaction.editReply(ui.error(t('games.minecraft.player_not_found')));
    const rows = [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(t('games.minecraft.download_skin')).setURL(p.skinDownload),
      new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('NameMC').setURL(`https://namemc.com/profile/${p.uuid}`),
    )];
    if (sub === 'skin') {
      return interaction.editReply(ui.msg({ title: t('games.minecraft.skin_title', { name: p.name }), image: [p.body, p.head], rows }));
    }
    return interaction.editReply(ui.msg({
      title: p.name,
      thumbnail: p.avatar,
      image: p.body,
      fields: [
        { name: 'UUID', value: `\`${p.uuid}\`` },
        { name: t('games.minecraft.model'), value: p.slim ? 'Slim (Alex)' : 'Classic (Steve)' },
        { name: t('games.minecraft.cape'), value: p.capeUrl ? `[${t('common.yes')}](${p.capeUrl})` : t('common.no') },
      ],
      rows,
    }));
  },
};
