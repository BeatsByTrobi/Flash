'use strict';
// Minecraft: spelers via de Mojang-API, renders via mc-heads.net en serverstatus via een
// directe ping (minecraft-server-util) zodat er geen externe rate limit geldt.
const util = require('minecraft-server-util');
const http = require('../core/http');
const { assertPublicHost } = require('../monitoring/safety');
const { splitHostPort } = require('../monitoring/checkers');

const CACHE = 5 * 60 * 1000;

async function player(name) {
  let uuid = name.replace(/-/g, '');
  if (!/^[0-9a-f]{32}$/i.test(uuid)) {
    if (!/^\w{2,16}$/.test(name)) return null;
    const res = await http.request(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(name)}`, { raw: true });
    if (res.status === 404 || res.status === 204) return null;
    if (!res.ok) throw new http.HttpError(res.status, 'mojang');
    uuid = (await res.json()).id;
  }
  const profile = await http.request(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`, { cacheMs: CACHE });
  const tex = profile.properties?.find((p) => p.name === 'textures');
  const textures = tex ? JSON.parse(Buffer.from(tex.value, 'base64').toString('utf8')).textures : {};
  const dashed = uuid.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  return {
    name: profile.name,
    uuid: dashed,
    skinUrl: textures.SKIN?.url || null,
    slim: textures.SKIN?.metadata?.model === 'slim',
    capeUrl: textures.CAPE?.url || null,
    avatar: `https://mc-heads.net/avatar/${uuid}/128`,
    body: `https://mc-heads.net/body/${uuid}/right`,
    head: `https://mc-heads.net/head/${uuid}`,
    skinDownload: `https://mc-heads.net/download/${uuid}`,
  };
}

async function server(address, edition = 'java') {
  const { host, port } = splitHostPort(address.trim(), edition === 'java' ? 25565 : 19132);
  await assertPublicHost(host);
  if (edition === 'bedrock') {
    const res = await util.statusBedrock(host, port, { timeout: 8000 });
    return { edition, host, port, ...res, serverGUID: String(res.serverGUID) };
  }
  const res = await util.status(host, port, { timeout: 8000, enableSRV: true });
  return { edition, host, port, ...res };
}

module.exports = { player, server };
