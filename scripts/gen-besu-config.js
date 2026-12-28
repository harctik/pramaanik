#!/usr/bin/env node
'use strict';
// Generates fresh local-chain material for the Besu consortium:
//   besu-config/node1..4/key   validator node keys
//   besu-config/genesis.json   template + validator set + funded deployer
//   besu-config/bootnode.env   BESU_BOOTNODE for docker compose
//   besu-config/deployer.env   PRIVATE_KEY for the funded deployer account
// Everything written here is git-ignored. Nothing secret is printed.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'besu-config');

// ---- Keccak-256 (needed for addresses; Node has only NIST SHA-3) ----
const RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
const ROT = [
  [0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61], [28, 55, 25, 21, 56], [27, 20, 39, 8, 14],
];
const M = (1n << 64n) - 1n;
const rotl = (x, n) => (n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M);

function keccakF(s) {
  for (let round = 0; round < 24; round++) {
    const c = [];
    for (let x = 0; x < 5; x++) c[x] = s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20];
    for (let x = 0; x < 5; x++) {
      const d = c[(x + 4) % 5] ^ rotl(c[(x + 1) % 5], 1);
      for (let y = 0; y < 25; y += 5) s[y + x] ^= d;
    }
    const b = new Array(25);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(s[x + 5 * y], ROT[x][y]);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 25; y += 5) s[y + x] = b[y + x] ^ (~b[y + (x + 1) % 5] & M & b[y + (x + 2) % 5]);
    s[0] ^= RC[round];
  }
}

function keccak256(data) {
  const rate = 136;
  const padded = Buffer.alloc(Math.ceil((data.length + 1) / rate) * rate);
  data.copy(padded);
  padded[data.length] ^= 0x01;
  padded[padded.length - 1] ^= 0x80;
  const s = new Array(25).fill(0n);
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) s[i] ^= padded.readBigUInt64LE(off + i * 8);
    keccakF(s);
  }
  const out = Buffer.alloc(32);
  for (let i = 0; i < 4; i++) out.writeBigUInt64LE(s[i], i * 8);
  return out;
}

// ---- Minimal RLP for the QBFT extraData ----
function rlpBytes(buf) {
  if (buf.length === 1 && buf[0] < 0x80) return buf;
  return Buffer.concat([lenPrefix(buf.length, 0x80), buf]);
}
function rlpList(items) {
  const body = Buffer.concat(items);
  return Buffer.concat([lenPrefix(body.length, 0xc0), body]);
}
function lenPrefix(len, base) {
  if (len < 56) return Buffer.from([base + len]);
  const hex = len.toString(16).padStart(len > 0xff ? 4 : 2, '0');
  const l = Buffer.from(hex, 'hex');
  return Buffer.concat([Buffer.from([base + 55 + l.length]), l]);
}

function newKey() {
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'secp256k1' });
  const jwk = privateKey.export({ format: 'jwk' });
  const priv = Buffer.from(jwk.d, 'base64url');
  const pub = Buffer.concat([Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]);
  return {
    priv: priv.toString('hex'),
    pub: pub.toString('hex'),
    address: '0x' + keccak256(pub).subarray(12).toString('hex'),
  };
}

const template = JSON.parse(fs.readFileSync(path.join(dir, 'genesis.template.json'), 'utf8'));
const nodes = [1, 2, 3, 4].map(newKey);
const deployer = newKey();

nodes.forEach((n, i) => {
  const d = path.join(dir, 'node' + (i + 1));
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'key'), '0x' + n.priv + '\n', { mode: 0o600 });
});

const vanity = Buffer.alloc(32);
const extra = rlpList([
  rlpBytes(vanity),
  rlpList(nodes.map((n) => rlpBytes(Buffer.from(n.address.slice(2), 'hex')))),
  rlpList([]),
  rlpBytes(Buffer.alloc(0)),
  rlpList([]),
]);

const balance = Object.values(template.alloc)[0].balance;
template.alloc = { [deployer.address.toLowerCase()]: { balance } };
template.extraData = '0x' + extra.toString('hex');
fs.writeFileSync(path.join(dir, 'genesis.json'), JSON.stringify(template, null, 2) + '\n');

fs.writeFileSync(path.join(dir, 'bootnode.env'), `BESU_BOOTNODE=enode://${nodes[0].pub}@besu-node1:30303\n`);
fs.writeFileSync(path.join(dir, 'deployer.env'), `PRIVATE_KEY=0x${deployer.priv}\nDEPLOYER_ADDRESS=${deployer.address}\n`, { mode: 0o600 });

console.log('Wrote 4 validator keys, genesis.json, bootnode.env and deployer.env in besu-config/.');
console.log('Deployer address: ' + deployer.address);
