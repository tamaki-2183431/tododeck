/* ===== AI連携（JSONインポート/エクスポート） v1.19 ===== */
const JSONIO_SCHEMA = 'tododeck-tasks';
const JSONIO_SCHEMA_VERSION = 1;
const JSONIO_MAX_TASKS = 100;

function jsonioNowISO() {
  return new Date(Date.now() + 9 * 3600e3).toISOString().replace('Z', '+09:00');
}
function jsonioNewId() {
  let id;
  do { id = `t${Date.now()}_${Math.floor(Math.random() * 1e5)}`; } while (ST.tasks[id]);
  return id;
}
function jsonioGenreKey(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (!s) return null;
  if (GENRES[s]) return s;
  for (const k of Object.keys(GENRES)) {
    if ((GENRES[k].name || '').trim() === s) return k;
  }
  return null;
}
function jsonioGenreNames() {
  return Object.keys(GENRES).map((k) => ({ key: k, name: GENRES[k].name }));
}
function jsonioValidDate(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v + 'T00:00:00').getTime());
}
function jsonioValidTime(v) {
  return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}
function jsonioValidateRepeat(r) {
  if (r == null || (typeof r === 'object' && !Array.isArray(r) && !r.type)) return null;
  if (typeof r !== 'object' || Array.isArray(r)) return '繰り返し設定はオブジェクトで指定してください';
  const t = r.type;
  if (t === 'none' || t == null) return null;
  if (!['daily', 'weekdays', 'weekly', 'multi'].includes(t)) return `繰り返し設定の種類が不正です（${JSON.stringify(t)}）`;
  if (t === 'weekly' || t === 'multi') {
    const d = r.days;
    if (!Array.isArray(d)) return '曜日（days配列）の指定がありません';
    if (d.some((x) => !Number.isInteger(x) || x < 0 || x > 6)) return '曜日の値が不正です（0〜6の整数）';
    if (t === 'weekly' && d.length !== 1) return '毎週（weekly）は曜日を1つ指定してください';
    if (t === 'multi' && d.length < 1) return '複数曜日（multi）は曜日を1つ以上指定してください';
  }
  return null;
}
function jsonioNormRepeat(r) {
  if (r == null) return null;
  const t = r.type;
  if (!t || t === 'none') return null;
  if (t === 'weekly' || t === 'multi') return { type: t, days: [...(r.days || [])] };
  return { type: t };
}
function jsonioRepeatJ(r) {
  const wd = ['日', '月', '火', '水', '木', '金', '土'];
  if (!r) return 'なし';
  if (r.type === 'daily') return '毎日';
  if (r.type === 'weekdays') return '平日のみ';
  if (r.type === 'weekly') return `毎週 ${(r.days || []).map((x) => wd[x]).join('・')}`;
  if (r.type === 'multi') return `複数曜日 ${(r.days || []).map((x) => wd[x]).join('・')}`;
  return r.type;
}

/* 1件のタスク検証。data=正規化データ / errors=致命的（取り込めない） / warnings=注意 */
function jsonioValidateTask(raw, mode, seenIds) {
  const errors = [];
  const warnings = [];
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { data: null, errors: [{ field: '', msg: 'タスクの形式が不正です（オブジェクトである必要があります）' }], warnings };
  }
  const d = {};
  if (typeof raw.name !== 'string' || !raw.name.trim()) errors.push({ field: 'タスク名', msg: 'タスク名は必須です' });
  else if (raw.name.trim().length > 50) warnings.push('タスク名が50文字を超えています');
  d.name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const gk = jsonioGenreKey(raw.genre);
  if (!gk) errors.push({ field: 'ジャンル', msg: `ジャンルが不正です（${JSON.stringify(raw.genre) ?? '値なし'}）。既存7ジャンルのIDまたは表示名で指定してください` });
  d.genre = gk;
  const m = raw.minutes;
  if (!Number.isInteger(m) || m < 15 || m > 300 || m % 15 !== 0) {
    errors.push({ field: '予定工数', msg: `予定工数が不正です（${JSON.stringify(m) ?? '値なし'}）。15〜300分を15分刻みで指定してください` });
  }
  d.minutes = m;
  if (raw.dueDate == null || raw.dueDate === '') d.dueDate = null;
  else if (jsonioValidDate(raw.dueDate)) d.dueDate = raw.dueDate;
  else errors.push({ field: '期限日', msg: `期限日が不正です（${JSON.stringify(raw.dueDate)}）。YYYY-MM-DD形式で指定してください` });
  if (raw.dueTime == null || raw.dueTime === '') d.dueTime = null;
  else if (jsonioValidTime(raw.dueTime)) d.dueTime = raw.dueTime;
  else errors.push({ field: '期限時刻', msg: `期限時刻が不正です（${JSON.stringify(raw.dueTime)}）。HH:MM形式（24時間制）で指定してください` });
  const rerr = jsonioValidateRepeat(raw.repeat);
  if (rerr) errors.push({ field: '繰り返し設定', msg: rerr });
  d.repeat = rerr ? null : jsonioNormRepeat(raw.repeat);
  if (raw.memo == null) d.memo = '';
  else if (typeof raw.memo !== 'string') errors.push({ field: 'メモ', msg: 'メモは文字列で指定してください' });
  else d.memo = raw.memo;
  if (raw.order == null) d.order = null;
  else if (!Number.isInteger(raw.order) || raw.order < 0) errors.push({ field: '並び順', msg: `並び順が不正です（${JSON.stringify(raw.order)}）。0以上の整数で指定してください` });
  else d.order = raw.order;
  d.updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : null;
  if (raw.id != null && raw.id !== '') {
    if (typeof raw.id !== 'string') errors.push({ field: '固有ID', msg: '固有IDは文字列で指定してください' });
    else if (seenIds.has(raw.id)) errors.push({ field: '固有ID', msg: `固有IDがJSON内で重複しています（${raw.id}）` });
    else d.id = raw.id;
  }
  if (mode === 'update' && !d.id) errors.push({ field: '固有ID', msg: '既存更新モードでは固有ID（id）が必須です' });
  return { data: d, errors, warnings };
}

function jsonioDiff(ex, d) {
  const out = [];
  const gn = (k) => (GENRES[k] ? GENRES[k].name : k);
  if (ex.name !== d.name) out.push(`タスク名: ${ex.name} → ${d.name}`);
  if (ex.genre !== d.genre) out.push(`ジャンル: ${gn(ex.genre)} → ${gn(d.genre)}`);
  if (ex.minutes !== d.minutes) out.push(`予定工数: ${ex.minutes}分 → ${d.minutes}分`);
  if ((ex.dueDate || null) !== (d.dueDate || null)) out.push(`期限日: ${ex.dueDate || 'なし'} → ${d.dueDate || 'なし'}`);
  if ((ex.dueTime || null) !== (d.dueTime || null)) out.push(`期限時刻: ${ex.dueTime || 'なし'} → ${d.dueTime || 'なし'}`);
  if (JSON.stringify(jsonioNormRepeat(ex.repeat)) !== JSON.stringify(d.repeat)) out.push(`繰り返し: ${jsonioRepeatJ(ex.repeat)} → ${jsonioRepeatJ(d.repeat)}`);
  if ((ex.memo || '') !== (d.memo || '')) out.push(`メモ: ${ex.memo || 'なし'} → ${d.memo || 'なし'}`);
  if (typeof d.order === 'number' && ex.order !== d.order) out.push(`並び順: ${ex.order ?? '未設定'} → ${d.order}`);
  return out;
}

function jsonioSummary(d) {
  return `${d.minutes ?? '?'}分・${GENRES[d.genre] ? GENRES[d.genre].name : '?'}・期限 ${d.dueDate || 'なし'}${d.dueTime ? ' ' + d.dueTime : ''}・繰り返し ${jsonioRepeatJ(d.repeat)}${d.memo ? '・メモあり' : ''}`;
}

let jsonioState = null;
let jsonioMode = 'new';

function jsonioParse(text, mode) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { return { fatal: 'JSONの形式が正しくありません。\n' + e.message }; }
  if (typeof obj !== 'object' || obj === null || Array.isArray(obj) || !Array.isArray(obj.tasks)) {
    return { fatal: 'JSONの構造が不正です。{"schema":"tododeck-tasks",...,"tasks":[...]} の形式が必要です' };
  }
  if (obj.schema != null && obj.schema !== JSONIO_SCHEMA) {
    return { fatal: `スキーマ名が違います（${obj.schema}）。"tododeck-tasks" を指定してください` };
  }
  const warnings = [];
  if (obj.schemaVersion != null && obj.schemaVersion > JSONIO_SCHEMA_VERSION) {
    warnings.push(`スキーマバージョン${obj.schemaVersion}は想定（${JSONIO_SCHEMA_VERSION}）より新しい形式のため、読み取れる範囲で取り込みます`);
  }
  if (obj.tasks.length > JSONIO_MAX_TASKS) return { fatal: `タスク数が多すぎます（${obj.tasks.length}件・上限${JSONIO_MAX_TASKS}件）` };
  if (!obj.tasks.length) return { fatal: 'tasks配列が空です' };
  const seenIds = new Set();
  const dupKeys = {};
  Object.values(ST.tasks).forEach((t) => { dupKeys[`${t.name}\u0000${t.genre}\u0000${t.minutes}`] = true; });
  const items = [];
  obj.tasks.forEach((raw) => {
    const v = jsonioValidateTask(raw, mode, seenIds);
    if (v.data && v.data.id) seenIds.add(v.data.id);
    const item = { data: v.data, errors: v.errors, warnings: v.warnings, include: false, editOpen: false, dup: false, conflict: false, diff: null, existingId: null };
    if (mode === 'new') {
      if (v.data && !v.errors.length) {
        const key = `${v.data.name}\u0000${v.data.genre}\u0000${v.data.minutes}`;
        if (dupKeys[key]) { item.dup = true; item.include = false; } else item.include = true;
      }
    } else if (v.data && v.data.id) {
      const ex = ST.tasks[v.data.id];
      if (ex) {
        item.existingId = v.data.id;
        item.diff = jsonioDiff(ex, v.data);
        item.include = !v.errors.length;
        if (ex.updatedAt && v.data.updatedAt && ex.updatedAt !== v.data.updatedAt) {
          item.conflict = true;
          item.include = false;
        }
      } else {
        item.errors.push({ field: '固有ID', msg: `固有ID「${v.data.id}」の既存タスクが見つかりません（新規登録は自動では行いません）` });
        item.include = false;
      }
    }
    items.push(item);
  });
  return { items, mode, warnings };
}

function jsonioRevalidate(it) {
  const st = jsonioState;
  const seenIds = new Set();
  st.items.forEach((o) => { if (o !== it && o.data && o.data.id) seenIds.add(o.data.id); });
  const v = jsonioValidateTask(it.data, st.mode, seenIds);
  it.data = v.data;
  it.errors = v.errors;
  it.warnings = v.warnings;
  it.dup = false; it.conflict = false; it.diff = null; it.existingId = null;
  if (st.mode === 'new') {
    if (it.data && !it.errors.length) {
      const key = `${it.data.name}\u0000${it.data.genre}\u0000${it.data.minutes}`;
      Object.values(ST.tasks).forEach((t) => { if (`${t.name}\u0000${t.genre}\u0000${t.minutes}` === key) it.dup = true; });
    }
  } else if (it.data && it.data.id) {
    const ex = ST.tasks[it.data.id];
    if (ex) {
      it.existingId = it.data.id;
      it.diff = jsonioDiff(ex, it.data);
      if (ex.updatedAt && it.data.updatedAt && ex.updatedAt !== it.data.updatedAt) it.conflict = true;
    } else {
      it.errors.push({ field: '固有ID', msg: `固有ID「${it.data.id}」の既存タスクが見つかりません（新規登録は自動では行いません）` });
    }
  }
  if (it.errors.length) it.include = false;
}

function jsonioMove(idx, dir) {
  const st = jsonioState;
  const j = idx + dir;
  if (j < 0 || j >= st.items.length) return;
  const tmp = st.items[idx];
  st.items[idx] = st.items[j];
  st.items[j] = tmp;
  renderJsonItems();
}

function jsonioItemRow(it, idx) {
  const wrap = document.createElement('div');
  wrap.className = 'ji-row';
  const canInclude = !it.errors.length;
  const head = document.createElement('div');
  head.className = 'ji-head';
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = it.include;
  cb.disabled = !canInclude;
  cb.addEventListener('change', () => { it.include = cb.checked; renderJsonItems(); });
  const main = document.createElement('div');
  main.className = 'ji-main';
  const nameEl = document.createElement('div');
  nameEl.className = 'ji-name';
  nameEl.textContent = it.data && it.data.name ? it.data.name : '（不正なタスク）';
  const subEl = document.createElement('div');
  subEl.className = 'ji-sub';
  subEl.textContent = it.data ? jsonioSummary(it.data) : '';
  main.appendChild(nameEl);
  main.appendChild(subEl);
  main.addEventListener('click', () => { if (it.data) { it.editOpen = !it.editOpen; renderJsonItems(); } });
  const btns = document.createElement('div');
  btns.className = 'ji-btns';
  [['▲', -1], ['▼', 1]].forEach(([label, dir]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', () => jsonioMove(idx, dir));
    btns.appendChild(b);
  });
  head.appendChild(cb);
  head.appendChild(main);
  head.appendChild(btns);
  wrap.appendChild(head);
  if (it.dup || it.conflict || (it.warnings && it.warnings.length)) {
    const bwrap = document.createElement('div');
    bwrap.className = 'ji-badges';
    if (it.dup) { const s = document.createElement('span'); s.className = 'ji-badge warn'; s.textContent = '重複の可能性（除外中・タップで編集/チェックで登録）'; bwrap.appendChild(s); }
    if (it.conflict) { const s = document.createElement('span'); s.className = 'ji-badge warn'; s.textContent = '競合: エクスポート後にアプリ側で変更されています（上書きする場合はチェック）'; bwrap.appendChild(s); }
    (it.warnings || []).forEach((w) => { const s = document.createElement('span'); s.className = 'ji-badge'; s.textContent = w; bwrap.appendChild(s); });
    wrap.appendChild(bwrap);
  }
  (it.errors || []).forEach((e) => {
    const el = document.createElement('div');
    el.className = 'ji-errline';
    el.textContent = `エラー[${e.field}]: ${e.msg}`;
    wrap.appendChild(el);
  });
  if (it.diff && it.diff.length) {
    const dEl = document.createElement('div');
    dEl.className = 'ji-diff';
    dEl.textContent = '変更内容:\n' + it.diff.join('\n');
    wrap.appendChild(dEl);
  } else if (it.diff && !it.diff.length) {
    const dEl = document.createElement('div');
    dEl.className = 'ji-diff';
    dEl.textContent = '変更なし（内容は同じです）';
    wrap.appendChild(dEl);
  }
  if (it.editOpen && it.data) wrap.appendChild(jsonioEditor(it));
  return wrap;
}

function jsonioEditor(it) {
  const d = it.data;
  const box = document.createElement('div');
  box.className = 'ji-edit';
  const row = (label, el) => {
    const r = document.createElement('label');
    r.className = 'ji-f';
    const s = document.createElement('span');
    s.textContent = label;
    r.appendChild(s);
    r.appendChild(el);
    return r;
  };
  const name = document.createElement('input');
  name.type = 'text';
  name.value = d.name || '';
  name.addEventListener('change', () => { d.name = name.value; jsonioRevalidate(it); });
  const genre = document.createElement('select');
  jsonioGenreNames().forEach((g) => { const o = document.createElement('option'); o.value = g.key; o.textContent = g.name; genre.appendChild(o); });
  if (d.genre) genre.value = d.genre;
  genre.addEventListener('change', () => { d.genre = genre.value; jsonioRevalidate(it); });
  const mins = document.createElement('select');
  for (let m = 15; m <= 300; m += 15) { const o = document.createElement('option'); o.value = m; o.textContent = `${m}分`; mins.appendChild(o); }
  if (d.minutes && d.minutes % 15 === 0 && d.minutes >= 15 && d.minutes <= 300) mins.value = d.minutes;
  mins.addEventListener('change', () => { d.minutes = Number(mins.value); jsonioRevalidate(it); });
  const date = document.createElement('input');
  date.type = 'date';
  date.value = d.dueDate || '';
  date.addEventListener('change', () => { d.dueDate = date.value || null; jsonioRevalidate(it); });
  const time = document.createElement('input');
  time.type = 'time';
  time.value = d.dueTime || '';
  time.addEventListener('change', () => { d.dueTime = time.value || null; jsonioRevalidate(it); });
  const rep = document.createElement('select');
  [['', '繰り返しなし'], ['daily', '毎日'], ['weekdays', '平日のみ'], ['weekly', '毎週（曜日指定）'], ['multi', '複数曜日']].forEach(([v, t]) => {
    const o = document.createElement('option'); o.value = v; o.textContent = t; rep.appendChild(o);
  });
  rep.value = d.repeat ? d.repeat.type : '';
  const daysBox = document.createElement('div');
  daysBox.className = 'ji-days';
  const wd = ['日', '月', '火', '水', '木', '金', '土'];
  wd.forEach((n, di) => {
    const c = document.createElement('button');
    c.type = 'button';
    c.className = 'chip' + (((d.repeat && d.repeat.days) || []).includes(di) ? ' on' : '');
    c.textContent = n;
    c.addEventListener('click', () => {
      const cur = (d.repeat && d.repeat.days) || [];
      const has = cur.includes(di);
      const nx = has ? cur.filter((x) => x !== di) : [...cur, di];
      if (rep.value === 'weekly') d.repeat = { type: 'weekly', days: [nx.length ? nx[nx.length - 1] : di] };
      else if (rep.value === 'multi') d.repeat = { type: 'multi', days: nx };
      jsonioRevalidate(it);
    });
    daysBox.appendChild(c);
  });
  rep.addEventListener('change', () => {
    d.repeat = rep.value ? { type: rep.value, days: (d.repeat && d.repeat.days) || [] } : null;
    jsonioRevalidate(it);
  });
  const memo = document.createElement('textarea');
  memo.rows = 2;
  memo.value = d.memo || '';
  memo.addEventListener('change', () => { d.memo = memo.value; jsonioRevalidate(it); });
  box.appendChild(row('タスク名', name));
  box.appendChild(row('ジャンル', genre));
  box.appendChild(row('予定工数', mins));
  box.appendChild(row('期限日', date));
  box.appendChild(row('期限時刻', time));
  box.appendChild(row('繰り返し', rep));
  box.appendChild(daysBox);
  box.appendChild(row('メモ', memo));
  return box;
}

function renderJsonScreen() {
  renderJsonItems();
}

function renderJsonItems() {
  const box = document.getElementById('json-items');
  const conf = document.getElementById('json-confirm');
  const totals = document.getElementById('ji-totals');
  const apply = document.getElementById('btn-json-apply');
  const st = jsonioState;
  if (!st) { conf.style.display = 'none'; return; }
  conf.style.display = 'block';
  document.getElementById('ji-confirm-title').textContent = st.mode === 'new' ? '新規追加するタスクの確認' : '既存タスクの更新確認';
  box.innerHTML = '';
  let cnt = 0;
  let sum = 0;
  st.items.forEach((it, i) => {
    box.appendChild(jsonioItemRow(it, i));
    if (it.include && !it.errors.length) { cnt += 1; sum += it.data.minutes || 0; }
  });
  const h = Math.floor(sum / 60);
  const mm = sum % 60;
  totals.textContent = `対象 ${cnt}件・合計予定工数 ${sum}分${h ? `（${h}時間${mm ? mm + '分' : ''}）` : ''}`;
  apply.textContent = st.mode === 'new' ? `${cnt}件を新規登録` : `${cnt}件を更新`;
  apply.disabled = cnt === 0;
  apply.style.opacity = cnt === 0 ? '.5' : '1';
}

async function jsonioApply() {
  const st = jsonioState;
  if (!st) return;
  const items = st.items.filter((it) => it.include && !it.errors.length);
  if (!items.length) return;
  let maxOrder = -1;
  Object.values(ST.tasks).forEach((t) => { if (typeof t.order === 'number') maxOrder = Math.max(maxOrder, t.order); });
  const iso = jsonioNowISO();
  try {
    if (st.mode === 'new') {
      items.forEach((it, i) => {
        const task = {
          id: jsonioNewId(),
          name: it.data.name,
          genre: it.data.genre,
          minutes: it.data.minutes,
          dueDate: it.data.dueDate,
          dueTime: it.data.dueTime,
          repeat: it.data.repeat,
          memo: it.data.memo,
          order: maxOrder + 1 + i,
          createdAt: Date.now(),
          startDate: todayKey(),
          updatedAt: iso
        };
        ST.tasks[task.id] = task;
        ensureOccurrencesForTask(ST, task, todayKey());
      });
    } else {
      items.forEach((it) => {
        const ex = ST.tasks[it.existingId];
        if (!ex) return;
        Object.assign(ex, {
          name: it.data.name,
          genre: it.data.genre,
          minutes: it.data.minutes,
          dueDate: it.data.dueDate,
          dueTime: it.data.dueTime,
          repeat: it.data.repeat,
          memo: it.data.memo,
          order: typeof it.data.order === 'number' ? it.data.order : ex.order,
          updatedAt: iso
        });
        Object.values(ST.occurrences).forEach((o) => {
          if (o.taskId === ex.id && o.status === 'pending' && o.date >= todayKey()) delete ST.occurrences[o.id];
        });
        ensureOccurrencesForTask(ST, ex, todayKey());
      });
    }
    const all = Object.values(ST.tasks).sort((a, b) =>
      ((a.order ?? 1e12) - (b.order ?? 1e12)) || ((a.createdAt || 0) - (b.createdAt || 0)) || a.id.localeCompare(b.id));
    all.forEach((t, i) => { t.order = i; });
    expirePending(ST, todayKey(), nowHHMM());
    await persistState(ST);
    toast(st.mode === 'new' ? `${items.length}件のタスクを登録しました` : `${items.length}件のタスクを更新しました`);
    jsonioState = null;
    document.getElementById('json-import-in').value = '';
    refreshAll();
    renderJsonItems();
  } catch (e) {
    toast('保存に失敗しました。データ保護のため最新の状態を読み込みます');
    setTimeout(() => location.reload(), 1200);
  }
}

function jsonioBuildExport() {
  const pend = {};
  Object.values(ST.occurrences).forEach((o) => { if (o.status === 'pending') pend[o.taskId] = true; });
  const tasks = Object.values(ST.tasks)
    .filter((t) => pend[t.id])
    .sort((a, b) => ((a.order ?? 1e12) - (b.order ?? 1e12)) || a.id.localeCompare(b.id))
    .map((t, i) => ({
      id: t.id,
      name: t.name,
      genre: t.genre,
      minutes: t.minutes,
      dueDate: t.dueDate || null,
      dueTime: t.dueTime || null,
      repeat: jsonioNormRepeat(t.repeat),
      memo: t.memo || '',
      order: i,
      updatedAt: t.updatedAt || null
    }));
  return JSON.stringify({ schema: JSONIO_SCHEMA, schemaVersion: JSONIO_SCHEMA_VERSION, exportedAt: jsonioNowISO(), tasks }, null, 2);
}

async function jsonioCopyExport() {
  const ta = document.getElementById('json-export-out');
  if (!ta.value) { toast('先に「JSONを作成」を実行してください'); return; }
  let ok = false;
  try { await navigator.clipboard.writeText(ta.value); ok = true; } catch (e) { /* フォールバックへ */ }
  if (!ok) {
    ta.focus();
    ta.select();
    try { ok = document.execCommand('copy'); } catch (e) { /* 失敗 */ }
  }
  toast(ok ? 'JSONをクリップボードにコピーしました' : 'コピーできませんでした。テキストを長押ししてコピーしてください');
  if (!ok) { ta.focus(); ta.select(); }
}

function jsonioSetMode(m) {
  jsonioMode = m;
  document.getElementById('ji-mode-new').classList.toggle('on', m === 'new');
  document.getElementById('ji-mode-update').classList.toggle('on', m === 'update');
}

/* 画面のバインド（DOM構築後に読み込まれる） */
document.getElementById('btn-json-back').addEventListener('click', () => showScreen('settings'));
document.getElementById('ji-mode-new').addEventListener('click', () => jsonioSetMode('new'));
document.getElementById('ji-mode-update').addEventListener('click', () => jsonioSetMode('update'));
document.getElementById('btn-json-parse').addEventListener('click', () => {
  const text = document.getElementById('json-import-in').value;
  const errBox = document.getElementById('json-parse-err');
  const res = jsonioParse(text, jsonioMode);
  if (res.fatal) {
    jsonioState = null;
    errBox.textContent = res.fatal;
    errBox.style.display = 'block';
    renderJsonItems();
    return;
  }
  jsonioState = { mode: jsonioMode, items: res.items };
  if (res.warnings && res.warnings.length) { errBox.textContent = res.warnings.join('\n'); errBox.style.display = 'block'; }
  else { errBox.style.display = 'none'; errBox.textContent = ''; }
  renderJsonItems();
});
document.getElementById('btn-json-apply').addEventListener('click', jsonioApply);
document.getElementById('btn-json-export').addEventListener('click', () => {
  document.getElementById('json-export-out').value = jsonioBuildExport();
  toast('未完了タスクをJSONに書き出しました');
});
document.getElementById('btn-json-copy').addEventListener('click', jsonioCopyExport);
