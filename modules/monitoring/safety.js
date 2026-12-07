'use strict';
// Beveiliging tegen SSRF: gebruikers mogen geen interne adressen (localhost, privé-netwerken,
// cloud-metadata) laten controleren door de bot.
const dns = require('node:dns/promises');
const net = require('node:net');

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
}

/** Resolvet een hostnaam en weigert als een van de adressen privé is. */
async function assertPublicHost(host) {
  const clean = host.replace(/^\[|\]$/g, '');
  if (net.isIP(clean)) {
    if (isPrivateIp(clean)) throw new Error('PRIVATE_ADDRESS');
    return clean;
  }
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(clean)) throw new Error('PRIVATE_ADDRESS');
  const records = await dns.lookup(clean, { all: true });
  if (!records.length) throw new Error('DNS_FAILED');
  if (records.some((r) => isPrivateIp(r.address))) throw new Error('PRIVATE_ADDRESS');
  return records[0].address;
}

module.exports = { isPrivateIp, assertPublicHost };
