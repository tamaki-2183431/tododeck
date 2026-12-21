/* ToDoDeck - UI & 画面ロジック */
'use strict';

/* テストモード（?test=1 付きアクセス時のみ・状態変更なしの確認用） */
const TEST_MODE = new URLSearchParams(location.search).get('test') === '1';

/* ===== 状態 ===== */
let ST = null; // {tasks, occurrences, packs, owned, histories, balances, deficit, settings}
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

/* バージョン表示・更新確認（設定のアプリ情報カード） */
const APP_VERSION = 'v1.22（v52）';
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
async function onCheckUpdate() {
  if (!('serviceWorker' in navigator)) { toast('このブラウザは更新機能に対応していません'); return; }
  toast('更新を確認中…');
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) { toast('更新の確認に失敗しました（ページを再読込してください）'); return; }
    let found = false;
    reg.addEventListener('updatefound', () => {
      const w = reg.installing || reg.waiting;
      if (!w) return;
      found = true;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' || w.state === 'activated') {
          toast('新しいバージョンを適用します');
          setTimeout(() => location.reload(), 600);
        }
      });
    });
    await reg.update();
    setTimeout(() => { if (!found && document.getElementById('toast').textContent.includes('更新を確認中')) toast('すでに最新版です'); }, 2500);
  } catch (e) { toast('更新の確認に失敗しました'); }
}

function toast(msg, action) {
  const t = $('#toast');
  t.innerHTML = '';
  const m = document.createElement('div');
  m.className = 'toast-msg';
  m.textContent = msg;
  t.appendChild(m);
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-undo';
    b.textContent = action.label;
    b.addEventListener('click', () => { clearTimeout(t._tm); t.classList.remove('show'); action.fn(); });
    t.appendChild(b);
  }
  t.classList.add('show');
  clearTimeout(t._tm);
  t._tm = setTimeout(() => t.classList.remove('show'), action ? 5000 : 2200);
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
  if (id === 'json' && typeof renderJsonScreen === 'function') renderJsonScreen();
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
  ensureTaskOrders();
  const hord = (o) => (ST.tasks[o.taskId] && typeof ST.tasks[o.taskId].order === 'number') ? ST.tasks[o.taskId].order : 1e12;
  const sorted = todays.sort((a, b) => (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0) || hord(a) - hord(b) || a.id.localeCompare(b.id));
  if (!sorted.length) {
    list.innerHTML = '<div class="empty-note">今日のタスクはまだありません<br>右上の「＋追加」ボタンから登録できます<br><button class="chip" id="btn-empty-add" type="button" style="margin-top:10px">＋ タスクを追加</button></div>';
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
  if (occ.status === 'expired') sub.push('<span class="over">期限切れ</span>');
  el.innerHTML = `
    <div class="t-check">✓</div>
    <div class="t-main">
      <div class="t-name"></div>
      <div class="t-sub">${sub.map((s) => `<span>${s}</span>`).join('')}</div>
    </div>
    <div class="t-pts">${occ.status === 'done' ? `+${occ.points}pt` : ''}</div>`;
  el.querySelector('.t-name').textContent = task.name;
  el._occId = occ.id;
  // 左側チェックボックスのみ完了操作。それ以外のタップは編集モード。
  const chk = el.querySelector('.t-check');
  chk.addEventListener('click', (e) => { e.stopPropagation(); onTaskTap(occ.id); });
  el.addEventListener('click', () => {
    taskFormReturn = simple ? 'home' : 'tasks';
    openTaskForm(occ.taskId);
  });
  if (!simple) {
    const grip = document.createElement('div');
    grip.className = 't-grip';
    grip.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';
    grip.addEventListener('touchstart', (e) => startTaskDrag(e, el), { passive: false });
    el.appendChild(grip);
  }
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
  // 左側チェックボックス（.t-check）からの完了操作のみ。行の他部分は編集モードへ。
  const occ = ST.occurrences[occId];
  if (!occ) return;
  if (occ.status === 'done') { toast('このタスクは完了済みです'); return; }
  const r = completeOccurrence(ST, occId);
  if (r.ok) {
    persistState(ST).then(() => {
      beep('done');
      let msg = `+${r.points}pt 獲得！`;
      if (r.packs > 0) msg += `\n${GENRES[ST.tasks[occ.taskId].genre].name}のパックを ${r.packs} 個獲得！`;
      toast(msg, { label: '元に戻す', fn: () => undoFromToast(occId) });
      refreshAll();
    });
  }
}

/* 完了トーストの「元に戻す」（完了直後5秒間表示） */
function undoFromToast(occId) {
  const r = undoOccurrence(ST, occId);
  if (!r.ok) return;
  persistState(ST).then(() => {
    toast(r.shortage > 0 ? `ポイントを差し引きました（不足 ${r.shortage}pt を内部管理）` : `完了を取り消しました（-${r.points}pt）`);
    refreshAll();
  });
}

/* ===== タスク画面 ===== */
let taskFilter = 'today'; // pending | today | soon | done | all
function renderTasks() {
  const list = $('#task-list');
  list.innerHTML = '';
  const _today = todayKey();
  const _soon = addDays(_today, 7);
  const _isDoneToday = (o) => o.status === 'done' && o.doneAt && tsDayKey(o.doneAt) === _today;
  const occs = Object.values(ST.occurrences).filter((o) => {
    if (taskFilter === 'pending') return o.status === 'pending' || _isDoneToday(o);
    if (taskFilter === 'today') return (o.status !== 'done' || _isDoneToday(o)) && o.date <= _today;
    if (taskFilter === 'soon') return (o.status !== 'done' || _isDoneToday(o)) && o.date <= _soon;
    if (taskFilter === 'done') return o.status === 'done';
    return o.status !== 'done' || _isDoneToday(o);
  });
  ensureTaskOrders();
  const ord = (o) => (ST.tasks[o.taskId] && typeof ST.tasks[o.taskId].order === 'number') ? ST.tasks[o.taskId].order : 1e12;
  occs.sort((a, b) => ((a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0)) || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || ord(a) - ord(b) || a.id.localeCompare(b.id));
  $$('.task-filter .chip').forEach((c) => c.classList.toggle('on', c.dataset.f === taskFilter));
  if (!occs.length) { const _em = { pending: '未完了のタスクはありません', today: '今日中のタスクはありません', soon: '近日中（7日以内）のタスクはありません', done: '完了済みのタスクはありません' }; list.innerHTML = `<div class="empty-note">${_em[taskFilter] || '該当するタスクはありません'}</div>`; return; }
  occs.slice(0, 120).forEach((o) => list.appendChild(taskItemEl(o)));
}

/* ===== タスクフォーム ===== */
let editingTaskId = null;
let taskFormReturn = 'tasks';
const tf = (name) => document.querySelector('#taskform [name="' + name + '"]');
function openTaskForm(taskId) {
  editingTaskId = taskId || null;
  const f = $('#taskform');
  f.reset();
  $('#overlay-adv').style.display = 'none';
  { const _mta = tf('t-memo'); if (_mta) { _mta.classList.remove('memo-expanded'); const _mb = $('#btn-memo-expand'); if (_mb) _mb.textContent = '拡大'; } }
  if (taskId) {
    const t = ST.tasks[taskId];
    tf('t-name').value = t.name;
    tf('t-memo').value = t.memo || '';
    const ms = $('#t-minutes');
    if (![...ms.options].some((o) => Number(o.value) === t.minutes)) {
      const o = document.createElement('option');
      o.value = t.minutes; o.textContent = `${t.minutes}分（既存設定）`;
      ms.appendChild(o);
    }
    ms.value = t.minutes;
    tf('t-date').value = t.dueDate || '';
    tf('t-time').value = t.dueTime || '';
    if (t.repeat) {
      tf('t-repeat').value = t.repeat.type;
      $$('#repeat-days .chip').forEach((c) => { c.classList.toggle('on', (t.repeat.days || []).includes(Number(c.dataset.d))); });
    } else tf('t-repeat').value = 'none';
    $('#t-genre').value = t.genre;
    $('#repeat-days').style.display = (t.repeat && (t.repeat.type === 'weekly' || t.repeat.type === 'multi')) ? 'flex' : 'none';
    $('#taskform-title').textContent = 'タスクを編集';
    $('#btn-task-delete').style.display = '';
  } else {
    $('#taskform-title').textContent = '新しいタスク';
    $('#btn-task-delete').style.display = 'none';
    $('#t-genre').value = 'chores';
    $('#t-minutes').value = 15;
    $('#repeat-days').style.display = 'none';
    tf('t-date').value = ''; tf('t-time').value = ''; tf('t-memo').value = '';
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
  return $('#t-genre').value || 'chores';
}
function saveTaskFromForm() {
  const f = $('#taskform');
  const name = tf('t-name').value.trim();
  const minutes = Number($('#t-minutes').value);
  if (!name) { toast('タスク名を入力してください'); return; }
  if (!(minutes >= 15 && minutes <= 300)) { toast('予定工数を選択してください'); return; }
  const repeatType = tf('t-repeat').value;
  let repeat = null;
  if (repeatType !== 'none') {
    const days = $$('#repeat-days .chip.on').map((c) => Number(c.dataset.d));
    if (repeatType === 'weekly' && days.length !== 1) { toast('毎週は曜日を1つ選んでください'); return; }
    if (repeatType === 'multi' && days.length < 1) { toast('曜日を1つ以上選んでください'); return; }
    repeat = repeatType === 'weekly' ? { type: 'weekly', days } : repeatType === 'multi' ? { type: 'multi', days } : { type: repeatType };
  }
  const dueDate = tf('t-date').value || null;
  const task = {
    id: editingTaskId || `t${Date.now()}_${Math.floor(Math.random() * 1e5)}`,
    name, genre: selectedGenre(), minutes,
    dueDate, dueTime: tf('t-time').value || null,
    repeat, memo: tf('t-memo').value.trim(),
    createdAt: editingTaskId ? (ST.tasks[editingTaskId].createdAt || Date.now()) : Date.now(),
    startDate: editingTaskId ? (ST.tasks[editingTaskId].startDate || todayKey()) : todayKey()
  };
  if (editingTaskId) {
    delete ST.tasks[editingTaskId];
  }
  task.updatedAt = new Date(Date.now() + 9 * 3600e3).toISOString().replace('Z', '+09:00');
  ST.tasks[task.id] = task;
  syncOccurrencesForTask(ST, task, todayKey(), nowHHMM());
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
  const ownedKinds = TEST_MODE ? total : Object.keys(ST.owned).length; /* テストモードは全所持扱いで表示（ジャンル別率と整合） */
  $('#coll-rate').innerHTML = `<b>${Math.round((ownedKinds / total) * 100)}%</b><span class="muted">コンプリート率（${ownedKinds}/${total}種）</span>`;
  $('#coll-bar').style.width = `${(ownedKinds / total) * 100}%`;
  $('#genre-completion').innerHTML = GENRE_KEYS.map((gk) => {
    const g = GENRES[gk], cs = cardsByGenre(gk);
    const own = cs.filter((c) => ST.owned[c.id] || TEST_MODE).length;
    const pct = Math.round((own / cs.length) * 100);
    return `<div class="gc-row"><span class="gp-dot" style="background:${g.color}"></span><span class="gc-name">${g.name}</span><div class="gp-track"><div class="gp-fill" style="width:${pct}%;background:${g.color}"></div></div><span class="gc-val">${own}/${cs.length}</span></div>`;
  }).join('');
  const grid = $('#card-grid');
  grid.innerHTML = '';
  const list = CARDS.filter((c) =>
    (cardFilterGenre === 'all' || c.genre === cardFilterGenre) &&
    (cardFilterRarity === 'all' || c.rarity === cardFilterRarity));
  list.forEach((c) => {
    const rec = ST.owned[c.id] || (TEST_MODE ? { count: 1 } : null);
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
  const rec = ST.owned[cardId] || (TEST_MODE ? { count: 1 } : null);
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
    const el = document.createElement('div');
    el.className = 'pack-shelf-item';
    el.innerHTML = packCardHTML(gk, cnt > 1 ? `×${cnt}` : '') + '<div class="ps-pill">開封できます</div>';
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
  const col = { task_done: '#82917A', task_undo: '#B56A5A', expire: '#B3A48E', pack_get: '#C89263', pack_open: '#4A6FA5', convert: '#A693C0' }[x.type] || '#999';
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
function applyFontSize() {
  const fs = (ST.settings && ST.settings.fontSize) || 'm';
  document.body.classList.toggle('fs-s', fs === 's');
  document.body.classList.toggle('fs-l', fs === 'l');
}
function renderSettings() {
  $('#set-sound').checked = ST.settings.sound;
  $('#set-effect').checked = ST.settings.effect;
  $$('#font-size-chips .chip').forEach((c) => c.classList.toggle('on', (ST.settings.fontSize || 'm') === c.dataset.fs));
  applyFontSize();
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

/* ===== パック開封フロー（引き継ぎ書 §6/§7: 上部スライス・スキップなし） ===== */
let openTargetGenre = null;
let lastRevealedCardId = null;
/* テストモード用: パックを消費せず開封演出だけを再生する */
let testOpen = false;
const sliceState = { p: 0, done: false };

/* スライス寸法（§6.1・300×420基準）: 切断線7% / カード上端15% / あき最低24px */
const SLICE_CUT = 0.11, SLICE_CARD_TOP = 0.20, SLICE_PACK_H = 533;
if (SLICE_CUT * SLICE_PACK_H + 12 > SLICE_CARD_TOP * SLICE_PACK_H) throw new Error('cut position exceeds card top');

/* パックの顔画像＝復号後の各ジャンル先頭Nカード（§5.2・画像URLは暗号化データ内のみ） */
function packFaceImg(gk) {
  const cand = CARDS.filter((c) => c.genre === gk && c.rarity === 'N').sort((a, b) => (a.id < b.id ? -1 : 1));
  return (cand[0] && cand[0].img) || '';
}

function packCardHTML(gk, badge) {
  const g = GENRES[gk];
  return `<div class="packcard"><img src="img/packs/pack_${gk}.png" alt="${g.name}パック" loading="lazy" draggable="false"></div>${badge ? `<div class="ps-badge">${badge}</div>` : ''}`;
}

/* リビールのズーム状態 */
let zScale = 1, zTx = 0, zTy = 0;
function zoomApply() { const z = $('#reveal-zoomer'); if (z) z.style.transform = `translate(${zTx}px, ${zTy}px) scale(${zScale})`; }
function setZoom(v) {
  zScale = Math.max(1, Math.min(2.2, v));
  if (zScale <= 1.02) { zTx = 0; zTy = 0; }
  zoomApply();
}
function zoomReset() {
  zScale = 1; zTx = 0; zTy = 0;
  const z = $('#reveal-zoomer');
  if (z) { z.classList.remove('swiping'); z.style.transition = ''; }
  zoomApply();
  $('#reveal-flip').classList.remove('flipped');
}

function setupOpenScene(genre, isTest) {
  testOpen = !!isTest;
  openTargetGenre = genre;
  const g = GENRES[genre];
  const sc = $('#open-scene');
  sc.style.setProperty('--pc', g.color);
  sc.style.setProperty('--pcd', g.colorDark);
  sc.style.setProperty('--pcl', g.colorLight);
  sc.style.display = 'flex';
  $('#open-stage').style.display = 'flex';
  $('#open-result').style.display = 'none';
  $('#coll-sheet').classList.remove('show');
  $('#slice-wrap').classList.remove('cutting');
  $('#sp-lid-img').src = `img/packs/pack_${genre}.png`;
  $('#sp-body-img').src = `img/packs/pack_${genre}.png`;
  $('#sp-guide').style.display = '';
  $('#swipe-cue').style.display = '';
  $('#swipe-cue').style.top = '';
  for (const id of ['#sp-lid', '#sp-body']) { const el = $(id); el.style.transition = 'none'; el.style.transform = ''; void el.offsetWidth; el.style.transition = ''; }
  $('#sp-guide').style.top = (SLICE_CUT * 100) + '%';
  $('#sp-cutline').style.top = `calc(${SLICE_CUT * 100}% - 1.5px)`;
  const tr = $('#sp-trail');
  tr.style.top = `calc(${SLICE_CUT * 100}% - 2px)`;
  tr.style.width = '0%'; tr.style.opacity = '0';
  const pct = SLICE_CUT * 100;
  const fl = $('#sp-flash');
  fl.style.background = `radial-gradient(circle at 50% ${pct}%, rgba(255,244,214,.95), rgba(255,244,214,0) 62%)`;
  fl.style.transformOrigin = `50% ${pct}%`;
  $('#sp-sparks').innerHTML = '';
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(() => {
    const h = $('#slice-wrap').offsetHeight;
    const cut = Math.round(h * SLICE_CUT);
    $('#sp-lid-img').style.height = h + 'px';
    $('#sp-body-img').style.height = h + 'px';
    $('#sp-body-img').style.top = (-cut) + 'px';
    /* STEP1: パックが光とともに登場 */
    if (!rm) wr.classList.add('enter');
    /* STEP2: 切断線が画面の縦中央に来るようズーム（origin=切断点） */
    if (!rm) setTimeout(() => {
      if ($('#open-scene').dataset.state !== 'pack') return;
      const wrR = wr.getBoundingClientRect(), stR = stg.getBoundingClientRect();
      const cutY = wrR.top + wrR.height * SLICE_CUT;
      const s = 1.85;
      stg.style.transformOrigin = `50% ${cutY - stR.top}px`;
      stg.style.transform = `translateY(${innerHeight / 2 - cutY}px) scale(${s})`;
      $('#swipe-hint').style.display = 'none'; /* ズーム中は下部テストを隠す（パックに被るため） */
      $('#swipe-cue').style.top = (innerHeight / 2 - wrR.height * SLICE_CUT * s - 56) + 'px'; /* 切り取り線のすぐ上へ */
    }, 760);
  });
  $('#sp-card').classList.remove('on');
  $('#sp-card-img').src = '';
  $('#sp-blade').style.left = '0%';
  $('#sp-blade').style.opacity = '0';
  $('#sp-cutline').style.opacity = '0';
  $('#sp-light').classList.remove('on');
  $('#swipe-hint').style.display = '';
  $('#swipe-hint').innerHTML = '横にスワイプして封を切ろう！<br><span style="font-size:11px;opacity:.7">（タップでも切れます）</span>';
  $('#sp-flash').classList.remove('on');
  const stg = $('#open-stage'), wr = $('#slice-wrap');
  stg.style.transform = ''; stg.style.transformOrigin = ''; wr.classList.remove('enter');
  zoomReset();
  $('#rv-swipeup').style.display = '';
  sc.dataset.state = 'pack';
  sliceState.p = 0; sliceState.done = false;
  updateSoundBtn();
}
function startOpenFlow(genre) {
  const unopened = ST.packs.filter((p) => !p.openedAt && p.genre === genre);
  if (!unopened.length) return;
  setupOpenScene(genre, false);
}
function startTestOpen(genre) { setupOpenScene(genre, true); }

/* テストモード用: 実際の排出率どおりに1枚抽選（状態は変更しない） */
function testReveal(show) {
  const pool = cardsByGenre(openTargetGenre);
  const r = Math.random();
  const rar = r < RARITY_RATE.SR ? 'SR' : r < RARITY_RATE.SR + RARITY_RATE.R ? 'R' : 'N';
  const cand = pool.filter((c) => c.rarity === rar);
  const pick = cand[Math.floor(Math.random() * cand.length)] || pool[0];
  beep(pick.rarity === 'SR' ? 'sr' : pick.rarity === 'R' ? 'r' : 'done');
  if (show) show(pick, true); else showReveal(pick, true);
}

function showReveal(card, isNew) {
  const sc = $('#open-scene');
  sc.dataset.state = 'reveal';
  if (card.rarity === 'SR') sc.classList.add('sr-reveal'); else sc.classList.remove('sr-reveal');
  $('#open-stage').style.display = 'none';
  $('#open-result').style.display = '';
  $('#coll-sheet').classList.remove('show');
  lastRevealedCardId = card.id;
  zoomReset();
  $('#rv-swipeup').style.display = '';
  const c = cardById(card.id);
  $('#reveal-info').textContent = `${isNew ? 'NEW! ' : ''}${c.name}｜${c.act}（${c.rarity}）`;
  window.__lastCardId = c.id;
  $('#reveal-flip').classList.remove('flipped');
  $('#reveal-front').src = CARD_FRONT_ART(c);
  $('#reveal-back-art').src = CARD_BACK_ART(c);
  $('#reveal-back-content').style.display = c.imgBack ? 'none' : '';
  $('#reveal-back-name').textContent = `${c.name}｜${c.act}`;
  $('#reveal-back-meta').innerHTML = `<span>${GENRES[c.genre].name}</span><span class="rarity-pill" style="background:${rarityColor(c.rarity)}">${c.rarity}</span>`;
  $('#reveal-back-msg').textContent = c.msg;
  startCue();
}

/* アニメーションUI: チップボタンの代わりにめまぐるしく巡るキューバッジ（§スタイリッシュ誘導） */
const CUES = ['タップで裏面', 'ピンチで拡大', '上スワイプで図鑑'];
let cueTimer = null;
function startCue() {
  stopCue();
  const box = $('#rv-cue'), txt = $('#rv-cue-text');
  let i = 0;
  txt.textContent = CUES[0];
  requestAnimationFrame(() => box.classList.add('show'));
  cueTimer = setInterval(() => {
    box.classList.remove('show');
    setTimeout(() => { i = (i + 1) % CUES.length; txt.textContent = CUES[i]; box.classList.add('show'); }, 400);
  }, 3000);
}
function stopCue() {
  if (cueTimer) { clearInterval(cueTimer); cueTimer = null; }
  const box = $('#rv-cue');
  if (box) box.classList.remove('show');
}

function closeOpenScene() {
  stopCue();
  const sc = $('#open-scene');
  sc.style.display = 'none';
  sc.classList.remove('sr-reveal');
  sc.dataset.state = '';
  $('#coll-sheet').classList.remove('show');
  sliceState.p = 0; sliceState.done = false;
  refreshAll();
}

/* 上スワイプ → 図鑑シート（§7.1） */
function swipeUpToSheet() {
  const sc = $('#open-scene');
  if (sc.dataset.state !== 'reveal') return;
  const z = $('#reveal-zoomer');
  z.classList.add('swiping');
  z.style.transition = 'transform .48s var(--ease-std)';
  z.style.transform = 'translateY(-120%) scale(0.72)';
  stopCue();
  renderCollSheet(lastRevealedCardId);
  setTimeout(() => $('#coll-sheet').classList.add('show'), 300);
}
function renderCollSheet(highlightId) {
  const grid = $('#cs-grid');
  grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;overflow-y:auto;-webkit-overflow-scrolling:touch';
  grid.innerHTML = '';
  CARDS.forEach((c) => {
    const rec = ST.owned[c.id] || (TEST_MODE ? { count: 1 } : null);
    const cell = document.createElement('div');
    cell.className = `cs-cell ${rec ? '' : 'unowned'} ${c.id === highlightId ? 'pulse-gold' : ''}`;
    cell.style.cssText = 'width:calc((100% - 20px)/3);position:relative;overflow:hidden;border-radius:10px';
    if (c.id === highlightId) setTimeout(() => cell.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.src = rec ? CARD_FRONT_ART(c) : CARD_SILHOUETTE_ART(c);
    cell.appendChild(img);
    grid.appendChild(cell);
  });
}

/* 切断時の火花（切断線から放つ） */
function sparkBurst(n) {
  const box = $('#sp-sparks');
  box.innerHTML = '';
  const w = box.offsetWidth, cutY = box.offsetHeight * SLICE_CUT;
  for (let i = 0; i < (n || 16); i++) {
    const p = document.createElement('div');
    p.className = 'spark';
    const size = 3 + Math.random() * 5;
    p.style.width = p.style.height = size + 'px';
    p.style.left = (w * (0.25 + Math.random() * 0.5)) + 'px';
    p.style.top = cutY + 'px';
    const ang = (Math.random() - 0.5) * Math.PI * 1.4;
    const r = 36 + Math.random() * 80;
    const dx = Math.cos(ang) * r;
    const dy = -Math.abs(Math.sin(ang)) * r * 0.5 - 24;
    box.appendChild(p);
    p.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0 }
    ], { duration: 700 + Math.random() * 500, easing: 'cubic-bezier(0.1, 0.6, 0.3, 1)' });
  }
  setTimeout(() => { box.innerHTML = ''; }, 1400);
}

/* スライス操作（§6.2: p = clamp(dx / packWidth*0.8)・p>=0.85で切断成立・タップでも自動スライス） */
function bindSlice() {
  const scene = $('#open-scene'), stage = $('#open-stage'), wrap = $('#slice-wrap');
  let dragging = false, startX = 0, movedX = 0, raf = null;
  const setP = (p) => {
    sliceState.p = Math.max(0, Math.min(1, p));
    const tr = $('#sp-trail');
    tr.style.opacity = sliceState.p > 0.01 ? '1' : '0';
    tr.style.width = (sliceState.p * 100) + '%';
  };
  const finishCut = () => {
    if (sliceState.done) return;
    sliceState.done = true;
    if (raf) cancelAnimationFrame(raf);
    scene.dataset.state = 'cutting';
    setP(1);
    $('#swipe-hint').style.display = 'none';
    const cl = $('#sp-cutline');
    cl.style.opacity = '1'; cl.classList.remove('run'); void cl.offsetWidth; cl.classList.add('run');
    $('#sp-light').classList.add('on');
    $('#sp-guide').style.display = 'none'; $('#swipe-cue').style.display = 'none';
    /* STEP4: ズーム解除してパック全体へ */
    stage.style.transform = ''; stage.style.transformOrigin = '';
    /* STEP3: 閃光＋触覚フィードバック */
    const fl = $('#sp-flash');
    fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on');
    const tr2 = $('#sp-trail');
    tr2.classList.remove('burst'); void tr2.offsetWidth; tr2.classList.add('burst');
    /* 包装紙を上下へパック1枚分飛ばす（上片は必ず画面外へ） */
    const wh = Math.max(wrap.offsetHeight, innerHeight) + 20;
    $('#sp-lid').style.transform = `translateY(-${wh}px)`;
    $('#sp-body').style.transform = `translateY(${wh}px)`;
    if (navigator.vibrate) { try { navigator.vibrate([26, 40, 18]); } catch (err) {} }
    sfxSlice(1.0);
    setTimeout(sfxSeparate, 60);
    sparkBurst(42);
    wrap.classList.add('shake');
    setTimeout(() => wrap.classList.remove('shake'), 340);
    const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const show = (card, isNew) => {
      $('#sp-card-img').src = CARD_FRONT_ART(card);
      $('#sp-card').classList.add('on');
      setTimeout(sfxSparkle, 2600);
      setTimeout(() => { sfxChime(); showReveal(card, isNew); }, 2700);
    };
    $('#slice-wrap').classList.add('cutting');
    if (testOpen) { testOpen = false; testReveal(show); return; }
    const target = ST.packs.filter((p) => !p.openedAt && p.genre === openTargetGenre).sort((a, b) => a.id - b.id)[0];
    if (!target) { closeOpenScene(); return; }
    const r = openPack(ST, target);
    if (!r.ok) { closeOpenScene(); return; }
    persistState(ST).then(() => { $('#home-pack-count').textContent = ST.packs.filter((p) => !p.openedAt).length; });
    if (!ST.settings.effect || rm) { setTimeout(() => show(r.card, r.isNew), rm ? 60 : 120); return; }
    show(r.card, r.isNew);
  };
  stage.addEventListener('pointerdown', (e) => {
    if (scene.dataset.state !== 'pack' || sliceState.done) return;
    dragging = true; startX = e.clientX; movedX = 0;
    if (stage.setPointerCapture) { try { stage.setPointerCapture(e.pointerId); } catch (err) {} }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!dragging || sliceState.done) return;
    const dx = e.clientX - startX;
    movedX = Math.max(movedX, Math.abs(dx));
    if (movedX > 10) { $('#sp-guide').style.display = 'none'; $('#swipe-cue').style.display = 'none'; }
    setP(dx / (wrap.offsetWidth * 0.8));
    if (sliceState.p >= 0.85) finishCut();
  });
  const up = () => {
    if (!dragging) return;
    dragging = false;
    if (sliceState.done) return;
    $('#sp-guide').style.display = ''; $('#swipe-cue').style.display = ''; /* 指を離したらガイド再表示 */
    if (movedX < 8) {
      /* タップのみ → 自動スライス成立（ドラッグ不可環境のフォールバック） */
      const t0 = performance.now();
      const anim = () => {
        const t = Math.min(1, (performance.now() - t0) / 800);
        setP(1 - Math.pow(1 - t, 3));
        if (t < 1 && !sliceState.done) raf = requestAnimationFrame(anim);
      };
      raf = requestAnimationFrame(anim);
      setTimeout(finishCut, 820);
    } else if (sliceState.p > 0.4) {
      $('#swipe-hint').innerHTML = 'その調子！もう少し右へ！';
    } else {
      setP(0);
    }
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
}

/* リビールのジェスチャ（§7.1: フリップ/ピンチ/上スワイプ） */
function bindRevealGestures() {
  const scene = $('#open-scene'), z = $('#reveal-zoomer'), flip = $('#reveal-flip');
  let mode = null, sx = 0, sy = 0, lastY = 0, lastT = 0, vy = 0, pinchD = 0, startScale = 1;
  const dist2 = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  z.addEventListener('touchstart', (e) => {
    if (scene.dataset.state !== 'reveal') return;
    lastY = e.touches[0].clientY; lastT = performance.now(); vy = 0;
    if (e.touches.length === 2) { mode = 'pinch'; pinchD = dist2(e.touches); startScale = zScale; }
    else { mode = zScale > 1.02 ? 'pan' : 'swipe'; sx = e.touches[0].clientX; sy = e.touches[0].clientY; z.style.transition = 'none'; }
  }, { passive: true });
  z.addEventListener('touchmove', (e) => {
    if (scene.dataset.state !== 'reveal' || !mode) return;
    if (mode === 'pinch' && e.touches.length === 2) {
      e.preventDefault();
      const d = dist2(e.touches);
      if (pinchD > 0) setZoom(startScale * d / pinchD);
      return;
    }
    if (mode === 'pan') {
      e.preventDefault();
      const fs = z.querySelector('.flip-scene');
      const maxX = ((zScale - 1) * fs.offsetWidth) / 2, maxY = ((zScale - 1) * fs.offsetHeight) / 2;
      zTx = Math.max(-maxX, Math.min(maxX, zTx + (e.touches[0].clientX - sx)));
      zTy = Math.max(-maxY, Math.min(maxY, zTy + (e.touches[0].clientY - sy)));
      sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      zoomApply();
      return;
    }
    if (mode === 'swipe') {
      const y = e.touches[0].clientY, now = performance.now();
      const dy = y - lastY;
      vy = dy / Math.max(1, now - lastT);
      lastY = y; lastT = now;
      if (dy < 0) { zTy = Math.max(-140, zTy + dy); zoomApply(); }
    }
  }, { passive: false });
  z.addEventListener('touchend', () => {
    if (scene.dataset.state !== 'reveal') { mode = null; return; }
    if (mode === 'swipe') {
      if (zScale <= 1.02 && zTy < -80 && vy < -0.5) { mode = null; swipeUpToSheet(); return; }
      z.style.transition = 'transform .3s var(--ease-std)';
      zTy = 0; zoomApply();
      setTimeout(() => { z.style.transition = ''; }, 320);
    }
    mode = null;
  });
  flip.addEventListener('click', () => {
    if (scene.dataset.state === 'reveal' && zScale <= 1.02 && !z.classList.contains('swiping')) flip.classList.toggle('flipped');
  });
  z.addEventListener('wheel', (e) => {
    if (scene.dataset.state !== 'reveal') return;
    e.preventDefault();
    setZoom(zScale - e.deltaY * 0.002);
  }, { passive: false });
  /* STEP6: ダブルタップで元の大きさに戻す */
  z.addEventListener('dblclick', () => {
    if (scene.dataset.state !== 'reveal') return;
    setZoom(1); zTx = 0; zTy = 0; zoomApply();
  });
}

/* 開封効果音（§6.4 Web Audio 合成・4層） */
function ensureAC() {
  AC = AC || new (window.AudioContext || window.webkitAudioContext)();
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
function noiseBuf(ctx, len) {
  const b = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * len)), ctx.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.7 + last * 1.6; }
  return b;
}
function canSfx() { return ST && ST.settings.sound; }
function sfxSlice(vel) {
  if (!canSfx()) return;
  try {
    const ctx = ensureAC(), t0 = ctx.currentTime, rate = 0.85 + 0.5 * (vel || 0.5);
    const n1 = ctx.createBufferSource(); n1.buffer = noiseBuf(ctx, 0.03);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.22, t0); g1.gain.exponentialRampToValueAtTime(0.001, t0 + 0.012);
    n1.connect(hp); hp.connect(g1); g1.connect(ctx.destination); n1.start(t0);
    const o = ctx.createOscillator(), g2 = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(4600 * rate, t0);
    o.frequency.exponentialRampToValueAtTime(3200, t0 + 0.06);
    g2.gain.setValueAtTime(0.1, t0); g2.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);
    o.connect(g2); g2.connect(ctx.destination); o.start(t0); o.stop(t0 + 0.1);
    const n2 = ctx.createBufferSource(); n2.buffer = noiseBuf(ctx, 0.03);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2000;
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.18, t0 + 0.006); g3.gain.exponentialRampToValueAtTime(0.001, t0 + 0.03);
    n2.connect(bp); bp.connect(g3); g3.connect(ctx.destination); n2.start(t0 + 0.006);
  } catch (e) { /* 音声不可の環境では無視 */ }
}
function sfxSeparate() {
  if (!canSfx()) return;
  try {
    const ctx = ensureAC(), t0 = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = noiseBuf(ctx, 0.05);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.04);
    n.connect(bp); bp.connect(g); g.connect(ctx.destination); n.start(t0);
  } catch (e) { /* 無視 */ }
}
function sfxSparkle() {
  if (!canSfx()) return;
  try {
    const ctx = ensureAC(), t0 = ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), pn = ctx.createStereoPanner();
      pn.pan.value = i % 2 ? 0.5 : -0.5;
      o.type = 'sine'; o.frequency.value = 1800 + Math.random() * 2400;
      const t = t0 + 0.06 + i * 0.07;
      g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      o.connect(g); g.connect(pn); pn.connect(ctx.destination); o.start(t); o.stop(t + 0.1);
    }
  } catch (e) { /* 無視 */ }
}
function sfxChime() {
  if (!canSfx()) return;
  try {
    const ctx = ensureAC(), t0 = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1200, t0);
    o.frequency.exponentialRampToValueAtTime(2400, t0 + 0.08);
    g.gain.setValueAtTime(0.14, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
    o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + 0.32);
  } catch (e) { /* 無視 */ }
}
function updateSoundBtn() { const b = $('#os-sound'); if (b) b.classList.toggle('off', !(ST && ST.settings.sound)); }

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
  $('#btn-task-quick-save').addEventListener('click', saveTaskFromForm);
  $('#btn-task-delete').addEventListener('click', deleteTask);
  $$('.task-filter .chip').forEach((c) => c.addEventListener('click', () => { taskFilter = c.dataset.f; renderTasks(); }));
  const av = $('#app-version'); if (av) av.textContent = APP_VERSION;
  $('#btn-check-update').addEventListener('click', onCheckUpdate);
  $('#btn-json-open').addEventListener('click', () => showScreen('json'));
  $$('.record-filter .chip').forEach((c) => c.addEventListener('click', () => { recordFilter = c.dataset.f; renderRecords(); }));

  // ジャンル選択プルダウン
  const gs = $('#t-genre');
  GENRE_KEYS.forEach((gk) => {
    const o = document.createElement('option');
    o.value = gk; o.textContent = GENRES[gk].name;
    gs.appendChild(o);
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
  bindSlice();
  bindRevealGestures();
  $('#rv-close').addEventListener('click', closeOpenScene);
  $('#btn-sheet-close').addEventListener('click', closeOpenScene);
  $('#rv-swipeup').addEventListener('click', swipeUpToSheet);
  $('#os-sound').addEventListener('click', () => {
    ST.settings.sound = !ST.settings.sound;
    $('#set-sound').checked = ST.settings.sound;
    persistState(ST);
    updateSoundBtn();
    toast(ST.settings.sound ? '効果音をONにしました' : '効果音をOFFにしました');
  });

  // 設定
  $('#set-sound').addEventListener('change', (e) => { ST.settings.sound = e.target.checked; persistState(ST); });
  $('#set-effect').addEventListener('change', (e) => { ST.settings.effect = e.target.checked; persistState(ST); });
  $$('#font-size-chips .chip').forEach((c) => c.addEventListener('click', () => {
    ST.settings.fontSize = c.dataset.fs;
    persistState(ST).then(() => { renderSettings(); applyFontSize(); });
  }));
  $('#btn-adv-open').addEventListener('click', () => { $('#overlay-adv').style.display = 'flex'; });
  $('#btn-adv-close').addEventListener('click', () => { $('#overlay-adv').style.display = 'none'; });
  $('#btn-memo-expand').addEventListener('click', () => {
    const ta = tf('t-memo');
    ta.classList.toggle('memo-expanded');
    $('#btn-memo-expand').textContent = ta.classList.contains('memo-expanded') ? '縮小' : '拡大';
  });
  $('#btn-backup').addEventListener('click', doBackup);
  $('#file-restore').addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) restoreFromFile(e.target.files[0]);
    e.target.value = '';
  });
}

/* ===== テストモードUI（実機確認用・データ非破壊） ===== */
function initTestMode() {
  if ($('#test-bar')) return;
  const bar = document.createElement('div');
  bar.id = 'test-bar';
  bar.innerHTML = `<span class="tb-label">🧪 テスト</span>
    <button type="button" id="tb-open">🎬 演出再生</button>
    <button type="button" id="tb-cards">🃏 全カード</button>
    <button type="button" id="tb-exit">✕</button>`;
  document.body.appendChild(bar);
  $('#tb-open').addEventListener('click', () => {
    closeOverlay();
    startTestOpen(GENRE_KEYS[Math.floor(Math.random() * GENRE_KEYS.length)]);
  });
  $('#tb-cards').addEventListener('click', () => { closeOverlay(); showScreen('cards'); });
  $('#tb-exit').addEventListener('click', () => { location.href = location.pathname; });
}

let wipedThisRun = false;
async function initApp() {
  ST = await loadState();
  if (!ST.settings.firstAt) ST.settings.firstAt = Date.now();
  await decryptCards();
  // 改ざん検知（HMAC署名が一致しない場合は隔離して価値データを初期化）
  const sigRec = await getSig();
  if (sigRec && sigRec.mac) {
    const actual = await hmacState(canonicalize(ST));
    if (actual !== sigRec.mac) {
      wipedThisRun = true;
      await metaSet('quarantine', { at: Date.now(), oldMac: sigRec.mac, snapshot: { owned: Object.keys(ST.owned).length, bal: ST.balances, packs: ST.packs.length } });
      ST.balances = {}; ST.deficit = {}; ST.packs = []; ST.owned = {};
      ST.histories.push({ ts: Date.now(), type: 'tamper', genre: null, points: 0, text: 'データの整合性を確認できなかったため、初期化しました' });
    }
  }
  // v1.9: v1.7鍵ローテーション事故の補償（過去セッションで初期化された端末の残高復元+お詫び200pt）
  if (!wipedThisRun) {
    const un = (r) => (r && r.value !== undefined ? r.value : r);
    const q = un(await metaGet('quarantine'));
    const cnt = un(await metaGet('compensationCount')) || { n: 0 };
    const inWindow = q && q.at >= Date.UTC(2026, 11, 7, 7, 0, 0) && q.at <= Date.UTC(2026, 11, 10, 14, 59, 59) && (Date.now() - q.at) > 10 * 60 * 1000;
    if (q && q.snapshot && inWindow && (cnt.n || 0) < 1) {
      for (const [g, v] of Object.entries(q.snapshot.bal || {})) ST.balances[g] = Math.max(ST.balances[g] || 0, v || 0);
      const topG = Object.entries(ST.balances).sort((a, b) => b[1] - a[1])[0];
      const gk = topG ? topG[0] : 'chores';
      ST.balances[gk] = (ST.balances[gk] || 0) + 200;
      ST.histories.push({ ts: Date.now(), type: 'restore', genre: gk, points: 200, text: '整合性エラーで失われた残高を復元し、お詫びに200ptを進呈しました' });
      await metaSet('compensationCount', { n: (cnt.n || 0) + 1 });
      setTimeout(() => toast('お詫び：整合性エラーで失われた残高を復元し、200ptを進呈しました'), 1200);
    }
  }
  // v1.10: 残高あっても未発行のパックを起動時に清算（補償経由の残高復元等で取りこぼされた分）
  let reconcileN = 0;
  GENRE_KEYS.forEach((gk) => {
    while ((ST.balances[gk] || 0) >= PACK_COST) {
      ST.balances[gk] -= PACK_COST;
      ST.packs.push({ id: newPackId(), genre: gk, acquiredAt: Date.now(), openedAt: null, cardId: null });
      addHistory(ST, 'pack_get', gk, 0, `${GENRES[gk].name}のパックを自動獲得（100pt到達）`);
      reconcileN++;
    }
  });
  if (reconcileN > 0) setTimeout(() => toast(`${reconcileN}個のパックが獲得できます（カード一覧から開封してください）`), 2000);
  // v1.11: 開封済みパック（pack.cardId）から所持カードを復元（owned保存断絶で欠落した分・冪等）
  const ownCnt = {};
  ST.packs.forEach((p) => { if (p.openedAt && p.cardId) ownCnt[p.cardId] = (ownCnt[p.cardId] || 0) + 1; });
  let restoredN = 0;
  Object.entries(ownCnt).forEach(([cid, n]) => {
    if (!ST.owned[cid]) { ST.owned[cid] = { cardId: cid, count: n, firstAt: (ST.packs.find((p) => p.cardId === cid && p.openedAt) || {}).openedAt || Date.now() }; restoredN++; }
  });
  if (restoredN > 0) setTimeout(() => toast(`開封済みのカード${restoredN}枚を一覧に復元しました`), 2600);
  const repairedN = reconcileOccurrences(ST, todayKey(), nowHHMM());
  ensureOccurrencesForAll();
  const expiredN = expirePending(ST, todayKey(), nowHHMM());
  await persistState(ST);
  bindEvents();
  if (TEST_MODE) initTestMode();
  applyFontSize();
  renderHome();
  showScreen('home');
  if (expiredN > 0) setTimeout(() => toast(`${expiredN}件のタスクが期限切れになりました`), 600);
  if (repairedN > 0) setTimeout(() => toast(`${repairedN}件のタスク期限データを修正しました`), 1200);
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

const _k2 = '27ab0b22d85216b4e6046dcb3276c7ad';

(function () {
  const put = () => { const tb = document.getElementById('tb-open'); if (!tb) return false;
    if (document.getElementById('tb-ver')) return true;
    const chip = document.createElement('span'); chip.id = 'tb-ver';
    chip.style.cssText = 'margin-left:8px;font-weight:700;color:#FFD966';
    chip.textContent = 'v52'; tb.parentElement.appendChild(chip); return true; };
  if (!put()) { const t = setInterval(() => { if (put()) clearInterval(t); }, 300); setTimeout(() => clearInterval(t), 8000); }
})();

/* ===== v43: ホームUI改善（導線統一・ジャンル行整理） ===== */
document.addEventListener('click', (e) => { if (e.target && e.target.id === 'btn-empty-add') { const b = document.getElementById('btn-home-add'); if (b) b.click(); } });
(function () { const tidy = () => { document.querySelectorAll('#home-genres .gp-row').forEach((r) => { const m = (r.textContent.match(/(\d+)\s*pt/) || [])[1]; const active = m && m !== '0'; r.classList.toggle('gp-zero', !active); r.classList.toggle('gp-active', !!active); r.style.fontWeight = active ? '700' : '400'; }); }; new MutationObserver(tidy).observe(document.body, { childList: true, subtree: true }); })();

/* v1.14: 設定 → すべてのデータを初期化（サイン必須の確認画面つき） */
(function () {
  const SIGN = '初期化に同意します';
  const btn = document.getElementById('btn-init-data');
  const ov = document.getElementById('overlay-init');
  if (!btn || !ov) return;
  const inp = document.getElementById('init-sign');
  const run = document.getElementById('btn-init-run');
  const cancel = document.getElementById('btn-init-cancel');
  const setRun = () => {
    const ok = inp.value.trim() === SIGN;
    run.disabled = !ok;
    run.style.background = ok ? '#B65E47' : '#C9B8A8';
  };
  btn.addEventListener('click', () => { inp.value = ''; setRun(); ov.style.display = 'flex'; });
  cancel.addEventListener('click', closeOverlay);
  inp.addEventListener('input', setRun);
  run.addEventListener('click', async () => {
    if (inp.value.trim() !== SIGN || !ST) return;
    run.disabled = true;
    try {
      const names = ['tasks', 'occurrences', 'packs', 'owned', 'history', 'meta'];
      await tx(names, 'readwrite', (s) => names.forEach((n) => s[n] && s[n].clear()));
      location.reload();
    } catch (e) {
      run.disabled = false;
      toast('初期化に失敗しました: ' + e);
    }
  });
})();

/* ===== タスク並び順（order）管理とドラッグ&ドロップ ===== */
let _ensureOrdersT = null;
function ensureTaskOrders() {
  let max = -1;
  const ts = Object.values(ST.tasks);
  ts.forEach((t) => { if (typeof t.order === 'number') max = Math.max(max, t.order); });
  const missing = ts.filter((t) => typeof t.order !== 'number')
    .sort((x, y) => ((x.createdAt || 0) - (y.createdAt || 0)) || x.id.localeCompare(y.id));
  if (!missing.length) return;
  missing.forEach((t) => { max += 1; t.order = max; });
  clearTimeout(_ensureOrdersT);
  _ensureOrdersT = setTimeout(() => persistState(ST), 300);
}

function startTaskDrag(e, el) {
  e.preventDefault();
  e.stopPropagation();
  const list = el.parentElement;
  if (!list) return;
  const startY = e.touches[0].clientY;
  el.classList.add('dragging');
  let moved = false;
  const mv = (ev) => {
    ev.preventDefault();
    const y = ev.touches[0].clientY;
    if (Math.abs(y - startY) > 3) moved = true;
    const sibs = Array.from(list.querySelectorAll('.task-item')).filter((x) => x !== el);
    for (const s of sibs) {
      const r = s.getBoundingClientRect();
      if (y > r.top && y < r.bottom) {
        if (s.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) list.insertBefore(el, s.nextSibling);
        else list.insertBefore(el, s);
        break;
      }
    }
  };
  const up = () => {
    document.removeEventListener('touchmove', mv);
    document.removeEventListener('touchend', up);
    el.classList.remove('dragging');
    if (moved) applyDragOrder(list);
  };
  document.addEventListener('touchmove', mv, { passive: false });
  document.addEventListener('touchend', up);
}

function applyDragOrder(list) {
  const seq = [];
  list.querySelectorAll('.task-item').forEach((row) => {
    const o = ST.occurrences[row._occId];
    if (!o) return;
    const t = ST.tasks[o.taskId];
    if (t && !seq.includes(t)) seq.push(t);
  });
  const shown = new Set(seq.map((t) => t.id));
  const rest = Object.values(ST.tasks).filter((t) => !shown.has(t.id))
    .sort((a, b) => ((a.order ?? 1e12) - (b.order ?? 1e12)) || a.id.localeCompare(b.id));
  [...seq, ...rest].forEach((t, i) => { t.order = i; });
  persistState(ST).then(() => refreshAll());
}
