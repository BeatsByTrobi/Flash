'use strict';
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const ui = require('../../modules/core/ui');
const s = require('../../modules/search/search');

const link = (label, url, icon) => {
  const b = new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(label.slice(0, 80)).setURL(url);
  if (icon) b.setEmoji(ui.ic(icon));
  return b;
};
const row = (...buttons) => new ActionRowBuilder().addComponents(...buttons.filter(Boolean).slice(0, 5));
const https = (u) => (u && /^https:\/\//.test(u) ? u : undefined);

const query = (o, desc = 'Zoekterm', auto = false) => o.setName('query').setDescription(desc).setRequired(true).setMaxLength(100).setAutocomplete(auto);

module.exports = {
  data: new SlashCommandBuilder().setName('search').setDescription('Zoek op internet: Google, npm, GitHub, X en meer.')
    .addSubcommand((c) => c.setName('google').setDescription('Zoek op het web (snel antwoord + links)').addStringOption((o) => query(o)))
    .addSubcommand((c) => c.setName('npm').setDescription('Zoek een npm-pakket').addStringOption((o) => query(o, 'Pakket', true)))
    .addSubcommand((c) => c.setName('github').setDescription('Zoek een repository of gebruiker op GitHub')
      .addStringOption((o) => query(o, 'Repository (bijv. discordjs/discord.js) of gebruiker'))
      .addStringOption((o) => o.setName('type').setDescription('Wat zoek je').addChoices({ name: 'Repository', value: 'repo' }, { name: 'User', value: 'user' })))
    .addSubcommand((c) => c.setName('twitter').setDescription('Bekijk een X/Twitter-profiel').addStringOption((o) => query(o, 'Gebruikersnaam')))
    .addSubcommand((c) => c.setName('wikipedia').setDescription('Zoek een artikel op Wikipedia').addStringOption((o) => query(o, 'Onderwerp', true)))
    .addSubcommand((c) => c.setName('urban').setDescription('Zoek een woord in de Urban Dictionary').addStringOption((o) => query(o, 'Woord')))
    .addSubcommand((c) => c.setName('define').setDescription('Betekenis van een Engels woord').addStringOption((o) => query(o, 'Woord')))
    .addSubcommand((c) => c.setName('anime').setDescription('Zoek een anime op MyAnimeList').addStringOption((o) => query(o, 'Titel')))
    .addSubcommand((c) => c.setName('pypi').setDescription('Zoek een Python-pakket').addStringOption((o) => query(o, 'Pakket'))),
  dmAllowed: true,
  cooldown: 4,
  async execute(interaction, { t, lang }) {
    const sub = interaction.options.getSubcommand();
    const q = interaction.options.getString('query').trim();
    await interaction.deferReply();
    const none = () => interaction.editReply(ui.error(t('search.no_results', { query: q })));
    try {
      if (sub === 'google') {
        const r = await s.google(q);
        const lines = r.related.map((x) => `${ui.ic('link')} [${s.clean(x.text.split(' - ')[0], 80)}](${x.url})\n-# ${s.clean(x.text, 140)}`);
        return interaction.editReply(ui.msg({
          title: r.heading, icon: 'google', subtitle: t('search.google.subtitle'),
          thumbnail: https(r.image),
          description: [r.abstract ? `> ${s.clean(r.abstract, 900)}${r.source ? `\n-# ${r.source}` : ''}` : t('search.google.no_answer'), lines.length ? `\n**${t('search.google.related')}**\n${lines.join('\n')}` : ''].join('\n'),
          rows: [row(
            link('Google', `https://www.google.com/search?q=${encodeURIComponent(q)}`, 'google'),
            link('DuckDuckGo', `https://duckduckgo.com/?q=${encodeURIComponent(q)}`, 'search'),
            r.url ? link(t('search.read_more'), r.url, 'book') : null,
          )],
        }));
      }

      if (sub === 'npm') {
        const r = await s.npm(q);
        if (!r) return none();
        const p = r.pkg;
        return interaction.editReply(ui.msg({
          title: p.name, icon: 'npm', subtitle: `v${p.version}${p.date ? ` · ${t('search.updated')} ${s.unix(p.date)}` : ''}`,
          description: `> ${s.clean(p.description || t('search.no_description'), 500)}\n\`\`\`sh\nnpm i ${p.name}\n\`\`\``,
          fields: [
            { name: t('search.npm.downloads'), value: s.num(r.downloads), icon: 'down', inline: true },
            { name: t('search.license'), value: p.license || '-', icon: 'scroll', inline: true },
            { name: t('search.author'), value: p.publisher?.username || p.author?.name || '-', icon: 'user', inline: true },
            { name: 'Keywords', value: (p.keywords || []).slice(0, 8).map((k) => `\`${k}\``).join(' ') || '-', icon: 'hashtag', inline: true },
            r.others.length ? { name: t('search.more_results'), value: r.others.map((o) => `[${o.name}](https://www.npmjs.com/package/${o.name}) · -# ${s.clean(o.description, 60)}`).join('\n') } : null,
          ],
          rows: [row(link('npm', p.links?.npm || `https://www.npmjs.com/package/${p.name}`, 'npm'), https(p.links?.repository) ? link(t('search.source'), p.links.repository, 'code') : null, https(p.links?.homepage) ? link(t('search.homepage'), p.links.homepage, 'home') : null)],
        }));
      }

      if (sub === 'github') {
        if ((interaction.options.getString('type') || (q.startsWith('@') ? 'user' : 'repo')) === 'user') {
          const u = await s.githubUser(q);
          if (!u) return none();
          return interaction.editReply(ui.msg({
            title: u.name ? `${u.name} (@${u.login})` : u.login, icon: 'github', subtitle: u.type,
            thumbnail: u.avatar_url,
            description: u.bio ? `> ${s.clean(u.bio, 400)}` : undefined,
            fields: [
              { name: t('search.github.repos'), value: s.num(u.public_repos), icon: 'folder', inline: true },
              { name: t('search.followers'), value: s.num(u.followers), icon: 'users', inline: true },
              { name: t('search.following'), value: s.num(u.following), icon: 'user', inline: true },
              u.location ? { name: t('search.location'), value: u.location, icon: 'mappin', inline: true } : null,
              u.company ? { name: t('search.github.company'), value: u.company, icon: 'server', inline: true } : null,
              { name: t('search.joined'), value: s.unix(u.created_at), icon: 'calendar', inline: true },
            ],
            rows: [row(link('GitHub', u.html_url, 'github'), https(u.blog) ? link(t('search.homepage'), u.blog, 'home') : null)],
          }));
        }
        const r = await s.githubRepo(q);
        if (!r) return none();
        const p = r.repo;
        return interaction.editReply(ui.msg({
          title: p.full_name, icon: 'github', subtitle: [p.language, p.license?.spdx_id, p.archived ? 'archived' : null].filter(Boolean).join(' · '),
          thumbnail: p.owner?.avatar_url,
          description: `> ${s.clean(p.description || t('search.no_description'), 500)}`,
          fields: [
            { name: 'Stars', value: s.num(p.stargazers_count), icon: 'star', inline: true },
            { name: 'Forks', value: s.num(p.forks_count), icon: 'link', inline: true },
            { name: 'Issues', value: s.num(p.open_issues_count), icon: 'warn', inline: true },
            { name: t('search.updated'), value: s.unix(p.pushed_at), icon: 'clock', inline: true },
            (p.topics || []).length ? { name: 'Topics', value: p.topics.slice(0, 10).map((x) => `\`${x}\``).join(' '), icon: 'hashtag', inline: true } : null,
            r.others.length ? { name: t('search.more_results'), value: r.others.map((o) => `[${o.full_name}](${o.html_url}) · ${ui.ic('star')} ${s.num(o.stargazers_count)}`).join('\n') } : null,
          ],
          rows: [row(link('GitHub', p.html_url, 'github'), https(p.homepage) ? link(t('search.homepage'), p.homepage, 'home') : null)],
        }));
      }

      if (sub === 'twitter') {
        const u = await s.twitter(q);
        if (!u) return none();
        return interaction.editReply(ui.msg({
          title: `${u.name} (@${u.screen_name})`, icon: 'twitter', subtitle: u.verification?.verified ? t('search.twitter.verified') : undefined,
          thumbnail: https(u.avatar_url?.replace('_normal', '_400x400')),
          description: u.description ? `> ${s.clean(u.description, 500).replace(/\n/g, '\n> ')}` : undefined,
          fields: [
            { name: t('search.followers'), value: s.num(u.followers), icon: 'users', inline: true },
            { name: t('search.following'), value: s.num(u.following), icon: 'user', inline: true },
            { name: t('search.twitter.posts'), value: s.num(u.statuses ?? u.tweets), icon: 'chat', inline: true },
            { name: 'Likes', value: s.num(u.likes), icon: 'role', inline: true },
            u.location ? { name: t('search.location'), value: u.location, icon: 'mappin', inline: true } : null,
            { name: t('search.joined'), value: s.unix(u.joined), icon: 'calendar', inline: true },
          ],
          image: https(u.banner_url),
          rows: [row(link('X', `https://x.com/${u.screen_name}`, 'twitter'), https(u.website?.url) ? link(t('search.homepage'), u.website.url, 'home') : null)],
        }));
      }

      if (sub === 'wikipedia') {
        const r = await s.wikipedia(q, lang);
        if (!r?.extract) return none();
        return interaction.editReply(ui.msg({
          title: r.title, icon: 'wiki', subtitle: r.description,
          thumbnail: https(r.thumbnail?.source),
          description: `> ${s.clean(r.extract, 1500).replace(/\n/g, '\n> ')}`,
          rows: [row(link(t('search.read_more'), r.content_urls?.desktop?.page || `https://${lang}.wikipedia.org`, 'book'))],
          footer: 'Wikipedia · CC BY-SA 4.0',
        }));
      }

      if (sub === 'urban') {
        const d = await s.urban(q);
        if (!d) return none();
        const fmt = (x) => s.clean(x, 900).replace(/\[([^\]]+)\]/g, (m, w) => `[${w}](https://www.urbandictionary.com/define.php?term=${encodeURIComponent(w)})`);
        const nsfw = interaction.channel?.nsfw;
        const body = `${fmt(d.definition)}${d.example ? `\n\n*${fmt(d.example)}*` : ''}`;
        return interaction.editReply(ui.msg({
          title: d.word, icon: 'book', subtitle: t('search.urban.subtitle'),
          description: nsfw ? body : `-# ${t('search.urban.spoiler')}\n||${body.replace(/\|\|/g, '')}||`,
          fields: [{ name: 'Votes', value: `${ui.ic('up')} ${s.num(d.thumbs_up)}  ${ui.ic('down')} ${s.num(d.thumbs_down)}`, inline: true }],
          rows: [row(link('Urban Dictionary', d.permalink, 'link'))],
        }));
      }

      if (sub === 'define') {
        const d = await s.define(q);
        if (!d) return none();
        const phon = d.phonetic || d.phonetics?.find((p) => p.text)?.text;
        const fields = d.meanings.slice(0, 4).map((m) => ({
          name: m.partOfSpeech, icon: 'book',
          value: m.definitions.slice(0, 3).map((x, i) => `**${i + 1}.** ${s.clean(x.definition, 250)}${x.example ? `\n-# “${s.clean(x.example, 150)}”` : ''}`).join('\n'),
        }));
        return interaction.editReply(ui.msg({ title: d.word, icon: 'book', subtitle: phon, fields, footer: 'Free Dictionary API' }));
      }

      if (sub === 'anime') {
        const a = await s.anime(q);
        if (!a) return none();
        return interaction.editReply(ui.msg({
          title: a.title_english || a.title, icon: 'anime', subtitle: [a.title !== a.title_english ? a.title : null, a.type, a.year].filter(Boolean).join(' · '),
          thumbnail: https(a.images?.jpg?.image_url),
          description: `> ${s.clean(a.synopsis || t('search.no_description'), 700).replace(/\n+/g, '\n> ')}`,
          fields: [
            { name: 'Score', value: a.score ? `${a.score}/10` : '-', icon: 'star', inline: true },
            { name: 'Episodes', value: String(a.episodes ?? '?'), icon: 'film', inline: true },
            { name: t('common.status'), value: a.status || '-', icon: 'clock', inline: true },
            { name: 'Genres', value: (a.genres || []).map((g) => g.name).join(', ') || '-', icon: 'hashtag', inline: true },
            { name: 'Studio', value: (a.studios || []).map((g) => g.name).join(', ') || '-', icon: 'video', inline: true },
          ],
          rows: [row(link('MyAnimeList', a.url, 'anime'), https(a.trailer?.url) ? link('Trailer', a.trailer.url, 'video') : null)],
        }));
      }

      if (sub === 'pypi') {
        const r = await s.pypi(q);
        if (!r?.info) return none();
        const i = r.info;
        const urls = i.project_urls || {};
        const src = Object.entries(urls).find(([k]) => /source|repo|github|code/i.test(k))?.[1];
        return interaction.editReply(ui.msg({
          title: i.name, icon: 'pypi', subtitle: `v${i.version}${i.requires_python ? ` · Python ${i.requires_python}` : ''}`,
          description: `> ${s.clean(i.summary || t('search.no_description'), 500)}\n\`\`\`sh\npip install ${i.name}\n\`\`\``,
          fields: [
            { name: t('search.author'), value: s.clean(i.author || i.author_email || i.maintainer || '-', 100), icon: 'user', inline: true },
            { name: t('search.license'), value: s.clean(i.license_expression || i.license || '-', 60), icon: 'scroll', inline: true },
          ],
          rows: [row(link('PyPI', i.package_url || `https://pypi.org/project/${i.name}`, 'pypi'), https(src) ? link(t('search.source'), src, 'code') : null, https(i.home_page) ? link(t('search.homepage'), i.home_page, 'home') : null)],
        }));
      }
    } catch (e) {
      return interaction.editReply(ui.error(t('search.api_error')));
    }
    return none();
  },
  async autocomplete(interaction, { lang }) {
    const sub = interaction.options.getSubcommand();
    return interaction.respond(await s.suggest(sub, interaction.options.getFocused(), lang));
  },
};
