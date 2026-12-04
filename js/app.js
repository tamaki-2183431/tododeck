/* ToDoDeck - UI & 画面ロジック */
'use strict';

/* ===== 状態 ===== */
let ST = null; // {tasks, occurrences, packs, owned, histories, balances, deficit, settings}
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._tm);
  t._tm = setTimeout(() => t.classList.remove('show'), 2200);
}

/* 効果音（WebAudio・軽量ビープ。ファイル不要） */
let AC = null;
function beep(kind) {
  if (!ST || !ST.settings.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const seq = kind === 'sr' ? [[660, 0], [880, .12], [1175, .24], [1568, .38]]
      : kind === 'r' ? [[660, 0], [988, .15]]
      : kind === 'done' ? [[784, 0], [1047, .1]]
      : [[523, 0]];
    seq.forEach(([f, t]) => {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.001, AC.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.18, AC.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + t + 0.3);
      o.connect(g); g.connect(AC.destination);
      o.start(AC.currentTime + t); o.stop(AC.currentTime + t + 0.35);
    });
  } catch (e) { /* 音声不可の環境では無視 */ }
}

/* ===== 画面切替 ===== */
function showScreen(id) {
  $$('.screen').forEach((s) => s.classList.remove('active'));
  $(`#screen-${id}`).classList.add('active');
  $$('.bottom-nav button').forEach((b) => b.classList.toggle('active', b.dataset.screen === id));
  window.scrollTo(0, 0);
  if (id === 'home') renderHome();
  if (id === 'cards') renderCards();
  if (id === 'records') renderRecords();
  if (id === 'settings') renderSettings();
  if (id === 'tasks') renderTasks();
}

/* ===== ホーム ===== */
function todayOccurrences() {
  const today = todayKey();
  return Object.values(ST.occurrences).filter((o) => {
    if (o.date === today) return true;
    // 期限日なしの未完了タスクも今日のリストに表示する
    const t = ST.tasks[o.taskId];
    return o.status === 'pending' && t && !t.repeat && !t.dueDate;
  });
}

function renderHome() {
  const p = jstParts();
  $('#home-date').textContent = `${Number(p.y)}年${Number(p.m)}月${Number(p.d)}日 (${['日', '月', '火', '水', '木', '金', '土'][dateKeyToDate(todayKey()).getDay()]})`;
  const todays = todayOccurrences();
  const done = todays.filter((o) => o.status === 'done').length;
  const rate = todays.length ? Math.round((done / todays.length) * 100) : 0;
  $('#home-progress').textContent = `${done} / ${todays.length}`;
  $('#home-rate').textContent = `達成率 ${rate}%`;
  $('#home-progress-bar').style.width = `${rate}%`;

  // ジャンル別ポイント & 次のパックまで
  const gp = $('#home-genres');
  gp.innerHTML = '';
  GENRE_KEYS.forEach((gk) => {
    const g = GENRES[gk];
    const bal = ST.balances[gk] || 0;
    const def = ST.deficit[gk] || 0;
    const shown = bal; // 不足返済済みの表示残高
    const toNext = PACK_COST - (shown % PACK_COST);
    const pct = (shown % PACK_COST === 0 && shown > 0) ? 100 : (shown % PACK_COST);
    const row = document.createElement('div');
    row.className = 'gp-row';
    row.innerHTML = `
      <div class="gp-label"><span class="gp-dot" style="background:${g.color}"></span>${g.name}</div>
      <div class="gp-track"><div class="gp-fill" style="width:${pct}%;background:${g.color}"></div></div>
      <div class="gp-val">${def > 0 ? `<span class="deficit-note">不足${def}pt</span> ` : ''}<b>${shown}pt</b>／あと${toNext}pt</div>`;
    gp.appendChild(row);
  });

  // 所持パック
  const unopened = ST.packs.filter((pk) => !pk.openedAt).length;
  $('#home-pack-count').textContent = unopened;
  $('#entry-packs').style.display = unopened > 0 ? '' : 'none';

  // 今日のタスクリスト（上下限カット: 未完了→完了）
  const list = $('#home-today-tasks');
  list.innerHTML = '';
  const sorted = todays.sort((a, b) => (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0) || a.id.localeCompare(b.id));
  if (!sorted.length) {
    list.innerHTML = '<div class="empty-note">今日のタスクはまだありません<br>下の「タスク」から追加できます</div>';
  }
  sorted.slice(0, 8).forEach((o) => list.appendChild(taskItemEl(o, true)));
  if (sorted.length > 8) {
    const more = document.createElement('div');
    more.className = 'empty-note';
    more.textContent = `ほか ${sorted.length - 8} 件はタスク画面で`;
    list.appendChild(more);
  }
  renderBackupBanner();
}

/* タスク1行のDOM生成 */
function taskItemEl(occ, simple) {
  const task = ST.tasks[occ.taskId];
  const el = document.createElement('div');
  el.className = `task-item ${occ.status === 'done' ? 'done' : ''} ${occ.status === 'expired' ? 'expired' : ''}`;
  el.style.borderLeftColor = occ.status === 'expired' ? '#C9B8A6' : GENRES[task.genre].color;
  const sub = [];
  if (task.dueTime) sub.push(`期限 ${occ.date.slice(5).replace('-', '/')} ${task.dueTime}`);
  else sub.push(`期限 ${occ.date.slice(5).replace('-', '/')}`);
  sub.push(`${task.minutes}分・${pointsFor(task.minutes)}pt`);
  if (task.repeat) sub.push(repeatLabel(task.repeat));
  if (occ.status === 'expired') sub.push('<span class="over">期限切れ（ポイント対象外）</span>');
  el.innerHTML = `
    <div class="t-check">✓</div>
    <div class="t-main">
      <div class="t-name"></div>
      <div class="t-sub">${sub.map((s) => `<span>${s}</span>`).join('')}</div>
    </div>
    <div class="t-pts">${occ.status === 'done' ? `+${occ.points}pt` : ''}</div>`;
  el.querySelector('.t-name').textContent = task.name;
  el.addEventListener('click', () => onTaskTap(occ.id));
  return el;
}

function repeatLabel(rep) {
  if (!rep) return '';
  const WD = ['日', '月', '火', '水', '木', '金', '土'];
  if (rep.type === 'daily') return '毎日';
  if (rep.type === 'weekdays') return '平日のみ';
  const ds = (rep.days || []).map((d) => WD[d]).join('・');
  return rep.type === 'weekly' ? `毎週 ${ds}` : `${ds}`;
}

function onTaskTap(occId) {
  const occ = ST.occurrences[occId];
  if (!occ) return;
  if (occ.status === 'done') {
    // 完了 → 取り消し確認
    if (confirm('このタスクの完了を取り消しますか？\n獲得したポイントは差し引かれます（パック・カードは取り消されません）。')) {
      const r = undoOccurrence(ST, occId);
      if (r.ok) {
        persistState(ST).then(() => {
          toast(r.shortage > 0 ? `ポイントを差し引きました（不足 ${r.shortage}pt を内部管理）` : `完了を取り消しました（-${r.points}pt）`);
          refreshAll();
        });
      }
    }
    return;
  }
  if (occ.status === 'expired') { toast('期限切れのタスクはポイント対象外です'); return; }
  // ワンタップ完了
  const r = completeOccurrence(ST, occId);
  if (r.ok) {
    persistState(ST).then(() => {
      beep('done');
      let msg = `+${r.points}pt 獲得！`;
      if (r.packs > 0) msg += `\n${GENRES[ST.tasks[occ.taskId].genre].name}のパックを ${r.packs} 個獲得！`;
      toast(msg);
      refreshAll();
    });
  }
}

/* ===== タスク画面 ===== */
let taskFilter = 'pending'; // pending | done | all
function renderTasks() {
  const list = $('#task-list');
  list.innerHTML = '';
  const occs = Object.values(ST.occurrences).filter((o) => {
    if (taskFilter === 'pending') return o.status === 'pending';
    if (taskFilter === 'done') return o.status === 'done';
    return true;
  });
  occs.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id.localeCompare(b.id)));
  $$('.task-filter .chip').forEach((c) => c.classList.toggle('on', c.dataset.f === taskFilter));
  if (!occs.length) { list.innerHTML = `<div class="empty-note">${taskFilter === 'pending' ? '未完了のタスクはありません' : '該当するタスクはありません'}</div>`; return; }
  occs.slice(0, 120).forEach((o) => list.appendChild(taskItemEl(o)));
}

/* ===== タスクフォーム ===== */
let editingTaskId = null;
let taskFormReturn = 'tasks';
function openTaskForm(taskId) {
  editingTaskId = taskId || null;
  const f = $('#taskform');
  f.reset();
  $$('#genre-chips .chip').forEach((c) => c.classList.remove('on'));
  if (taskId) {
    const t = ST.tasks[taskId];
    f['t-name'].value = t.name;
    f['t-memo'].value = t.memo || '';
    const ms = $('#t-minutes');
    if (![...ms.options].some((o) => Number(o.value) === t.minutes)) {
      const o = document.createElement('option');
      o.value = t.minutes; o.textContent = `${t.minutes}分（既存設定）`;
      ms.appendChild(o);
    }
    ms.value = t.minutes;
    f['t-date'].value = t.dueDate || '';
    f['t-time'].value = t.dueTime || '';
    if (t.repeat) {
      f['t-repeat'].value = t.repeat.type;
      $$('#repeat-days .chip').forEach((c) => { c.classList.toggle('on', (t.repeat.days || []).includes(Number(c.dataset.d))); });
    } else f['t-repeat'].value = 'none';
    $(`#genre-chips .chip[data-g="${t.genre}"]`).classList.add('on');
    $('#repeat-days').style.display = (t.repeat && (t.repeat.type === 'weekly' || t.repeat.type === 'multi')) ? 'flex' : 'none';
    $('#taskform-title').textContent = 'タスクを編集';
    $('#btn-task-delete').style.display = '';
  } else {
    $('#taskform-title').textContent = '新しいタスク';
    $('#btn-task-delete').style.display = 'none';
    $('#genre-chips .chip[data-g="chores"]').classList.add('on');
    $('#t-minutes').value = 15;
    $('#repeat-days').style.display = 'none';
  }
  updatePtsPreview();
  showScreen('taskform');
}
function updatePtsPreview() {
  const m = Number($('#t-minutes').value) || 0;
  const v = m >= 15 && m <= 300 ? pointsFor(m) : null;
  $('#pts-preview').textContent = v ? `獲得ポイント: ${v}pt` : '予定工数を選択してください';
  $('#pts-preview').style.color = v ? '' : 'var(--danger)';
}
function selectedGenre() {
  const on = $('#genre-chips .chip.on');
  return on ? on.dataset.g : 'chores';
}
function saveTaskFromForm() {
  const f = $('#taskform');
  const name = f['t-name'].value.trim();
  const minutes = Number($('#t-minutes').value);
  if (!name) { toast('タスク名を入力してください'); return; }
  if (!(minutes >= 15 && minutes <= 300)) { toast('予定工数を選択してください'); return; }
  const repeatType = f['t-repeat'].value;
  let repeat = null;
  if (repeatType !== 'none') {
    const days = $$('#repeat-days .chip.on').map((c) => Number(c.dataset.d));
    if (repeatType === 'weekly' && days.length !== 1) { toast('毎週は曜日を1つ選んでください'); return; }
    if (repeatType === 'multi' && days.length < 1) { toast('曜日を1つ以上選んでください'); return; }
    repeat = repeatType === 'weekly' ? { type: 'weekly', days } : repeatType === 'multi' ? { type: 'multi', days } : { type: repeatType };
  }
  const dueDate = f['t-date'].value || null;
  const task = {
    id: editingTaskId || `t${Date.now()}_${Math.floor(Math.random() * 1e5)}`,
    name, genre: selectedGenre(), minutes,
    dueDate, dueTime: f['t-time'].value || null,
    repeat, memo: f['t-memo'].value.trim(),
    createdAt: editingTaskId ? (ST.tasks[editingTaskId].createdAt || Date.now()) : Date.now(),
    startDate: editingTaskId ? (ST.tasks[editingTaskId].startDate || todayKey()) : todayKey()
  };
  if (editingTaskId) {
    const old = ST.tasks[editingTaskId];
    // 編集: 未完了の未来の発生回を一旦削除して再生成（過去・完了分は保持）
    Object.values(ST.occurrences).forEach((o) => {
      if (o.taskId === old.id && o.status === 'pending' && o.date >= todayKey()) delete ST.occurrences[o.id];
    });
    delete ST.tasks[editingTaskId];
  }
  ST.tasks[task.id] = task;
  ensureOccurrencesForTask(ST, task, todayKey());
  expirePending(ST, todayKey(), nowHHMM());
  persistState(ST).then(() => { toast(editingTaskId ? 'タスクを更新しました' : 'タスクを登録しました'); refreshAll(); showScreen(taskFormReturn); });
}
function deleteTask() {
  if (!editingTaskId) return;
  if (!confirm('このタスクを削除しますか？\n（未完了の発生回・完了済みの発生回も削除されます）')) return;
  delete ST.tasks[editingTaskId];
  Object.values(ST.occurrences).forEach((o) => { if (o.taskId === editingTaskId) delete ST.occurrences[o.id]; });
  persistState(ST).then(() => { toast('タスクを削除しました'); refreshAll(); showScreen(taskFormReturn); });
}

/* ===== カード図鑑 ===== */
let cardFilterGenre = 'all';
let cardFilterRarity = 'all';
function renderCards() {
  const total = CARDS.length;
  const ownedKinds = Object.keys(ST.owned).length;
  $('#coll-rate').innerHTML = `<b>${Math.round((ownedKinds / total) * 100)}%</b><span class="muted">コンプリート率（${ownedKinds}/${total}種）</span>`;
  $('#coll-bar').style.width = `${(ownedKinds / total) * 100}%`;
  const grid = $('#card-grid');
  grid.innerHTML = '';
  const list = CARDS.filter((c) =>
    (cardFilterGenre === 'all' || c.genre === cardFilterGenre) &&
    (cardFilterRarity === 'all' || c.rarity === cardFilterRarity));
  list.forEach((c) => {
    const rec = ST.owned[c.id];
    const cell = document.createElement('div');
    cell.className = `cgrid-cell ${rec ? '' : 'unowned'}`;
    cell.innerHTML = `<img alt="${rec ? c.name + '｜' + c.act : '???'}" loading="lazy">`;
    cell.querySelector('img').src = rec ? CARD_FRONT_ART(c) : CARD_SILHOUETTE_ART(c);
    if (rec && rec.count > 1) {
      const b = document.createElement('div');
      b.className = 'dup-badge';
      b.textContent = `×${rec.count}`;
      cell.appendChild(b);
    }
    cell.addEventListener('click', () => openCardDetail(c.id));
    grid.appendChild(cell);
  });
}

/* カード詳細（表裏3D回転） */
function openCardDetail(cardId, fromOpen, convertAllowed) {
  const c = cardById(cardId);
  if (!c) return;
  const rec = ST.owned[cardId];
  const g = GENRES[c.genre];
  const canConvert = convertAllowed !== false && rec && rec.count > 1;
  $('#cd-card').dataset.cardId = cardId;
  $('#cd-card').classList.remove('flipped', 'sr-reveal');
  $('#cd-front').src = rec ? CARD_FRONT_ART(c) : CARD_SILHOUETTE_ART(c);
  $('#cd-back-art').src = rec ? CARD_BACK_ART(c) : CARD_SILHOUETTE_ART(c);
  $('#cd-back-content').style.display = (rec && c.imgBack) ? 'none' : '';
  $('#cd-back-name').textContent = rec ? `${c.name}｜${c.act}` : '？？？｜？？？';
  $('#cd-back-meta').innerHTML = `<span>${g.name}</span><span class="rarity-pill" style="background:${rarityColor(c.rarity)}">${c.rarity}</span><span>${rec ? `所持 ${rec.count}枚` : '未獲得'}</span>`;
  $('#cd-back-msg').textContent = rec ? c.msg : 'まだ獲得していないカードです。タスクをこなしてパックを開封しよう！';
  $('#cd-actions').innerHTML = '';
  if (canConvert) {
    const btn = document.createElement('button');
    btn.className = 'btn secondary';
    btn.textContent = `重複カードを変換（+${CONVERT_RATE[c.rarity]}pt）`;
    btn.addEventListener('click', () => {
      const pts = CONVERT_RATE[c.rarity];
      if (!confirm(`「${c.name}｜${c.act}」を1枚ポイントに変換しますか？\n変換レート: ${c.rarity} = ${pts}pt\n（${g.name}のポイント残高に加算されます）`)) return;
      const r = convertCard(ST, cardId);
      if (r.ok) {
        persistState(ST).then(() => { toast(`${pts}pt を${g.name}に加算しました`); closeOverlay(); refreshAll(); });
      } else if (r.reason === 'last-one') toast('最後の1枚は変換できません');
      else toast('変換できませんでした');
    });
    $('#cd-actions').appendChild(btn);
  }
  $('#overlay-card').style.display = 'flex';
}
function rarityColor(r) { return { N: '#8C7A64', R: '#4A6FA5', SR: '#A8842C' }[r] || '#8C7A64'; }
function closeOverlay() {
  $$('.overlay').forEach((o) => { o.style.display = 'none'; });
  $('#open-scene').style.display = 'none';
}

/* ===== パック画面 ===== */
function renderPacks() {
  const box = $('#pack-list');
  box.innerHTML = '';
  const unopened = ST.packs.filter((p) => !p.openedAt);
  GENRE_KEYS.forEach((gk) => {
    const cnt = unopened.filter((p) => p.genre === gk).length;
    if (!cnt) return;
    const g = GENRES[gk];
    const el = document.createElement('div');
    el.className = 'pack-item';
    el.innerHTML = `
      <div class="pack-visual" style="--pk1:${g.color};--pk2:${shade(g.color, -25)}">${g.name}パック</div>
      <div>
        <div style="font-weight:700">${g.name}</div>
        <div class="muted">未開封 ${cnt} パック</div>
      </div>
      <div class="pack-count-col"><div class="pcount">${cnt}</div><div class="muted">packs</div></div>`;
    el.addEventListener('click', () => startOpenFlow(gk));
    box.appendChild(el);
  });
  if (!unopened.length) box.innerHTML = '<div class="empty-note">所持パックはありません<br>タスクを完了して100pt貯めると自動獲得できます</div>';

  // 開封履歴
  const hist = $('#pack-history');
  hist.innerHTML = '';
  const opened = ST.packs.filter((p) => p.openedAt).sort((a, b) => b.openedAt - a.openedAt).slice(0, 30);
  if (!opened.length) hist.innerHTML = '<div class="empty-note">開封履歴はまだありません</div>';
  opened.forEach((p) => {
    const c = p.cardId ? cardById(p.cardId) : null;
    const g = GENRES[p.genre];
    const el = document.createElement('div');
    el.className = 'record-item';
    el.innerHTML = `<div class="r-head"><b>${g.name}パック</b><span class="muted">${fmtTs(p.openedAt)}</span></div>
      <div class="r-text">${c ? `「${c.name}｜${c.act}」(${c.rarity}) を獲得` : '???'}</div>`;
    hist.appendChild(el);
  });
}
function shade(hex, pct) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + pct)), g = Math.max(0, Math.min(255, ((n >> 8) & 255) + pct)), b = Math.max(0, Math.min(255, (n & 255) + pct));
  return `rgb(${r},${g},${b})`;
}
function fmtTs(ts) {
  const p = jstParts(ts);
  return `${Number(p.m)}/${Number(p.d)} ${p.hh}:${p.mm}`;
}

/* ===== ポイント画面 ===== */
function renderPoints() {
  const box = $('#point-balances');
  box.innerHTML = '';
  GENRE_KEYS.forEach((gk) => {
    const g = GENRES[gk];
    const bal = ST.balances[gk] || 0;
    const def = ST.deficit[gk] || 0;
    const pct = bal === 0 ? 0 : (bal % PACK_COST === 0 ? 100 : bal % PACK_COST);
    const el = document.createElement('div');
    el.className = 'point-row';
    el.innerHTML = `
      <div class="pr-genre"><span class="gp-dot" style="background:${g.color}"></span>${g.name}</div>
      <div class="pr-bar"><div class="gp-track"><div class="gp-fill" style="width:${pct}%;background:${g.color}"></div></div></div>
      <div class="pr-num"><b>${bal}pt</b><br>あと${PACK_COST - (bal % PACK_COST === 0 && bal > 0 ? 0 : bal % PACK_COST)}pt${def > 0 ? `<br><span class="deficit-note">不足 ${def}pt</span>` : ''}</div>`;
    box.appendChild(el);
  });
  const h = $('#point-history');
  h.innerHTML = '';
  const rel = ST.histories.filter((x) => ['task_done', 'task_undo', 'convert', 'pack_get'].includes(x.type)).slice(-60).reverse();
  if (!rel.length) h.innerHTML = '<div class="empty-note">履歴はまだありません</div>';
  rel.forEach((x) => h.appendChild(recordItemEl(x)));
}

/* ===== 記録画面 ===== */
let recordFilter = 'all';
function recordItemEl(x) {
  const el = document.createElement('div');
  el.className = 'record-item';
  const g = x.genre ? GENRES[x.genre].name : '';
  const col = { task_done: '#82917A', task_undo: '#B56A5A', expire: '#B3A48E', pack_get: '#C49A70', pack_open: '#4A6FA5', convert: '#A693C0' }[x.type] || '#999';
  el.innerHTML = `<div class="r-head">
      <span class="r-tag" style="background:${col}">${HISTORY_LABEL[x.type] || x.type}${g ? `・${g}` : ''}</span>
      <span class="muted">${fmtTs(x.ts)}</span></div>
    <div class="r-text">${x.text}</div>`;
  return el;
}
function renderRecords() {
  $$('.record-filter .chip').forEach((c) => c.classList.toggle('on', c.dataset.f === recordFilter));
  const groups = {
    all: null,
    task: ['task_done', 'task_undo'],
    expire: ['expire'],
    point: ['task_done', 'task_undo', 'convert', 'pack_get'],
    card: ['pack_open']
  };
  const types = groups[recordFilter];
  const list = ST.histories.filter((x) => !types || types.includes(x.type)).slice(-100).reverse();
  const box = $('#record-list');
  box.innerHTML = '';
  if (!list.length) box.innerHTML = '<div class="empty-note">履歴はまだありません</div>';
  list.forEach((x) => box.appendChild(recordItemEl(x)));
}

/* ===== 設定 ===== */
function renderSettings() {
  $('#set-sound').checked = ST.settings.sound;
  $('#set-effect').checked = ST.settings.effect;
  const lb = ST.settings.lastBackupAt;
  $('#last-backup').textContent = lb ? `最終バックアップ: ${fmtTs(lb)}（${new Date(lb).toLocaleDateString('ja-JP')}）` : '最終バックアップ: まだありません';
}

/* ===== バックアップ / 復元 ===== */
function daysSinceBackup() {
  const base = ST.settings.lastBackupAt || ST.settings.firstAt || Date.now();
  return Math.floor((Date.now() - base) / 86400000);
}
function renderBackupBanner() {
  const b = $('#backup-banner');
  if (daysSinceBackup() >= 30) {
    b.style.display = '';
  } else b.style.display = 'none';
}
function makeBackupJSON() {
  return {
    app: 'ToDoDeck', schema: 1, exportedAt: new Date().toISOString(),
    tasks: Object.values(ST.tasks),
    occurrences: Object.values(ST.occurrences),
    packs: ST.packs,
    owned: Object.values(ST.owned),
    histories: ST.histories,
    balances: ST.balances, deficit: ST.deficit, settings: ST.settings
  };
}
async function doBackup() {
  const sig = { mac: await hmacState(canonicalize(ST)) };
  const data = JSON.stringify(Object.assign(makeBackupJSON(), { sig }));
  const blob = new Blob([data], { type: 'application/json' });
  const p = jstParts();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `tododeck-backup-${p.y}${p.m}${p.d}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  ST.settings.lastBackupAt = Date.now();
  persistState(ST).then(() => { toast('バックアップ（JSON）を出力しました'); renderSettings(); renderBackupBanner(); });
}
function validateBackupJSON(data) {
  if (!data || typeof data !== 'object' || data.app !== 'ToDoDeck' || typeof data.schema !== 'number') return 'ファイル形式が違います';
  if (!Array.isArray(data.tasks) || !Array.isArray(data.occurrences) || !Array.isArray(data.packs) || !Array.isArray(data.owned) || !Array.isArray(data.histories)) return 'データ構造が不正です';
  if (typeof data.balances !== 'object' || typeof data.deficit !== 'object') return 'データ構造が不正です';
  for (const t of data.tasks) {
    if (!t.id || !t.name || !GENRES[t.genre] || !(t.minutes >= 1 && t.minutes <= 300)) return 'タスクデータが不正です';
  }
  return null;
}
function restoreFromFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try { data = JSON.parse(reader.result); } catch (e) { toast('JSONファイルを読み込めませんでした'); return; }
    const err = validateBackupJSON(data);
    if (err) { toast(`検証エラー: ${err}`); return; }
    const bakTs = data.exportedAt ? new Date(data.exportedAt).toLocaleString('ja-JP') : '不明';
    const taskN = data.tasks.length, cardN = Object.keys(data.owned).length;
    if (!confirm(`復元内容を確認してください:\n・タスク ${taskN} 件\n・カード所持 ${cardN} 種\n・バックアップ日時: ${bakTs}\n\n現在のデータはすべて上書きされます。よろしいですか？`)) return;
    const st = {
      tasks: {}, occurrences: {}, packs: data.packs, owned: {},
      histories: data.histories.map((h, i) => Object.assign({ id: i + 1 }, h)),
      balances: data.balances, deficit: data.deficit,
      settings: Object.assign(defaultSettings(), data.settings || {})
    };
    data.tasks.forEach((t) => { st.tasks[t.id] = t; });
    data.occurrences.forEach((o) => { st.occurrences[o.id] = o; });
    data.owned.forEach((r) => { st.owned[r.cardId] = r; });
    if (data.sig && data.sig.mac) {
      hmacState(canonicalize(st)).then((actual) => {
        if (actual !== data.sig.mac) { toast('バックアップの整合性検証に失敗しました（復元を中止しました）'); return; }
        doRestorePersist(st);
      });
    } else {
      doRestorePersist(st);
    }
  };
  reader.readAsText(file);
}
function doRestorePersist(st) {
  persistState(st).then(() => {
    addHistorySafe(st, 'restore', null, 0, 'バックアップからデータを復元しました');
    return persistState(st);
  }).then(() => {
    toast('復元が完了しました');
    location.reload();
  }).catch(() => toast('復元に失敗しました（既存データは変更されていません）'));
}
function addHistorySafe(st, type, genre, points, text) {
  st.histories.push({ ts: Date.now(), type, genre, points, text });
}

/* ===== パック開封フロー ===== */
let openTargetGenre = null;
function startOpenFlow(genre) {
  const unopened = ST.packs.filter((p) => !p.openedAt && p.genre === genre);
  if (!unopened.length) return;
  openTargetGenre = genre;
  const g = GENRES[genre];
  const sc = $('#open-scene');
  sc.style.setProperty('--pk1', g.color);
  sc.style.setProperty('--pk2', shade(g.color, -30));
  sc.style.display = 'flex';
  $('#open-stage').style.display = '';
  $('#open-result').style.display = 'none';
  const pk = $('#open-pack');
  pk.classList.add('float');
  const strip = $('#pack-strip');
  strip.classList.remove('torn');
  strip.style.transform = '';
  strip.style.opacity = '';
  $('#open-pack-label').textContent = `${g.name}パック`;
  $('#swipe-hint').style.display = '';
  $('#swipe-hint').textContent = 'パックの封を横にスワイプ！';
  sc.dataset.state = 'pack';
}
function doOpenPack() {
  // 単一トランザクション的に同期的に状態更新 → 永続化を先に完了させる（演出中に閉じても二重付与なし）
  const target = ST.packs.filter((p) => !p.openedAt && p.genre === openTargetGenre).sort((a, b) => a.id - b.id)[0];
  if (!target) { closeOpenScene(); return; }
  const r = openPack(ST, target.id);
  if (!r.ok) { closeOpenScene(); return; }
  persistState(ST).then(() => {
    showReveal(r.card, r.isNew);
    beep(r.card.rarity === 'SR' ? 'sr' : r.card.rarity === 'R' ? 'r' : 'done');
    $('#home-pack-count').textContent = ST.packs.filter((p) => !p.openedAt).length;
  });
}
function showReveal(card, isNew) {
  const sc = $('#open-scene');
  sc.dataset.state = 'reveal';
  if (card.rarity === 'SR') sc.classList.add('sr-reveal'); else sc.classList.remove('sr-reveal');
  $('#open-stage').style.display = 'none';
  $('#open-result').style.display = '';
  const c = cardById(card.id);
  $('#reveal-info').textContent = `${isNew ? 'NEW! ' : ''}${c.name}｜${c.act}（${c.rarity}）`;
  $('#reveal-flip').classList.remove('flipped');
  $('#reveal-front').src = CARD_FRONT_ART(c);
  $('#reveal-back-art').src = CARD_BACK_ART(c);
  $('#reveal-back-content').style.display = c.imgBack ? 'none' : '';
  $('#reveal-back-name').textContent = `${c.name}｜${c.act}`;
  $('#reveal-back-meta').innerHTML = `<span>${GENRES[c.genre].name}</span><span class="rarity-pill" style="background:${rarityColor(c.rarity)}">${c.rarity}</span>`;
  $('#reveal-back-msg').textContent = c.msg;
}
function spawnParticles() {
  const box = $('#open-scene .particles');
  box.innerHTML = '';
  for (let i = 0; i < 34; i++) {
    const p = document.createElement('div');
    p.className = 'pt';
    const size = 4 + Math.random() * 8;
    p.style.width = p.style.height = size + 'px';
    p.style.left = `${20 + Math.random() * 60}%`;
    p.style.top = `${40 + Math.random() * 20}%`;
    const dx = (Math.random() - 0.5) * 320, dy = -(60 + Math.random() * 220);
    p.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 0 },
      { opacity: 1, offset: 0.2 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0 }
    ], { duration: 900 + Math.random() * 700, delay: Math.random() * 250, easing: 'ease-out' });
    box.appendChild(p);
  }
  const flash = $('#reveal-flash');
  flash.classList.remove('on');
  requestAnimationFrame(() => flash.classList.add('on'));
}
function closeOpenScene() {
  const sc = $('#open-scene');
  sc.style.display = 'none';
  sc.classList.remove('sr-reveal');
  sc.dataset.state = '';
  $('#open-scene .particles').innerHTML = '';
  refreshAll();
}

/* 横スワイプで封を剥く（タッチ & マウス両対応） */
function bindSwipe() {
  const strip = $('#pack-strip');
  const scene = $('#open-scene');
  let startX = null, dx = 0;
  const start = (x) => { if (scene.dataset.state !== 'pack') return; startX = x; dx = 0; strip.style.transition = 'none'; };
  const move = (x) => {
    if (startX === null) return;
    dx = x - startX;
    strip.style.transform = `translateX(${dx}px) rotate(${dx * 0.05}deg)`;
  };
  const end = () => {
    if (startX === null) return;
    startX = null;
    if (scene.dataset.state !== 'pack') return;
    const w = strip.offsetWidth || 220;
    if (Math.abs(dx) > w * 0.55) {
      scene.dataset.state = 'tearing';
      if (!ST.settings.effect) { doOpenPack(); return; }
      strip.classList.add('torn');
      $('#swipe-hint').style.display = 'none';
      spawnParticles();
      setTimeout(doOpenPack, 480);
    } else {
      strip.style.transition = '';
      strip.style.transform = '';
      $('#swipe-hint').textContent = 'もう一度、封を横へスワイプ！';
    }
    dx = 0;
  };
  strip.addEventListener('touchstart', (e) => start(e.touches[0].clientX), { passive: true });
  strip.addEventListener('touchmove', (e) => move(e.touches[0].clientX), { passive: true });
  strip.addEventListener('touchend', end);
  strip.addEventListener('mousedown', (e) => {
    start(e.clientX);
    const mm = (ev) => move(ev.clientX);
    const mu = () => { end(); window.removeEventListener('mousemove', mm); window.removeEventListener('mouseup', mu); };
    window.addEventListener('mousemove', mm);
    window.addEventListener('mouseup', mu);
  });
}

/* ===== リフレッシュ ===== */
function refreshAll() {
  ensureOccurrencesForAll();
  expirePending(ST, todayKey(), nowHHMM());
  const active = $('.screen.active') ? $('.screen.active').id.replace('screen-', '') : 'home';
  if (active === 'home') renderHome();
  if (active === 'tasks') renderTasks();
  if (active === 'packs') renderPacks();
  if (active === 'points') renderPoints();
}
function ensureOccurrencesForAll() {
  const today = todayKey();
  Object.values(ST.tasks).forEach((t) => ensureOccurrencesForTask(ST, t, today));
}

/* ===== 初期化 & イベントバインド ===== */
function bindEvents() {
  $$('.bottom-nav button').forEach((b) => b.addEventListener('click', () => showScreen(b.dataset.screen)));
  $('#entry-packs').addEventListener('click', () => { renderPacks(); showScreen('packs'); });
  $('#entry-points').addEventListener('click', () => { renderPoints(); showScreen('points'); });
  $('#btn-packs-back').addEventListener('click', () => showScreen('home'));
  $('#btn-points-back').addEventListener('click', () => showScreen('home'));
  $('#fab-task').addEventListener('click', () => { taskFormReturn = 'tasks'; openTaskForm(null); });
  $('#btn-home-add').addEventListener('click', () => { taskFormReturn = 'home'; openTaskForm(null); });
  $('#btn-task-cancel').addEventListener('click', () => showScreen(taskFormReturn));
  $('#btn-task-save').addEventListener('click', saveTaskFromForm);
  $('#btn-task-delete').addEventListener('click', deleteTask);
  $$('.task-filter .chip').forEach((c) => c.addEventListener('click', () => { taskFilter = c.dataset.f; renderTasks(); }));
  $$('.record-filter .chip').forEach((c) => c.addEventListener('click', () => { recordFilter = c.dataset.f; renderRecords(); }));

  // ジャンル選択チップ
  const gc = $('#genre-chips');
  GENRE_KEYS.forEach((gk) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dataset.g = gk;
    b.innerHTML = `<span class="gp-dot" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${GENRES[gk].color};margin-right:5px;vertical-align:middle"></span>${GENRES[gk].name}`;
    b.addEventListener('click', () => { $$('#genre-chips .chip').forEach((x) => x.classList.remove('on')); b.classList.add('on'); });
    gc.appendChild(b);
  });
  // 予定工数プルダウン（15分刻み・300分まで）
  const ms = $('#t-minutes');
  ms.innerHTML = '';
  for (let m = 15; m <= 300; m += 15) {
    const o = document.createElement('option');
    o.value = m; o.textContent = `${m}分`;
    ms.appendChild(o);
  }
  ms.value = 15;
  ms.addEventListener('change', updatePtsPreview);
  // 曜日チップ（繰り返し）
  const rd = $('#repeat-days');
  ['日', '月', '火', '水', '木', '金', '土'].forEach((w, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dataset.d = i;
    b.textContent = w;
    b.addEventListener('click', () => b.classList.toggle('on'));
    rd.appendChild(b);
  });
  $('#taskform')['t-repeat'].addEventListener('change', (e) => {
    const v = e.target.value;
    rd.style.display = (v === 'weekly' || v === 'multi') ? 'flex' : 'none';
    if (v === 'weekly') $$('#repeat-days .chip').forEach((c) => c.classList.remove('on'));
  });

  // 図鑑フィルタ
  const gf = $('#genre-filter');
  const mkChip = (label, val, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = label;
    b.dataset.v = val;
    b.addEventListener('click', () => fn(val));
    return b;
  };
  [['all', 'すべて']].concat(GENRE_KEYS.map((k) => [k, GENRES[k].name])).forEach(([k, label]) => {
    gf.appendChild(mkChip(label, k, (v) => { cardFilterGenre = v; syncCardFilters(); renderCards(); }));
  });
  const rf = $('#rarity-filter');
  [['all', '全レアリティ'], ['N', 'N'], ['R', 'R'], ['SR', 'SR']].forEach(([k, label]) => {
    rf.appendChild(mkChip(label, k, (v) => { cardFilterRarity = v; syncCardFilters(); renderCards(); }));
  });
  function syncCardFilters() {
    $$('#genre-filter .chip').forEach((c) => c.classList.toggle('on', c.dataset.v === cardFilterGenre));
    $$('#rarity-filter .chip').forEach((c) => c.classList.toggle('on', c.dataset.v === cardFilterRarity));
  }
  syncCardFilters();

  // カード詳細
  $('#cd-card').addEventListener('click', () => $('#cd-card').classList.toggle('flipped'));
  $('#btn-cd-close').addEventListener('click', closeOverlay);

  // 開封
  bindSwipe();
  $('#btn-open-close').addEventListener('click', closeOpenScene);
  $('#btn-open-skip').addEventListener('click', () => {
    const st = $('#open-scene').dataset.state;
    if (st === 'pack' || st === 'tearing') doOpenPack();
    else if (st === 'reveal') closeOpenScene();
  });
  $('#reveal-flip').addEventListener('click', () => $('#reveal-flip').classList.toggle('flipped'));

  // 設定
  $('#set-sound').addEventListener('change', (e) => { ST.settings.sound = e.target.checked; persistState(ST); });
  $('#set-effect').addEventListener('change', (e) => { ST.settings.effect = e.target.checked; persistState(ST); });
  $('#btn-backup').addEventListener('click', doBackup);
  $('#file-restore').addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) restoreFromFile(e.target.files[0]);
    e.target.value = '';
  });
}

async function initApp() {
  ST = await loadState();
  if (!ST.settings.firstAt) ST.settings.firstAt = Date.now();
  await decryptCards();
  // 改ざん検知（HMAC署名が一致しない場合は隔離して価値データを初期化）
  const sigRec = await getSig();
  if (sigRec && sigRec.mac) {
    const actual = await hmacState(canonicalize(ST));
    if (actual !== sigRec.mac) {
      await metaSet('quarantine', { at: Date.now(), oldMac: sigRec.mac, snapshot: { owned: Object.keys(ST.owned).length, bal: ST.balances, packs: ST.packs.length } });
      ST.balances = {}; ST.deficit = {}; ST.packs = []; ST.owned = {};
      ST.histories.push({ ts: Date.now(), type: 'tamper', genre: null, points: 0, text: 'データの整合性を確認できなかったため、初期化しました' });
    }
  }
  ensureOccurrencesForAll();
  const expiredN = expirePending(ST, todayKey(), nowHHMM());
  await persistState(ST);
  bindEvents();
  renderHome();
  showScreen('home');
  if (expiredN > 0) setTimeout(() => toast(`${expiredN}件のタスクが期限切れになりました（ポイント対象外）`), 600);
  // 日付が変わったら自動で再処理
  let lastDay = todayKey();
  setInterval(() => {
    if (todayKey() !== lastDay) { lastDay = todayKey(); refreshAll(); persistState(ST); }
  }, 60000);
}

document.addEventListener('DOMContentLoaded', () => {
  initApp().catch((e) => {
    console.error(e);
    document.body.insertAdjacentHTML('afterbegin', `<div style="padding:20px;color:#B56A5A">データの初期化に失敗しました: ${e}</div>`);
  });
});

const _k2 = 'f44da4d4cc643b02344b21f03df31aef';
