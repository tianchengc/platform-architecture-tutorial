import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { readFile } from 'node:fs/promises';
import { loadCatalog } from '../src/lib/catalog.mjs';

const manual = JSON.parse(await readFile(new URL('./reference-audit.json', import.meta.url), 'utf8'));
const { available } = loadCatalog();
const byURL = new Map();
for (const session of available) {
  for (const reference of session.references) {
    if (!byURL.has(reference.url)) byURL.set(reference.url, { ...reference, sessions: [] });
    byURL.get(reference.url).sessions.push(session.number);
  }
}

const privateIPv4 = new BlockList();
for (const [address, size] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) privateIPv4.addSubnet(address, size);
const privateIPv6 = new BlockList();
for (const [address, size] of [
  ['::', 128], ['::1', 128], ['::ffff:0:0', 96], ['fc00::', 7], ['fe80::', 10],
  ['ff00::', 8], ['2001:db8::', 32], ['64:ff9b::', 96],
]) privateIPv6.addSubnet(address, size, 'ipv6');

async function publicTargets(url) {
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      isIP(url.hostname.replace(/^\[|\]$/g, '')) ||
      /(?:^|\.)(?:invalid|local|localhost|test|example|internal)$/.test(url.hostname)) {
    throw new Error('Expected a public HTTPS reference with a normal hostname.');
  }
  const alternatives = await lookup(url.hostname, { all: true });
  // Pin the actual connection to a validated address to avoid changing connections
  // to a private destination when the input is a pull request.
  const publicOptions = alternatives.filter(({ address, family }) =>
    family === 6 ? !privateIPv6.check(address, 'ipv6') : !privateIPv4.check(address)
  );
  if (!publicOptions.length) throw new Error('Host has no public address.');
  return publicOptions;
}

function probe(target, ip) {
  return new Promise((done, fail) => {
    const connection = request(target, {
      method: 'GET',
      agent: false,
      headers: { 'User-Agent': 'Platform Architecture Fieldwork reference audit' },
      lookup: (_hostname, options, callback) => {
        if (options.all) callback(null, [ip]);
        else callback(null, ip.address, ip.family);
      },
    }, (response) => {
      done({ status: response.statusCode, location: response.headers.location });
      response.destroy();
    });
    const deadline = setTimeout(() => connection.destroy(new Error('HTTPS verification timed out.')), 8500);
    connection.on('close', () => clearTimeout(deadline));
    connection.on('error', fail);
    connection.end();
  });
}

async function check(target, hops = 0) {
  if (hops > 6) throw new Error('Too many redirects.');
  const accepted = await publicTargets(target);
  const ipv4 = accepted.filter(({ family }) => family === 4);
  const ipv6 = accepted.filter(({ family }) => family === 6);
  const candidates = [...ipv4.slice(0, 2), ...ipv6.slice(0, 2)];
  let result;
  try {
    result = await probe(target, candidates[0]);
  } catch {
    // Some public endpoints return several addresses with different reachability.
    result = await Promise.any((candidates.length > 1 ? candidates.slice(1) : candidates).map((ip) => probe(target, ip)))
      .catch((error) => { throw error.errors[0]; });
  }
  const { status, location } = result;
  return status >= 300 && status < 400 && location
    ? check(new URL(location, target), hops + 1) : status;
}

const entries = [...byURL.values()];
const findings = [];
let position = 0;
await Promise.all(Array.from({ length: 12 }, async () => {
  for (let index = position++; index < entries.length; index = position++) {
    const reference = entries[index];
    try {
      const status = await check(new URL(reference.url));
      if (status >= 200 && status < 300) continue;
      const attestation = manual[reference.url];
      const exactVideo = reference.type !== 'video' ||
        (attestation?.title === reference.title && attestation?.publisher === reference.publisher &&
          attestation?.section === reference.section &&
          Number.isInteger(attestation?.durationSeconds) && attestation.durationSeconds > 0);
      if ([403, 429].includes(status) && status === (attestation?.status ?? 403) &&
          attestation?.verifiedOn && attestation?.checkedWith && exactVideo) {
        console.warn(`HTTP ${status} automated retrieval: ${reference.title}. Manual verification recorded ${attestation.verifiedOn}.`);
        continue;
      }
      findings.push(`Session ${reference.sessions.join(', ')}: HTTP ${status} ${reference.url}`);
    } catch (error) {
      findings.push(`Session ${reference.sessions.join(', ')}: ${reference.url} — ${error.message}`);
    }
  }
}));
if (findings.length) {
  console.error(findings.sort().join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Checked ${entries.length} references. Restricted responses are identified separately.`);
}
