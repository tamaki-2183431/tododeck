/* ToDoDeck obfuscation builder (levels 1+2): rename card images to random names,
 * encrypt CARDS array with AES-256-GCM (WebCrypto-compatible), split key fragments. */
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';

const root = new URL('.', import.meta.url).pathname;
const src = fs.readFileSync(path.join(root, 'js/cards.js'), 'utf8');
const CARDS = new Function(src + '; return CARDS;')();

/* --- Level 1: random image filenames --- */
const IMG_MAP = {};
for (const n of ['TD001_front', 'TD001_back', 'TD002_front', 'TD002_back', 'TD003_front', 'TD003_back']) {
  const newName = crypto.randomBytes(10).toString('hex') + '.png';
  fs.renameSync(path.join(root, 'img/cards', n + '.png'), path.join(root, 'img/cards', newName));
  IMG_MAP[n] = newName;
}
for (const c of CARDS) {
  if (c.img) c.img = 'img/cards/' + IMG_MAP[c.img.split('/').pop().replace('.png', '')];
  if (c.imgBack) c.imgBack = 'img/cards/' + IMG_MAP[c.imgBack.split('/').pop().replace('.png', '')];
}

/* --- Level 2: AES-GCM encrypt card data, key from 3 fragments --- */
const k1 = crypto.randomBytes(16).toString('hex'); // -> db.js
const k2 = crypto.randomBytes(16).toString('hex'); // -> app.js
const k3 = crypto.randomBytes(16).toString('hex'); // -> svg.js
const key64 = crypto.pbkdf2Sync(k1 + k2 + k3, 'tododeck-key-v2', 60000, 64, 'sha256');
const iv = crypto.randomBytes(12);
const cipher = crypto.createCipheriv('aes-256-gcm', key64.subarray(32, 64), iv);
const pt = Buffer.from(JSON.stringify({ v: 1, cards: CARDS }), 'utf8');
const blob = Buffer.concat([iv, cipher.update(pt), cipher.final(), cipher.getAuthTag()]).toString('base64');

const newCards = `/* ToDoDeck - ジャンル定義 & カードデータ (全70種: 7ジャンル×N5/R3/SR2)
 * カード定義は AES-256-GCM で暗号化して同梱（未獲得カードの名前・メッセージ・画像URLを
 * ソースから隠蔽）。復号は initApp の decryptCards() で実施。
 * id 形式は "ジャンル-レアリティ-番号"。将来の拡張(90種/120種)に備え、
 * 抽選ロジックは復号後の CARDS を参照するだけで独立している。 */
'use strict';

const GENRES = {
  chores:  { name: '家事・掃除',      color: '#D9B98C', colorSoft: '#F0E4D0' },
  study:   { name: '勉強・学習',      color: '#9CAF88', colorSoft: '#E4EBDC' },
  work:    { name: '仕事・作業',      color: '#8FA8BF', colorSoft: '#DEE8F0' },
  health:  { name: '運動・健康',      color: '#C77B5A', colorSoft: '#F3DDD2' },
  selfcare:{ name: '自分磨き・休息',  color: '#D2A0A8', colorSoft: '#F3E2E4' },
  hobby:   { name: '趣味',            color: '#A693C0', colorSoft: '#E8E1F0' },
  kids:    { name: '育児',            color: '#E3C567', colorSoft: '#F7EEDA' }
};
const GENRE_KEYS = Object.keys(GENRES);
const PACK_COST = 100;

/* レアリティごとの排出率と変換レート */
const RARITY_RATE = { N: 0.70, R: 0.25, SR: 0.05 };
const CONVERT_RATE = { N: 10, R: 30, SR: 100 };

/* 暗号化カードデータ: 先頭12バイトがIV、以降は GCM ciphertext+tag */
const _TD_ENC = '${blob}';

let CARDS = [];
async function decryptCards() {
  const { aesKey } = await deriveKeys();
  const raw = Uint8Array.from(atob(_TD_ENC), (ch) => ch.charCodeAt(0));
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, aesKey, raw.slice(12));
  CARDS = JSON.parse(new TextDecoder().decode(pt)).cards;
}

function cardsByGenre(genre) {
  return CARDS.filter((c) => c.genre === genre);
}

function cardById(id) {
  return CARDS.find((c) => c.id === id) || null;
}
`;
fs.writeFileSync(path.join(root, 'js/cards.js'), newCards);

/* --- inject fragments --- */
fs.appendFileSync(path.join(root, 'js/db.js'), `\n/* integrity key fragments (leveled obfuscation) */\nconst _k1 = '${k1}';\n`);
fs.appendFileSync(path.join(root, 'js/app.js'), `\nconst _k2 = '${k2}';\n`);
fs.appendFileSync(path.join(root, 'js/svg.js'), `\nconst _k3 = '${k3}';\n`);

/* --- sw.js: new asset names + version bump --- */
let sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
sw = sw.replace("const VERSION = 'v3';", "const VERSION = 'v4';");
for (const [oldN, newN] of Object.entries(IMG_MAP)) {
  sw = sw.replaceAll(`./img/cards/${oldN}.png`, `./img/cards/${newN}`);
}
fs.writeFileSync(path.join(root, 'sw.js'), sw);

console.log('IMG_MAP=' + JSON.stringify(IMG_MAP));
console.log('enc blob bytes=' + blob.length);
console.log('OK');
