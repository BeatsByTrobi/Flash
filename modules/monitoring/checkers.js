'use strict';
// Controles per monitortype. Elke check retourneert { up, latency, info, error }.
const net = require('node:net');
const util = require('minecraft-server-util');
const { assertPublicHost } = require('./safety');
const config = require('../core/config');

const TIMEOUT = () => config.monitoring?.timeoutMs || 10000;

function splitHostPort(target, defaultPort) {
  const m = target.match(/^\[?([^\]]+?)\]?(?::(\d+))?$/);
  return { host: m?.[1] || target, port: m?.[2] ? Number(m[2]) : defaultPort };
}

async function http(target) {
  const url = new URL(/^https?:\/\//i.test(target) ? target : `https://${target}`);
  await assertPublicHost(url.hostname);
  const start = Date.now();
  // redirect: manual -> we volgen geen redirects naar mogelijk interne adressen.
  const res = await fetch(url, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT()), headers: { 'User-Agent': config.apis?.userAgent || 'FlashMonitor/1.0' } });
  res.body?.cancel().catch(() => {});
  const latency = Date.now() - start;
  const up = res.status < 500;
  return { up, latency, info: `HTTP ${res.status}`, error: up ? null : `HTTP ${res.status}` };
}

async function tcp(target) {
  const { host, port } = splitHostPort(target, 80);
  const ip = await assertPublicHost(host);
  const start = Date.now();
  await new Promise((resolve, reject) => {
    const sock = net.connect({ host: ip, port, timeout: TIMEOUT() });
    sock.once('connect', () => { sock.destroy(); resolve(); });
    sock.once('timeout', () => { sock.destroy(); reject(new Error('TIMEOUT')); });
    sock.once('error', (e) => { sock.destroy(); reject(e); });
  });
  return { up: true, latency: Date.now() - start, info: `TCP ${port} open`, error: null };
}

async function minecraft(target) {
  const { host, port } = splitHostPort(target, 25565);
  await assertPublicHost(host);
  const start = Date.now();
  const res = await util.status(host, port, { timeout: TIMEOUT(), enableSRV: true });
  return { up: true, latency: res.roundTripLatency ?? Date.now() - start, info: `${res.players.online}/${res.players.max} • ${res.version.name}`, error: null, raw: res };
}

async function bedrock(target) {
  const { host, port } = splitHostPort(target, 19132);
  await assertPublicHost(host);
  const start = Date.now();
  const res = await util.statusBedrock(host, port, { timeout: TIMEOUT() });
  return { up: true, latency: Date.now() - start, info: `${res.players.online}/${res.players.max} • ${res.version.name}`, error: null, raw: res };
}

const CHECKERS = { http, tcp, minecraft, bedrock };

async function check(type, target) {
  try {
    return await CHECKERS[type](target);
  } catch (e) {
    return { up: false, latency: null, info: null, error: e.message === 'PRIVATE_ADDRESS' ? 'PRIVATE_ADDRESS' : (e.code || e.message || 'ERROR').toString().slice(0, 200) };
  }
}

module.exports = { check, splitHostPort };
