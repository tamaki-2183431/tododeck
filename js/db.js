/* ToDoDeck - IndexedDB データ層 & ドメインロジック */
'use strict';

const DB_NAME = 'tododeck';
const DB_VERSION = 1;

let _db = null;

function openDB() {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('tasks')) db.createObjectStore('tasks', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('occurrences')) db.createObjectStore('occurrences', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('packs')) db.createObjectStore('packs', { keyPath: 'id', autoIncrement: true });
      if (!db.objectStoreNames.contains('owned')) db.createObjectStore('owned', { keyPath: 'cardId' });
      if (!db.objectStoreNames.contains('history')) {
        const h = db.createObjectStore('history', { keyPath: 'id', autoIncrement: true });
        h.createIndex('ts', 'ts');
      }
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => { _db = req.result; resolve(_db); };
    req.onerror = () => reject(req.error);
  });
}

function tx(stores, mode, fn) {
  return openDB().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    const map = {};
    stores.forEach((s) => { map[s] = t.objectStore(s); });
    let result;
    try { result = fn(map, t); } catch (err) { reject(err); return; }
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('transaction aborted'));
  }));
}

const reqAsPromise = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

/* ---------- meta / 設定 ---------- */
function metaGet(key) {
  return tx(['meta'], 'readonly', (s) => reqAsPromise(s.meta.get(key)));
}
function metaSet(key, value) {
  return tx(['meta'], 'readwrite', (s) => s.meta.put({ key, value }));
}

function defaultSettings() {
  return { sound: true, effect: true, fontSize: 'm', lastBackupAt: null, firstAt: Date.now() };
}
function getSettings() {
  return metaGet('settings').then((v) => Object.assign(defaultSettings(), unwrap(v)));
}
function saveSettings(s) { return metaSet('settings', s); }
function getSig() { return metaGet('sig').then(unwrap); }

/* ---------- 日付ユーティリティ（JST基準） ---------- */
function jstParts(d) {
  const dt = d ? new Date(d) : new Date();
  const f = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const p = {};
  f.formatToParts(dt).forEach(({ type, value }) => { p[type] = value; });
  return { y: p.year, m: p.month, d: p.day, hh: p.hour === '24' ? '00' : p.hour, mm: p.minute };
}
function todayKey() { const p = jstParts(); return `${p.y}-${p.m}-${p.d}`; }
function nowHHMM() { const p = jstParts(); return `${p.hh}:${p.mm}`; }
function tsDayKey(ts) { const p = jstParts(new Date(ts)); return `${p.y}-${p.m}-${p.d}`; }
function dateKeyToDate(key) { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); }
function dateToDateKey(dt) {
  const y = dt.getFullYear(), m = String(dt.getMonth() + 1).padStart(2, '0'), d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
function addDays(key, n) { const dt = dateKeyToDate(key); dt.setDate(dt.getDate() + n); return dateToDateKey(dt); }
function dayOfWeek(key) { return dateKeyToDate(key).getDay(); } // 0=日

/* ---------- ポイント計算 ---------- */
function pointsFor(minutes) {
  return Math.min(20, Math.max(1, Math.ceil(minutes / 15)));
}

/* ---------- 残高・不足ポイント ---------- */
function unwrap(v) { return (v && typeof v === 'object' && 'value' in v) ? (v.value || {}) : (v || {}); }
function getBalances() { return metaGet('balances').then(unwrap); }
function getDeficit() { return metaGet('deficit').then(unwrap); }

function packCount(balances, deficit, genre) {
  // 残高は不足ポイント返済後の値を表示基準にする
  const b = (balances[genre] || 0) - (deficit[genre] || 0);
  return b;
}

/* ポイント加算（不足ポイント返済込み）。returns {balance, packs} */
function addPoints(state, genre, pts) {
  const bal = state.balances;
  const def = state.deficit;
  bal[genre] = (bal[genre] || 0) + pts;
  const d = def[genre] || 0;
  if (d > 0) {
    const repay = Math.min(d, bal[genre]);
    def[genre] = d - repay;
    bal[genre] = bal[genre] - repay; // 表示残高から返済分を控える
  }
  let packs = 0;
  while (bal[genre] >= PACK_COST) { bal[genre] -= PACK_COST; packs++; }
  return { balance: bal[genre], packs };
}

/* ポイント差し引き（残高不足分は不足ポイントへ）。returns {balance, shortage} */
function subtractPoints(state, genre, pts) {
  const bal = state.balances;
  const def = state.deficit;
  bal[genre] = (bal[genre] || 0) - pts;
  let shortage = 0;
  if (bal[genre] < 0) { shortage = -bal[genre]; bal[genre] = 0; def[genre] = (def[genre] || 0) + shortage; }
  return { balance: bal[genre], shortage };
}

/* ---------- 履歴 ---------- */
function addHistory(state, type, genre, points, text) {
  state.histories.push({ ts: Date.now(), type, genre: genre || null, points: points || 0, text: text || '' });
}
const HISTORY_LABEL = {
  task_done: 'タスク完了', task_undo: '完了取り消し', expire: '期限切れ',
  pack_get: 'パック獲得', pack_open: 'パック開封', convert: '重複カード変換', restore: 'データ復元', tamper: '整合性エラー'
};

/* ---------- タスク & 繰り返し ---------- */
function repeatMatchesDay(rep, dateKey) {
  const dow = dayOfWeek(dateKey);
  if (!rep) return false;
  if (rep.type === 'daily') return true;
  if (rep.type === 'weekdays') return dow >= 1 && dow <= 5;
  if (rep.type === 'weekly' || rep.type === 'multi') return (rep.days || []).includes(dow);
  return false;
}

function occurrenceId(taskId, dateKey) { return `${taskId}::${dateKey}`; }

/* 発生回を今日まで生成（未生成分のみ）。非繰り返しタスクは期限日に1回。 */
function ensureOccurrencesForTask(state, task, today) {
  let created = 0;
  if (!task.repeat) {
    if (!task.dueDate) {
      // 期限日なしタスク: 作成日の発生回として管理（期限切れにならない）
      const day = task.startDate || todayKey();
      const id = occurrenceId(task.id, day);
      if (!state.occurrences[id]) {
        state.occurrences[id] = { id, taskId: task.id, date: day, status: 'pending', doneAt: null, points: 0 };
        created++;
      }
      return created;
    }
    const id = occurrenceId(task.id, task.dueDate);
    if (!state.occurrences[id]) {
      state.occurrences[id] = { id, taskId: task.id, date: task.dueDate, status: 'pending', doneAt: null, points: 0 };
      created++;
    }
    return created;
  }
  let cur = task.startDate || todayKey();
  if (cur > today) return 0;
  // 無限ループ防止: 生成開始点から今日まで（最大400日）
  let guard = 0;
  while (cur <= today && guard++ < 400) {
    if (repeatMatchesDay(task.repeat, cur)) {
      const id = occurrenceId(task.id, cur);
      if (!state.occurrences[id]) {
        state.occurrences[id] = { id, taskId: task.id, date: cur, status: 'pending', doneAt: null, points: 0 };
        created++;
      }
    }
    cur = addDays(cur, 1);
  }
  return created;
}

/* タスク更新後の発生回同期（手動編集・JSON更新で共通の経路にする）。
   非繰り返し: 完了済みを除き、期限日（期限なしは開始日）と日付が一致しない発生回を作り直す。
   期限切れ（expired）の発生回も削除対象にするため、期限変更が一覧・期限切れ判定・並び順に反映される。
   繰り返し: 未完了の今日以降の発生回を削除して再生成（過去・完了分は保持）。 */
function syncOccurrencesForTask(state, task, today, nowTime) {
  const target = task.repeat ? null : (task.dueDate || task.startDate || todayKey());
  Object.values(state.occurrences).forEach((o) => {
    if (o.taskId !== task.id || o.status === 'done') return;
    if (task.repeat) { if (o.status === 'pending' && o.date >= today) delete state.occurrences[o.id]; }
    else if (o.date !== target) delete state.occurrences[o.id];
  });
  ensureOccurrencesForTask(state, task, today);
  expirePending(state, today, nowTime);
}

/* 起動時の自己修復: 旧バージョンで期限を更新したデータ等で、非繰り返しタスクの発生回が
   期限日（または開始日）と不一致のまま残っている場合を削除して作り直す。完了済みは保持。 */
function reconcileOccurrences(state, today, nowTime) {
  let n = 0;
  Object.values(state.tasks).forEach((task) => {
    if (task.repeat) return;
    const target = task.dueDate || task.startDate || todayKey();
    Object.values(state.occurrences).forEach((o) => {
      if (o.taskId !== task.id || o.status === 'done' || o.date === target) return;
      delete state.occurrences[o.id];
      n++;
    });
    n += ensureOccurrencesForTask(state, task, today);
  });
  if (n > 0) expirePending(state, today, nowTime);
  return n;
}

/* 期限切れ確定（日付-only: 23:59 / 時刻指定: その時刻） */
function isExpired(occ, task, today, nowTime) {
  if (occ.status !== 'pending') return false;
  if (occ.date < today) {
    if (!task.repeat && !task.dueDate && !task.dueTime) return false; // 期限なしタスクは期限切れにしない
    return true;
  }
  if (occ.date === today && task.dueTime && nowTime > task.dueTime) return true;
  return false;
}

function expirePending(state, today, nowTime) {
  let n = 0;
  Object.values(state.occurrences).forEach((occ) => {
    if (occ.status !== 'pending') return;
    const task = state.tasks[occ.taskId];
    if (!task) { occ.status = 'expired'; n++; return; }
    if (isExpired(occ, task, today, nowTime)) {
      occ.status = 'expired';
      n++;
      addHistory(state, 'expire', task.genre, 0, `「${task.name}」が期限切れになりました`);
    }
  });
  return n;
}

/* ---------- 整合性（HMAC署名: 改ざん検知） ---------- */
let _derivedKeys = null;
async function deriveKeys() {
  if (_derivedKeys) return _derivedKeys;
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(_k1 + _k2 + _k3), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode('tododeck-key-v2'), iterations: 60000, hash: 'SHA-256' }, base, 512);
  const hmacKey = await crypto.subtle.importKey('raw', bits.slice(0, 32), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const aesKey = await crypto.subtle.importKey('raw', bits.slice(32, 64), 'AES-GCM', false, ['decrypt']);
  _derivedKeys = { hmacKey, aesKey };
  return _derivedKeys;
}
function _sortedPairs(arr) { return arr.map((x) => JSON.stringify(x)).sort(); }
/* 署名対象の正規化スナップショット（タイムスタンプ・設定は対象外） */
function canonicalize(st) {
  return JSON.stringify({
    v: 1,
    owned: _sortedPairs(Object.values(st.owned).map((r) => [r.cardId, r.count])),
    bal: _sortedPairs(Object.entries(st.balances || {})),
    def: _sortedPairs(Object.entries(st.deficit || {})),
    packs: _sortedPairs(st.packs.map((p) => [p.genre, p.openedAt ? 1 : 0])),
    occ: _sortedPairs(Object.values(st.occurrences).map((o) => [o.id, o.status, o.points])),
    tasks: _sortedPairs(Object.values(st.tasks).map((t) => [t.id, t.minutes, t.genre])),
    hist: [st.histories.length, st.histories.reduce((a, h) => a + (h.points || 0), 0)]
  });
}
async function hmacState(canonical) {
  try {
    const { hmacKey } = await deriveKeys();
    const mac = await crypto.subtle.sign('HMAC', hmacKey, new TextEncoder().encode(canonical));
    return Array.from(new Uint8Array(mac)).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch (e) { return null; } /* 非セキュアコンテキスト等では署名なしで動作 */
}

/* ---------- 状態ロード ---------- */
function loadState() {
  return openDB().then((db) => Promise.all([
    tx(['tasks'], 'readonly', (s) => reqAsPromise(s.tasks.getAll())),
    tx(['occurrences'], 'readonly', (s) => reqAsPromise(s.occurrences.getAll())),
    tx(['packs'], 'readonly', (s) => reqAsPromise(s.packs.getAll())),
    tx(['owned'], 'readonly', (s) => reqAsPromise(s.owned.getAll())),
    tx(['history'], 'readonly', (s) => reqAsPromise(s.history.getAll())),
    getBalances(), getDeficit(), getSettings()
  ]).then(([tasks, occs, packs, owned, histories, balances, deficit, settings]) => {
    const tmap = {};
    tasks.forEach((t) => { tmap[t.id] = t; });
    const omap = {};
    occs.forEach((o) => { omap[o.id] = o; });
    packs = packs.map((p) => (p.id == null ? { ...p, id: newPackId() } : p));
    const ownedMap = {};
    (Array.isArray(owned) ? owned : Object.values(owned || {})).forEach((r) => { if (r && r.cardId) ownedMap[r.cardId] = r; });
    return { tasks: tmap, occurrences: omap, packs, owned: ownedMap, histories, balances, deficit, settings };
  }));
}

/* 状態の永続化（全ストアを上書き同期） */
async function persistState(st) {
  const mac = await hmacState(canonicalize(st));
  return tx(['tasks', 'occurrences', 'packs', 'owned', 'history', 'meta'], 'readwrite', (s, t) => {
    ['tasks', 'occurrences', 'packs', 'owned', 'history'].forEach((name) => s[name].clear());
    Object.values(st.tasks).forEach((x) => s.tasks.put(x));
    Object.values(st.occurrences).forEach((x) => s.occurrences.put(x));
    st.packs.forEach((x) => s.packs.put(x));
    (Array.isArray(st.owned) ? st.owned.filter(Boolean) : Object.values(st.owned || {})).forEach((x) => s.owned.put(x));
    st.histories.forEach((x, i) => s.history.put(Object.assign({ id: i + 1 }, x)));
    s.meta.put({ key: 'balances', value: st.balances });
    s.meta.put({ key: 'deficit', value: st.deficit });
    s.meta.put({ key: 'settings', value: st.settings });
    s.meta.put({ key: 'sig', value: { v: 1, ts: Date.now(), mac } });
  });
}

/* ---------- タスク完了 / 取り消し ---------- */
function completeOccurrence(st, occId) {
  const occ = st.occurrences[occId];
  if (!occ || occ.status === 'done') return { ok: false, reason: 'already' };
  const task = st.tasks[occ.taskId];
  if (!task) return { ok: false, reason: 'no-task' };
  const pts = pointsFor(task.minutes);
  occ.status = 'done';
  occ.doneAt = Date.now();
  occ.points = pts;
  const r = addPoints(st, task.genre, pts);
  addHistory(st, 'task_done', task.genre, pts, `「${task.name}」を完了して ${pts}pt 獲得`);
  for (let i = 0; i < r.packs; i++) {
    st.packs.push({ id: newPackId(), genre: task.genre, acquiredAt: Date.now(), openedAt: null, cardId: null });
    addHistory(st, 'pack_get', task.genre, 0, `${GENRES[task.genre].name}のパックを自動獲得（100pt到達）`);
  }
  return { ok: true, points: pts, packs: r.packs, balance: r.balance };
}

function undoOccurrence(st, occId) {
  const occ = st.occurrences[occId];
  if (!occ || occ.status !== 'done') return { ok: false, reason: 'not-done' };
  const task = st.tasks[occ.taskId];
  if (!task) return { ok: false, reason: 'no-task' };
  const pts = occ.points;
  occ.status = 'pending';
  occ.doneAt = null;
  occ.points = 0;
  const r = subtractPoints(st, task.genre, pts);
  let text = `「${task.name}」の完了を取り消し（-${pts}pt）`;
  if (r.shortage > 0) text += ` ※不足ポイント ${r.shortage}pt として管理`;
  addHistory(st, 'task_undo', task.genre, -pts, text);
  return { ok: true, points: pts, shortage: r.shortage };
}

/* ---------- パック開封（単一トランザクションで二重付与防止） ---------- */
function newPackId() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function openPack(st, packId) {
  const pack = (packId && typeof packId === 'object') ? packId : st.packs.find((p) => p.id === packId);
  if (!pack || pack.openedAt) return { ok: false, reason: 'not-openable' };
  // レアリティ抽選（排出率）
  const roll = Math.random();
  const rarity = roll < RARITY_RATE.SR ? 'SR' : roll < RARITY_RATE.SR + RARITY_RATE.R ? 'R' : 'N';
  const pool = cardsByGenre(pack.genre).filter((c) => c.rarity === rarity);
  const card = pool[Math.floor(Math.random() * pool.length)];
  if (!card) return { ok: false, reason: 'no-card' };
  pack.openedAt = Date.now();
  pack.cardId = card.id;
  const ownedRec = st.owned[card.id];
  let isNew = false;
  if (ownedRec) ownedRec.count += 1;
  else { st.owned[card.id] = { cardId: card.id, count: 1, firstAt: Date.now() }; isNew = true; }
  addHistory(st, 'pack_open', pack.genre, 0, `${GENRES[pack.genre].name}パックから「${card.name}｜${card.act}」(${card.rarity}) を獲得`);
  return { ok: true, card, isNew };
}

/* ---------- 重複カード変換 ---------- */
function convertCard(st, cardId) {
  const rec = st.owned[cardId];
  const card = cardById(cardId);
  if (!rec || !card) return { ok: false, reason: 'no-card' };
  if (rec.count <= 1) return { ok: false, reason: 'last-one' };
  rec.count -= 1;
  const pts = CONVERT_RATE[card.rarity];
  const r = addPoints(st, card.genre, pts);
  addHistory(st, 'convert', card.genre, pts, `「${card.name}｜${card.act}」を変換して ${pts}pt 獲得`);
  for (let i = 0; i < r.packs; i++) {
    st.packs.push({ id: newPackId(), genre: card.genre, acquiredAt: Date.now(), openedAt: null, cardId: null });
    addHistory(st, 'pack_get', card.genre, 0, `${GENRES[card.genre].name}のパックを自動獲得（100pt到達）`);
  }
  return { ok: true, points: pts, balance: r.balance };
}

/* integrity key fragments (leveled obfuscation) */
const _k1 = 'd9ff0ec55ff9a3525efed6ff1e9b9c3c';
