// Notebook — онлайн-тетрадь для iPad: библиотека с обложками, письмо Apple Pencil и печать с клавиатуры, страницы, PDF.
// Данные: IndexedDB (ключ 'index' — список тетрадей, 'p:<id>' — страница со штрихами).
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const dateRu = s => { const [y, m, d] = s.split('-').map(Number); return `${d} ${MON[m - 1]}`; };
const plural = (n, a, b, c) => { n = Math.abs(n) % 100; const k = n % 10; return n > 10 && n < 20 ? c : k > 1 && k < 5 ? b : k === 1 ? a : c; };
const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 1900); };
const COVERS = ['#4A2C22', '#4A2233', '#6B1E2A', '#1F2A44', '#3E5C76', '#2E4A3A', '#6E7B55', '#2B2A33', '#1A1716', '#8A5A3E', '#9B6B5E', '#B98D67', '#C99A97', '#C9B79C', '#EDE4D3', '#5E4B6E'];
const lum = hex => { const n = parseInt(hex.slice(1), 16); return (.299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255; };
const TPLS = [['dots', 'точка'], ['grid', 'клетка'], ['lines', 'линейка'], ['blank', 'чистая']];
const PW = 1000, PH = 1414; // страница в своих единицах (пропорция A4)

/* ── хранилище ── */
let DB;
const idb = () => new Promise((ok, no) => { const q = indexedDB.open('tetrad', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const tx = (mode, fn) => new Promise((ok, no) => { const t = DB.transaction('kv', mode); const st = t.objectStore('kv'); const r = fn(st); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); });
const get = k => tx('readonly', s => s.get(k));
const put = (k, v) => tx('readwrite', s => s.put(v, k));
const del = k => tx('readwrite', s => s.delete(k));
let IDX = { nbs: [], goal: 20, edits: {} };
let SEL = null;   // выбранная наклейка/фото на странице
let saveT; const saveIdx = () => { clearTimeout(saveT); saveT = setTimeout(() => put('index', IDX), 250); };

/* ── сфера — та же, что в планере: наполняется страницами, исписанными за неделю ── */
const ORB = { fill: 0, target: 0, pulse: 0 };
let orbLast = null;
function weekPages() { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const a = iso(d); return Object.values(IDX.edits).filter(x => x >= a).length; }
function orbSync() { const n = weekPages(); ORB.target = Math.min(1, n / (IDX.goal || 20)); if (orbLast != null && n > orbLast) ORB.pulse = 1; orbLast = n; }
import('./orb-gl.js?v=14').then(m => m.initOrbGL($('#orbCv'), ORB, () => document.documentElement.classList.contains('night'))).catch(() => {});

/* ── тема: как в планере — вечером (18:00–6:00) тёмная, можно закрепить вручную ── */
const autoNight = () => { const h = new Date().getHours(); return h >= 18 || h < 6; };
function theme() {
  const n = IDX.theme ? IDX.theme === 'night' : autoNight(); document.documentElement.classList.toggle('night', n);
  $('#themeBtn').textContent = (IDX.theme ? '' : 'авто · ') + (n ? 'вечер' : 'день');
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = n ? '#12100F' : '#F3EEE6';
}
$('#themeBtn').onclick = () => { const n = document.documentElement.classList.contains('night'); IDX.theme = IDX.theme == null ? (n ? 'day' : 'night') : (IDX.theme === 'night' ? 'day' : null); saveIdx(); theme(); };
theme(); setInterval(theme, 60000);

/* ── окна ── */
function sheet(html, after, wide) { $('#sheetm').innerHTML = html; $('#sheetm').classList.toggle('wide', !!wide); $('#modal').classList.add('on'); after && after(); }
function closeSheet() { $('#modal').classList.remove('on'); }
$('#modal').onclick = e => { if (e.target.id === 'modal') closeSheet(); };

/* ── библиотека ── */
const coverHTML = (n, cls = '') => {
  const light = !n.photo && lum(n.color) > .6, tc = n.tcol && n.tcol !== 'auto' ? n.tcol : (light ? 'ink' : 'cream');
  const tcls = ['ttl', 'f-' + (n.font || 'serif'), 't-' + tc, n.tpos && n.tpos !== 'mid' ? 'p-' + n.tpos : '', n.plate ? 'plate' : ''].join(' ');
  return `<div class="book${n.photo ? ' photo' : ''} ${cls}" style="--c:${n.color}${n.rib ? `;--rc:${n.rib}` : ''}">${n.rib ? '<div class="rib"></div>' : ''}<div class="pages"></div>
  <div class="front${n.mat && n.mat !== 'smooth' && !n.photo ? ' m-' + n.mat : ''}${light ? ' light' : ''}" style="${n.photo ? `background-image:url(${n.photo})` : ''}"><div class="frame fr-${n.frame || 'line'}"></div>
  <div class="${tcls}">${esc(n.title || 'Без названия')}${n.sub ? `<small>${esc(n.sub)}</small>` : ''}</div>
  ${(n.stk || []).map((k, i) => `<img class="cst" data-i="${i}" src="${stickerURL(k.ref)}" style="left:${k.x}%;top:${k.y}%;width:${k.s}%;--r:${k.r || 0}deg" alt="">`).join('')}${n.band ? '<div class="band"></div>' : ''}</div></div>`;
};
function renderLib() {
  const el = $('#shelf');
  el.innerHTML = IDX.nbs.map((n, i) => `<div class="bk" data-id="${n.id}" style="--i:${i}"><button class="more" data-edit="${n.id}" aria-label="Изменить обложку">⋯</button>${coverHTML(n)}
    <div class="name">${esc(n.title || 'Без названия')}</div><div class="meta">${n.pages.length} ${plural(n.pages.length, 'страница', 'страницы', 'страниц')}</div></div>`).join('')
    + `<div class="bk" style="--i:${IDX.nbs.length}"><div class="newbk" id="newNb"><b>+</b>новая тетрадь</div></div>`
    + (IDX.nbs.length ? '' : `<div class="empty"><b>Полка пока пустая</b>Создай первую тетрадь</div>`);
  $('#newNb').onclick = () => editNb(null);
  orbSync();
}
$('#shelf').addEventListener('click', e => {
  const ed = e.target.closest('[data-edit]'); if (ed) { editNb(IDX.nbs.find(n => n.id === ed.dataset.edit)); return; }
  const bk = e.target.closest('.bk[data-id]'); if (!bk) return; const b = bk.querySelector('.book'); b.classList.add('opening');
  setTimeout(() => { openNb(bk.dataset.id); b.classList.remove('opening'); }, 480);
});
// книги наклоняются за пальцем / мышью
$('#lib').addEventListener('pointermove', e => {
  $$('.bk .book').forEach(b => { const r = b.getBoundingClientRect(); const dx = (e.clientX - (r.left + r.width / 2)) / innerWidth, dy = (e.clientY - (r.top + r.height / 2)) / innerHeight;
    b.style.setProperty('--ry', (dx * 28).toFixed(1) + 'deg'); b.style.setProperty('--rx', (-dy * 16).toFixed(1) + 'deg'); b.style.setProperty('--sh', (dx * 60).toFixed(0) + 'deg'); });
});
$('#lib').addEventListener('pointerleave', () => $$('.bk .book').forEach(b => { b.style.setProperty('--ry', '0deg'); b.style.setProperty('--rx', '0deg'); }));

/* ── фото: обложка и страницы ── */
let photoCb = null;
$('#photoIn').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || !photoCb) return;
  const img = new Image(); img.src = URL.createObjectURL(f); try { await img.decode(); photoCb(img); } finally { URL.revokeObjectURL(img.src); }
};
const pickPhoto = cb => { photoCb = cb; $('#photoIn').click(); };
function cropTo(img, W, H) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k; x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); return c.toDataURL('image/jpeg', .84); }
function fitTo(img, max) { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return { src: c.toDataURL('image/jpeg', .85), w: c.width, h: c.height }; }

/* ── обложка: создать / изменить ── */
const MATS = [['smooth', 'Гладкая'], ['leather', 'Кожа'], ['linen', 'Лён'], ['velvet', 'Бархат'], ['kraft', 'Крафт'], ['marble', 'Мрамор']];
const FONTS = [['serif', 'Классика', 'Cormorant'], ['caps', 'Строгий', 'Mont'], ['hand', 'От руки', 'Hand']];
const TCOLS = [['auto', 'Авто'], ['cream', 'Сливочная'], ['gold', 'Золото'], ['ink', 'Тёмная']];
const TPOS = [['top', 'Сверху'], ['mid', 'По центру'], ['bot', 'Снизу']];
const FRAMES = [['none', 'Без рамки'], ['line', 'Тонкая'], ['double', 'Двойная'], ['corners', 'Уголки']];
const RIBS = [['', 'нет'], ['#B98D67'], ['#4A2233'], ['#C99A97'], ['#6E7B55'], ['#C8A36A'], ['#1F2A44']];
function editNb(n) {
  const isNew = !n;
  const d = Object.assign({ title: '', sub: '', color: COVERS[IDX.nbs.length % COVERS.length], photo: null, tpl: 'dots', mat: 'leather', font: 'serif', tcol: 'auto', tpos: 'mid', frame: 'line', plate: false, band: false, rib: '', stk: [] },
    n ? JSON.parse(JSON.stringify({ ...n, pages: undefined })) : {});
  let sel = -1;
  const chips = (k, list) => `<div class="chips" data-k="${k}">${list.map(([v, l, f]) => `<button data-v="${v}" class="${String(d[k]) === String(v) ? 'on' : ''}">${f ? `<b style="font-family:${f}">Аа</b>` : ''}${l}</button>`).join('')}</div>`;
  sheet(`<h3>${isNew ? 'Новая тетрадь' : 'Обложка'}</h3>
    <div class="cv-ed"><div class="cv-left"><div class="cv-pv" id="cvPv"></div>
      <div class="stk-ctl" id="stkCtl"><button data-a="s-" title="Меньше">−</button><button data-a="s+" title="Больше">+</button><button data-a="r-" title="Повернуть">⟲</button><button data-a="r+" title="Повернуть">⟳</button><button data-a="del" title="Убрать">✕</button></div>
      <div style="font-size:11.5px;color:var(--mute);text-align:center;max-width:220px;line-height:1.5">Наклейки на обложке двигай пальцем, кнопки выше — размер, поворот, удалить</div></div>
    <div>
      <label class="fld">Название<input type="text" id="fT" value="${esc(d.title)}" placeholder="Например: Микроэкономика"></label>
      <label class="fld">Подпись<input type="text" id="fS" value="${esc(d.sub)}" placeholder="Например: 1 семестр"></label>
      <div class="fld">Цвет<div class="sw" id="fC">${COVERS.map(c => `<button style="background:${c}" data-c="${c}" class="${c === d.color && !d.photo ? 'on' : ''}"></button>`).join('')}<span class="cust" title="Свой цвет"><input type="color" id="fCust" value="${d.color}"></span></div></div>
      <div class="fld">Фактура${chips('mat', MATS)}</div>
      <div class="fld">Фото на обложку<div class="chips"><button id="phBtn">${d.photo ? 'Другое фото' : 'Поставить фото'}</button><button id="phDel" ${d.photo ? '' : 'hidden'}>Убрать фото</button></div></div>
      <div class="fld">Шрифт${chips('font', FONTS)}</div>
      <div class="fld">Цвет надписи${chips('tcol', TCOLS)}</div>
      <div class="fld">Где надпись${chips('tpos', TPOS)}</div>
      <div class="fld">Рамка${chips('frame', FRAMES)}</div>
      <div class="fld">Детали<div class="chips" id="fTog"><button data-t="plate" class="${d.plate ? 'on' : ''}">Плашка под название</button><button data-t="band" class="${d.band ? 'on' : ''}">Резинка</button></div></div>
      <div class="fld">Ляссе — ленточка-закладка<div class="chips" data-k="rib">${RIBS.map(([v, l]) => `<button data-v="${v}" class="${String(d.rib || '') === v ? 'on' : ''}">${l ? l : `<i style="background:${v}"></i>`}</button>`).join('')}</div></div>
      <div class="fld">Наклейки на обложку<div class="strip" id="fStk">${STICKERS.map(k => `<button data-s="${k.id}"><img src="${stickerURL(k.id)}" alt=""></button>`).join('')}</div></div>
      <div class="fld">Страницы по умолчанию<div class="tpls">${TPLS.map(([k, l]) => `<button class="paper t-${k}${d.tpl === k ? ' on' : ''}" data-t="${k}">${l}</button>`).join('')}</div></div>
    </div></div>
    <div class="btnrow">${isNew ? '<span></span>' : '<button class="danger" id="fDel">Удалить тетрадь</button>'}<span style="display:flex;gap:8px"><button class="ghost" id="fNo">Отмена</button><button class="primary" id="fOk">${isNew ? 'Создать' : 'Сохранить'}</button></span></div>`, null, true);

  const pv = $('#cvPv');
  const upd = () => { pv.innerHTML = coverHTML(d); if (sel >= 0) { const im = pv.querySelector(`.cst[data-i="${sel}"]`); im && im.classList.add('sel'); }
    $$('#stkCtl button').forEach(b => b.disabled = sel < 0); };
  upd();
  $('#fT').oninput = e => { d.title = e.target.value.trim(); upd(); };
  $('#fS').oninput = e => { d.sub = e.target.value.trim(); upd(); };
  $('#fC').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; d.color = b.dataset.c; d.photo = null; $$('#fC button').forEach(x => x.classList.toggle('on', x === b)); $('#phDel').hidden = true; $('#phBtn').textContent = 'Поставить фото'; upd(); };
  $('#fCust').oninput = e => { d.color = e.target.value; d.photo = null; $$('#fC button').forEach(x => x.classList.remove('on')); upd(); };
  $$('.cv-ed .chips[data-k]').forEach(g => g.onclick = e => { const b = e.target.closest('button'); if (!b) return; d[g.dataset.k] = b.dataset.v; [...g.children].forEach(x => x.classList.toggle('on', x === b)); upd(); });
  $('#fTog').onclick = e => { const b = e.target.closest('button'); if (!b) return; d[b.dataset.t] = !d[b.dataset.t]; b.classList.toggle('on', d[b.dataset.t]); upd(); };
  $('#phBtn').onclick = () => pickPhoto(img => { d.photo = cropTo(img, 600, 816); $('#phDel').hidden = false; $('#phBtn').textContent = 'Другое фото'; upd(); });
  $('#phDel').onclick = () => { d.photo = null; $('#phDel').hidden = true; $('#phBtn').textContent = 'Поставить фото'; upd(); };
  $('#fStk').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; const k = STICK[b.dataset.s];
    d.stk.push({ ref: k.id, x: 30 + Math.random() * 40, y: 24 + Math.random() * 50, s: Math.round(Math.min(60, 22 * Math.max(1, k.w / k.h * .8))), r: Math.round(Math.random() * 24 - 12) }); sel = d.stk.length - 1; upd(); };
  $('#stkCtl').onclick = e => { const b = e.target.closest('button'); if (!b || sel < 0) return; const k = d.stk[sel];
    ({ 's-': () => k.s = Math.max(8, k.s - 4), 's+': () => k.s = Math.min(110, k.s + 4), 'r-': () => k.r = (k.r || 0) - 10, 'r+': () => k.r = (k.r || 0) + 10, del: () => { d.stk.splice(sel, 1); sel = -1; } })[b.dataset.a](); upd(); };
  // перетаскивание наклеек по обложке
  pv.addEventListener('pointerdown', e => { const im = e.target.closest('.cst'); if (!im) { sel = -1; upd(); return; }
    e.preventDefault(); sel = +im.dataset.i; upd(); pv.setPointerCapture(e.pointerId);
    const fr = pv.querySelector('.front').getBoundingClientRect(), k = d.stk[sel];
    const mv = m => { k.x = Math.max(-5, Math.min(105, (m.clientX - fr.left) / fr.width * 100)); k.y = Math.max(-5, Math.min(105, (m.clientY - fr.top) / fr.height * 100)); upd(); };
    const up = () => { pv.removeEventListener('pointermove', mv); pv.removeEventListener('pointerup', up); pv.removeEventListener('pointercancel', up); };
    pv.addEventListener('pointermove', mv); pv.addEventListener('pointerup', up); pv.addEventListener('pointercancel', up); });
  $$('.cv-ed .tpls button').forEach(b => b.onclick = () => { d.tpl = b.dataset.t; $$('.cv-ed .tpls button').forEach(x => x.classList.toggle('on', x === b)); });
  $('#fNo').onclick = closeSheet;
  $('#fOk').onclick = async () => {
    if (!d.title) { $('#fT').focus(); toast('Дай тетради название'); return; }
    delete d.pages;
    if (isNew) { const p = { id: uid(), tpl: d.tpl, title: '', strokes: [] }; await put('p:' + p.id, p); IDX.nbs.push({ id: uid(), ...d, pages: [p.id], created: today() }); toast('Тетрадь готова'); }
    else Object.assign(n, d);
    saveIdx(); closeSheet(); renderLib(); if (n && NB === n) $('#nbTitle').textContent = n.title;
  };
  if ($('#fDel')) $('#fDel').onclick = async () => { if (!confirm(`Удалить тетрадь «${n.title}» со всеми страницами?`)) return;
    for (const pid of n.pages) { await del('p:' + pid); delete IDX.edits[pid]; } IDX.nbs = IDX.nbs.filter(x => x !== n); saveIdx(); closeSheet(); renderLib(); };
}

/* ── открытая тетрадь ── */
let NB = null, PAGES = [], PI = 0, scale = 1, undoS = [], redoS = [];
async function openNb(id) {
  NB = IDX.nbs.find(n => n.id === id); PAGES = [];
  for (const pid of NB.pages) PAGES.push((await get('p:' + pid)) || { id: pid, tpl: NB.tpl, title: '', strokes: [] });
  PI = Math.min(NB.last || 0, PAGES.length - 1);
  $('#nbTitle').textContent = NB.title; $('#lib').classList.add('hide'); $('#nb').classList.remove('hide'); $('#bar').hidden = false;
  undoS = []; redoS = []; layout(); renderThumbs(); showPage(0);
}
$('#backBtn').onclick = () => { $('#drawer').classList.remove('on'); NB.last = PI; saveIdx(); $('#nb').classList.add('hide'); $('#bar').hidden = true; $('#lib').classList.remove('hide'); renderLib(); };
const P = () => PAGES[PI];
let pgSaveT; const savePage = () => { clearTimeout(pgSaveT); const p = P(); pgSaveT = setTimeout(() => put('p:' + p.id, p), 300); };

function layout() {
  const st = $('#stage').getBoundingClientRect(); const avH = st.height - 128, avW = st.width - 40;
  let h = Math.min(avH, avW * PH / PW); const w = h * PW / PH; scale = w / PW;
  const pp = $('#paper'); pp.style.width = w + 'px'; pp.style.height = h + 'px'; pp.style.setProperty('--g', (40 * scale) + 'px');
  sizeCanvases(); clampView(); applyView();
  if (NB) { redraw(); renderTexts(); renderItems(); }
}
// холсты рисуем с запасом под приближение, чтобы линии оставались чёткими
function sizeCanvases() {
  const pp = $('#paper'), w = parseFloat(pp.style.width) || 1, h = parseFloat(pp.style.height) || 1;
  const k = Math.min(Math.min(2, devicePixelRatio || 1) * VIEW.z, Math.sqrt(9e6 / (w * h)));
  ['cvMain', 'cvLive', 'cvFx'].forEach(id => { const c = $('#' + id); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').setTransform(k * scale, 0, 0, k * scale, 0, 0); });
}
addEventListener('resize', () => { if (NB) layout(); });

function showPage(dir) {
  const p = P(); const pp = $('#paper'); resetView(true);
  pp.className = 'paper t-' + (p.tpl || 'dots'); if (dir) { void pp.offsetWidth; pp.classList.add(dir > 0 ? 'turn-next' : 'turn-prev'); }
  $('#pgTitle').textContent = p.title || ''; $('#pgSub').textContent = `${NB.title} · страница ${PI + 1} из ${PAGES.length}`; $('#pgNum').textContent = PI + 1;
  $$('.th').forEach((t, i) => t.classList.toggle('on', i === PI)); const on = $$('.th')[PI]; on && on.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  paper.classList.toggle('typing', PEN.tool === 'text'); paper.classList.toggle('moving', PEN.tool === 'hand'); SEL = null;
  undoS = []; redoS = []; syncUR(); redraw(); renderTexts(); renderItems();
}
function goPage(i) { if (i < 0 || i >= PAGES.length || i === PI) return; const d = i > PI ? 1 : -1; PI = i; showPage(d); }
$('#pgTitle').addEventListener('input', () => { P().title = $('#pgTitle').textContent.trim(); savePage(); });
$('#pgTitle').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });

/* миниатюры */
function renderThumbs() {
  $('#thumbs').innerHTML = PAGES.map((p, i) => `<div class="th${i === PI ? ' on' : ''}" data-i="${i}"><canvas width="160" height="226"></canvas><span>${i + 1}</span></div>`).join('') + `<button class="addp" id="addPg">+ страница</button>`;
  PAGES.forEach((p, i) => drawThumb(i)); $('#addPg').onclick = addPage;
}
function drawThumb(i) { const c = $$('.th canvas')[i]; if (!c) return; const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 160, 226); x.setTransform(160 / PW, 0, 0, 226 / PH, 0, 0); drawItems(x, PAGES[i]); drawTexts(x, PAGES[i]); PAGES[i].strokes.forEach(s => drawStroke(x, s)); }
$('#thumbs').addEventListener('click', e => { const t = e.target.closest('.th'); if (t) goPage(+t.dataset.i); });
async function addPage() { const p = { id: uid(), tpl: P() ? P().tpl : NB.tpl, title: '', strokes: [] }; PAGES.push(p); NB.pages.push(p.id); await put('p:' + p.id, p); saveIdx(); renderThumbs(); goPage(PAGES.length - 1); }
$('#delPgBtn').onclick = async () => {
  if (PAGES.length === 1) { if (!P().strokes.length && !(P().texts || []).length) return; if (!confirm('Очистить единственную страницу?')) return; P().strokes = []; P().texts = []; savePage(); redraw(); renderTexts(); drawThumb(PI); return; }
  if (!confirm(`Удалить страницу ${PI + 1}?`)) return; const p = P(); await del('p:' + p.id); delete IDX.edits[p.id];
  PAGES.splice(PI, 1); NB.pages = NB.pages.filter(x => x !== p.id); PI = Math.max(0, PI - 1); saveIdx(); renderThumbs(); showPage(-1);
};
$('#tplBtn').onclick = () => sheet(`<h3>Страница</h3><div class="fld">Шаблон этой страницы<div class="tpls">${TPLS.map(([k, l]) => `<button class="paper t-${k}${P().tpl === k ? ' on' : ''}" data-t="${k}">${l}</button>`).join('')}</div></div>
  <div class="btnrow"><span></span><button class="ghost" id="tplOk">Закрыть</button></div>`, () => {
  $$('.tpls button').forEach(b => b.onclick = () => { P().tpl = b.dataset.t; savePage(); showPage(0); closeSheet(); }); $('#tplOk').onclick = closeSheet; });

/* ── инструменты ── */
/* ── пенал под страницей: инструменты как предметы, повторное нажатие — настройки ── */
const svg = d => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const TOOL_NAMES = { hand: 'Выбор', pen: 'Ручка', pencil: 'Карандаш', marker: 'Маркер', text: 'Печать', eraser: 'Ластик' };
const TOOL_ART = {
  hand: c => `<ellipse cx="18" cy="17" rx="13" ry="10" fill="none" stroke="#EDE8DF" stroke-width="2" stroke-dasharray="3.5 3"/><path d="M27 24l-4 6" stroke="#EDE8DF" stroke-width="2" stroke-linecap="round"/><rect x="14" y="30" width="8" height="66" rx="4" fill="#857669"/><rect x="15.5" y="32" width="1.6" height="62" fill="#fff" opacity=".18"/>`,
  pen: c => `<path d="M18 2l6 20H12z" fill="#D9C7A7"/><path d="M18 2l2.6 9h-5.2z" fill="${c}"/><rect x="11" y="22" width="14" height="9" fill="#C8A36A"/><rect x="10" y="31" width="16" height="65" rx="3" fill="${c}"/><rect x="10" y="31" width="16" height="65" rx="3" fill="#000" opacity=".25"/><rect x="13" y="33" width="2" height="62" fill="#fff" opacity=".16"/><rect x="10" y="40" width="16" height="2" fill="#C8A36A"/>`,
  pencil: c => `<path d="M18 2l7 24H11z" fill="#E8D2B0"/><path d="M18 2l2.4 8h-4.8z" fill="${c}"/><rect x="11" y="26" width="14" height="70" fill="${c}"/><rect x="15.6" y="26" width="4.8" height="70" fill="#fff" opacity=".16"/><rect x="11" y="26" width="2.4" height="70" fill="#000" opacity=".15"/>`,
  marker: c => `<path d="M13 9l10-7v20H13z" fill="${c}"/><rect x="11" y="20" width="14" height="6" fill="#B9ADA1"/><rect x="9" y="26" width="18" height="70" rx="4" fill="#F3EEE6"/><rect x="9" y="34" width="18" height="12" fill="${c}"/><rect x="12" y="50" width="2" height="44" fill="#000" opacity=".06"/>`,
  text: c => `<path d="M18 2l6 20H12z" fill="#D9C7A7"/><path d="M18 2l2.6 9h-5.2z" fill="${c}"/><rect x="11" y="22" width="14" height="9" fill="#B98D67"/><rect x="10" y="31" width="16" height="65" rx="3" fill="#EDE4D3"/><text x="18" y="52" text-anchor="middle" font-family="Cormorant,serif" font-size="13" font-weight="600" fill="#4A2C22">Aa</text>${[0, 1, 2].map(r => [0, 1, 2].map(k => `<rect x="${12.5 + k * 4}" y="${60 + r * 4}" width="3" height="2.6" rx=".6" fill="#857669" opacity=".55"/>`).join('')).join('')}`,
  eraser: c => `<rect x="8" y="6" width="20" height="90" rx="5" fill="#F3EEE6"/><rect x="8" y="6" width="20" height="28" rx="5" fill="#C99A97"/><rect x="8" y="28" width="20" height="6" fill="#C99A97"/><rect x="8" y="34" width="20" height="4" fill="#B98D67"/>`,
};
const INKS = ['#1A1716', '#3B231B', '#4A2233', '#6B1E2A', '#1F2A44', '#3E5C76', '#2E4A3A', '#B98D67'];
const HILITES = ['#E8C77A', '#D9B48F', '#C99A97', '#A9B89A', '#9FB4C8', '#C3A6C9'];
const WIDTHS = [.6, 1, 1.5, 2.2];
const WRANGE = { pen: [.2, 5], pencil: [.2, 5], marker: [.3, 3], eraser: [.3, 4] };   // пределы ползунка толщины
const TSIZES = [[22, 12], [30, 15], [42, 19]];
const TFONTS = [['mont', 'Mont'], ['corm', 'Cormorant'], ['hand', 'Hand']];
const FONTMAP = { mont: 'Mont, sans-serif', corm: 'Cormorant, serif', hand: 'Hand, cursive' };
// у каждого инструмента свои цвет и толщина
const PREF = { pen: { c: '#3B231B', w: 1 }, pencil: { c: '#3B231B', w: 1 }, marker: { c: '#E8C77A', w: 1 }, text: { c: '#3B231B', ts: 30, f: 'mont' }, eraser: { w: 1 } };
const PEN = { tool: 'pen', color: '#3B231B', w: 1, ts: 30, f: 'mont' };
function setTool(k) { PEN.tool = k; const p = PREF[k]; if (p) { if (p.c) PEN.color = p.c; if (p.w) PEN.w = p.w; if (p.ts) PEN.ts = p.ts; if (p.f) PEN.f = p.f; } }
function setPref(key, v) { const p = PREF[PEN.tool]; if (!p) return; p[key] = v; ({ c: () => PEN.color = v, w: () => PEN.w = v, ts: () => PEN.ts = v, f: () => PEN.f = v })[key](); IDX.tools = PREF; saveIdx(); }
let popOpen = false;
function renderBar() {
  const tool = k => { const c = PREF[k] ? PREF[k].c || '#857669' : '#857669';
    return `<button class="tool${PEN.tool === k ? ' on' : ''}" data-tool="${k}" title="${TOOL_NAMES[k]}" aria-label="${TOOL_NAMES[k]}"><svg viewBox="0 0 36 96" width="36" height="96">${TOOL_ART[k](c)}</svg></button>`; };
  $('#bar').innerHTML = `<div class="tools">${['hand', 'pen', 'pencil', 'marker', 'text', 'eraser'].map(tool).join('')}</div><span class="sep"></span>
    <button class="tl" data-act="stk" title="Наклейки">${svg('<path d="M5 4h14v9l-6 7H5z"/><path d="M13 20v-5a2 2 0 012-2h4"/><circle cx="9.5" cy="9.5" r="1.2"/><path d="M8.5 14c1.5 1 3.5 1 5-.5"/>')}</button>
    <button class="tl" data-act="ph" title="Фото">${svg('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-5 4 4 3-3 4 4"/>')}</button><span class="sep"></span>
    <button class="tl" id="undoB" title="Отменить">${svg('<path d="M9 7L4 12l5 5"/><path d="M4 12h11a5 5 0 010 10h-3"/>')}</button><button class="tl" id="redoB" title="Повторить">${svg('<path d="M15 7l5 5-5 5"/><path d="M20 12H9a5 5 0 000 10h3"/>')}</button>
    <div class="pop" id="pop" hidden></div>`;
  $('#paper').classList.toggle('moving', PEN.tool === 'hand'); if (PEN.tool !== 'hand' && SEL) { SEL = null; renderItems(); }
  $('#paper').classList.toggle('typing', PEN.tool === 'text'); if (PEN.tool !== 'text' && document.activeElement && document.activeElement.closest && document.activeElement.closest('.tbw')) document.activeElement.blur();
  $('#undoB').onclick = undo; $('#redoB').onclick = redo; syncUR();
  if (popOpen) openPop();
}
// настройки инструмента
function openPop() {
  const k = PEN.tool, pop = $('#pop'), btn = $(`.tool[data-tool="${k}"]`); if (!pop || !btn || !PREF[k]) { popOpen = false; return; }
  const p = PREF[k], cols = k === 'marker' ? HILITES : INKS, row = (t, h) => `<div class="prow"><span>${t}</span><div>${h}</div></div>`;
  let h = `<div class="ph">${TOOL_NAMES[k]}</div>`;
  if (k !== 'eraser') h += row('Цвет', cols.map(c => `<button class="pc${p.c === c ? ' on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('') + `<span class="pc cust${cols.includes(p.c) ? '' : ' on'}"><input type="color" value="${p.c}" id="popCol"></span>`);
  if (k === 'text') {
    h += row('Размер', TSIZES.map(([ts, px]) => `<button class="pw${p.ts === ts ? ' on' : ''}" data-ts="${ts}"><b style="font-size:${px}px;font-family:${FONTMAP[p.f]}">Аа</b></button>`).join('')
      + `<div class="wsl"><input type="range" id="popS" min="14" max="90" step="1" value="${p.ts}" aria-label="Размер текста"><b id="popSv">${p.ts}</b></div>`);
    h += row('Шрифт', TFONTS.map(([f, fam]) => `<button class="pw wide${p.f === f ? ' on' : ''}" data-f="${f}"><b style="font-family:${fam};font-size:${f === 'hand' ? 19 : 15}px">${{ mont: 'Обычный', corm: 'Книжный', hand: 'От руки' }[f]}</b></button>`).join(''));
  } else {
    const [mn, mx] = WRANGE[k];
    h += row(k === 'eraser' ? 'Размер' : 'Толщина', (k === 'eraser' ? [.6, 1, 1.8] : WIDTHS).map(w => `<button class="pw${p.w === w ? ' on' : ''}" data-w="${w}"><i style="height:${Math.round((k === 'marker' ? 5 : k === 'eraser' ? 6 : 2.4) * w)}px;${k === 'marker' ? `background:${p.c};opacity:.6;` : k !== 'eraser' ? `background:${p.c};` : ''}"></i></button>`).join('')
      + `<div class="wsl"><span class="wmin">тоньше</span><input type="range" id="popW" min="${mn}" max="${mx}" step=".05" value="${p.w}" aria-label="Толщина"><span class="wmax">толще</span></div>
         <svg class="wprev" viewBox="0 0 220 40" width="220" height="40"><path id="popWp" d="M10 26C50 6 90 34 130 18s60-8 80 2" fill="none" stroke="${k === 'eraser' ? 'var(--faint)' : p.c}" stroke-linecap="round" ${k === 'marker' ? 'opacity=".55"' : ''}/></svg>`);
    if (k === 'eraser') h += `<button class="pclear" data-clear="1">Очистить страницу</button>`;
  }
  pop.innerHTML = h; pop.hidden = false; popOpen = true;
  const bar = $('#bar').getBoundingClientRect(), br = btn.getBoundingClientRect();
  pop.style.left = Math.max(0, Math.min(bar.width - pop.offsetWidth, br.left - bar.left + br.width / 2 - pop.offsetWidth / 2)) + 'px';
  const ci = $('#popCol'); if (ci) ci.oninput = e => { setPref('c', e.target.value); styleFocused(); renderBar(); };
  // толщина: плавно, без перерисовки панели (иначе ползунок «отпустится»)
  const lineW = w => Math.max(.6, ({ pen: 2.5 * w, pencil: 1.9 * w, marker: 14 * w, eraser: 2 * (12 + 8 * w) })[k] * scale);
  const pw = $('#popW'), pth = $('#popWp');
  const showW = w => { if (pth) pth.setAttribute('stroke-width', Math.min(30, lineW(w))); $$('#pop [data-w]').forEach(b => b.classList.toggle('on', Math.abs(+b.dataset.w - w) < .001)); };
  if (pw) { showW(p.w); pw.oninput = e => { const w = +(+e.target.value).toFixed(2); setPref('w', w); showW(w); }; }
  const ps = $('#popS'); if (ps) ps.oninput = e => { const v = +e.target.value; setPref('ts', v); $('#popSv').textContent = v; $$('#pop [data-ts]').forEach(b => b.classList.toggle('on', +b.dataset.ts === v)); styleFocused(); };
}
function closePop() { popOpen = false; const p = $('#pop'); if (p) p.hidden = true; }
$('#bar').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tool) { const k = b.dataset.tool; if (PEN.tool === k && PREF[k]) { popOpen ? closePop() : openPop(); return; } closePop(); setTool(k); renderBar(); return; }
  if (b.dataset.act === 'stk') { closePop(); openStickers(); return; }
  if (b.dataset.act === 'ph') { closePop(); addPhotoPick(); return; }
  if (b.dataset.c) { setPref('c', b.dataset.c); styleFocused(); renderBar(); return; }
  if (b.dataset.w) { setPref('w', +b.dataset.w); renderBar(); return; }
  if (b.dataset.ts) { setPref('ts', +b.dataset.ts); styleFocused(); renderBar(); return; }
  if (b.dataset.f) { setPref('f', b.dataset.f); styleFocused(); renderBar(); return; }
  if (b.dataset.clear) { if (!confirm('Стереть всё на этой странице: записи, текст, наклейки и фото?')) return; const pg = P(); commit(pg.strokes); pg.strokes = []; pg.texts = []; pg.items = []; closePop(); renderTexts(); renderItems(); afterChange(); return; }
});
document.addEventListener('pointerdown', e => { if (popOpen && !e.target.closest('#bar')) closePop(); }, true);
// кнопки панели не забирают фокус у текстового поля
$('#bar').addEventListener('pointerdown', e => { if (e.target.closest('button') && FOC) e.preventDefault(); });

/* ── рисование ── */
function syncUR() { const u = $('#undoB'), r = $('#redoB'); if (u) u.disabled = !undoS.length; if (r) r.disabled = !redoS.length; }
function commit(before) { undoS.push(before); if (undoS.length > 80) undoS.shift(); redoS = []; syncUR(); }
function undo() { if (!undoS.length) return; redoS.push(P().strokes); P().strokes = undoS.pop(); afterChange(); }
function redo() { if (!redoS.length) return; undoS.push(P().strokes); P().strokes = redoS.pop(); afterChange(); }
function afterChange() { syncUR(); redraw(); drawThumb(PI); savePage(); }

function drawStroke(x, s) {
  const p = s.p; if (!p.length) return; x.save(); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = s.c;
  if (s.t === 'marker') {
    x.globalAlpha = .3; x.globalCompositeOperation = 'multiply'; x.lineWidth = s.w * 14; x.lineCap = 'butt';
    x.beginPath(); x.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length - 1; i++) x.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    x.lineTo(p[p.length - 1][0], p[p.length - 1][1]); x.stroke(); x.restore(); return;
  }
  const pencil = s.t === 'pencil'; x.globalAlpha = pencil ? .78 : 1; const base = s.w * (pencil ? 2.1 : 2.6);
  if (p.length === 1) { x.fillStyle = s.c; x.beginPath(); x.arc(p[0][0], p[0][1], base * (.4 + .6 * p[0][2]), 0, 7); x.fill(); x.restore(); return; }
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], m0 = i > 1 ? [(p[i - 2][0] + a[0]) / 2, (p[i - 2][1] + a[1]) / 2] : a, m1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    x.lineWidth = base * (pencil ? .55 + .6 * b[2] : .4 + 1 * b[2]);
    x.beginPath(); x.moveTo(m0[0], m0[1]); x.quadraticCurveTo(a[0], a[1], m1[0], m1[1]); if (i === p.length - 1) x.lineTo(b[0], b[1]); x.stroke();
  }
  if (pencil) { x.globalAlpha = .18; x.lineWidth = base * .35; x.beginPath(); x.moveTo(p[0][0] + .6, p[0][1] + .5); p.forEach(q => x.lineTo(q[0] + .6, q[1] + .5)); x.stroke(); }
  x.restore();
}
const ctxOf = id => $('#' + id).getContext('2d');
const clear = c => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); c.restore(); };
function redraw() { const c = ctxOf('cvMain'); clear(c); P().strokes.forEach(s => drawStroke(c, s)); }

// «свежие чернила»: штрих блестит и высыхает
const FX = [];
function fxLoop() { const c = ctxOf('cvFx'); clear(c); const now = performance.now();
  for (let i = FX.length - 1; i >= 0; i--) { const f = FX[i], k = (now - f.t) / 900; if (k >= 1) { FX.splice(i, 1); continue; }
    c.save(); c.globalAlpha = (1 - k) * .55; c.shadowColor = '#E3C3A2'; c.shadowBlur = 14 * (1 - k); drawStroke(c, { ...f.s, c: '#FFF4E4', w: f.s.w * .55 }); c.restore(); }
  if (FX.length) requestAnimationFrame(fxLoop); else clear(c); }

let penSeen = false, cur = null, erasedBefore = null, swipe = null;
const paper = $('#paper');
function pt(e) { const r = paper.getBoundingClientRect(); const pr = e.pointerType === 'pen' ? (e.pressure || .5) : .55; return [+((e.clientX - r.left) / es()).toFixed(1), +((e.clientY - r.top) / es()).toFixed(1), +pr.toFixed(2)]; }
function canDraw(e) { if (e.pointerType === 'pen') { penSeen = true; return true; } if (e.pointerType === 'touch') return !penSeen; return true; }
let typeTap = null;
paper.addEventListener('pointerdown', e => {
  if (G || TP.size > 1) return;
  if (PEN.tool === 'hand') return;
  if (PEN.tool === 'text') { if (!e.target.closest('.tbw')) { e.preventDefault(); typeTap = pt(e); } return; }
  if (!canDraw(e)) { swipe = { x: e.clientX, y: e.clientY, t: performance.now() }; return; }
  e.preventDefault(); try { paper.setPointerCapture(e.pointerId); } catch (_) {}
  if (PEN.tool === 'eraser') { erasedBefore = P().strokes; cur = { eraser: true }; eraseAt(pt(e)); return; }
  cur = { t: PEN.tool, c: PEN.color, w: PEN.w, p: [pt(e)] }; liveDraw();
});
paper.addEventListener('pointermove', e => {
  if (!cur || G) return; const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  if (cur.eraser) { evs.forEach(ev => eraseAt(pt(ev))); return; }
  evs.forEach(ev => { const q = pt(ev), l = cur.p[cur.p.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > .8) cur.p.push(q); }); liveDraw();
});
const endStroke = () => {
  if (!cur) return;
  if (cur.eraser) { if (erasedBefore !== P().strokes) { commit(erasedBefore); afterChange(); markEdit(); } }
  else { const before = P().strokes; P().strokes = [...before, cur]; commit(before); drawStroke(ctxOf('cvMain'), cur); clear(ctxOf('cvLive'));
    if (cur.t !== 'marker') { FX.push({ s: cur, t: performance.now() }); if (FX.length === 1) requestAnimationFrame(fxLoop); }
    drawThumb(PI); savePage(); markEdit(); }
  cur = null;
};
paper.addEventListener('pointerup', endStroke); paper.addEventListener('pointercancel', endStroke);
paper.addEventListener('pointerup', e => { if (!typeTap) return; const q = typeTap; typeTap = null; if (FOC) { document.activeElement.blur(); return; } addText(q[0], q[1] - PEN.ts * .75); });
// пальцем — листать страницы (когда рисуешь карандашом)
paper.addEventListener('pointerup', e => { if (!swipe) return; if (G || VIEW.z > 1.01) { swipe = null; return; } const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y, dt = performance.now() - swipe.t; swipe = null;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5 && dt < 600) { if (dx < 0) { if (PI === PAGES.length - 1) addPage(); else goPage(PI + 1); } else goPage(PI - 1); } }, true);
/* ── приближение: щипок двумя пальцами, перемещение двумя пальцами (или одним, если пишешь Pencil), Ctrl+колесо на компьютере ── */
const VIEW = { z: 1, x: 0, y: 0 };
const es = () => scale * VIEW.z;
const TP = new Map(); let G = null, resT, lastTap = 0;
const stage = $('#stage');
function applyView() { const on = VIEW.z > 1.001 || Math.abs(VIEW.x) > .5 || Math.abs(VIEW.y) > .5;
  paper.style.transform = on ? `translate(${VIEW.x}px,${VIEW.y}px) scale(${VIEW.z})` : ''; paper.style.transformOrigin = on ? '0 0' : '';
  const ch = $('#zoomChip'); if (ch) { ch.hidden = VIEW.z < 1.02; ch.textContent = Math.round(VIEW.z * 100) + '%'; } }
function clampView() { const w = parseFloat(paper.style.width) || 1, h = parseFloat(paper.style.height) || 1, z = VIEW.z;
  VIEW.x = Math.min(w * .55, Math.max(w - w * z - w * .55, VIEW.x)); VIEW.y = Math.min(h * .55, Math.max(h - h * z - h * .55, VIEW.y)); if (z <= 1.001) { VIEW.z = 1; VIEW.x = 0; VIEW.y = 0; } }
function resetView(quiet) { const was = VIEW.z !== 1; VIEW.z = 1; VIEW.x = 0; VIEW.y = 0; applyView(); if (was && !quiet) hiRes(); else if (was) sizeCanvases(); }
function hiRes() { clearTimeout(resT); resT = setTimeout(() => { sizeCanvases(); if (NB) redraw(); }, 160); }
function zoomAt(cx, cy, z) { const r = paper.getBoundingClientRect(), bx = r.left - VIEW.x, by = r.top - VIEW.y;
  const lx = (cx - r.left) / VIEW.z, ly = (cy - r.top) / VIEW.z; VIEW.z = Math.min(5, Math.max(1, z)); VIEW.x = cx - bx - lx * VIEW.z; VIEW.y = cy - by - ly * VIEW.z; clampView(); applyView(); }
function cancelStroke() { if (cur && !cur.eraser) { cur = null; clear(ctxOf('cvLive')); } else if (cur && cur.eraser) endStroke(); swipe = null; typeTap = null; }
const two = () => { const [a, b] = [...TP.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
stage.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch' || !NB) return;
  TP.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() });
  if (TP.size === 2) { cancelStroke(); const t = two(); G = { mode: 'pinch', d0: t.d, mx: t.x, my: t.y, z0: VIEW.z, vx: VIEW.x, vy: VIEW.y }; const r = paper.getBoundingClientRect(); G.bx = r.left - VIEW.x; G.by = r.top - VIEW.y; G.lx = (t.x - r.left) / VIEW.z; G.ly = (t.y - r.top) / VIEW.z; }
  else if (TP.size === 1 && VIEW.z > 1.01 && penSeen && !e.target.closest('.it,.tbw')) G = { mode: 'pan', sx: e.clientX, sy: e.clientY, vx: VIEW.x, vy: VIEW.y };
}, true);
stage.addEventListener('pointermove', e => {
  const t0 = TP.get(e.pointerId); if (!t0) return; t0.x = e.clientX; t0.y = e.clientY; if (!G) return;
  if (G.mode === 'pinch' && TP.size >= 2) { const t = two(); VIEW.z = Math.min(5, Math.max(1, G.z0 * t.d / G.d0)); VIEW.x = t.x - G.bx - G.lx * VIEW.z; VIEW.y = t.y - G.by - G.ly * VIEW.z; clampView(); applyView(); }
  if (G.mode === 'pan') { VIEW.x = G.vx + e.clientX - G.sx; VIEW.y = G.vy + e.clientY - G.sy; clampView(); applyView(); }
}, true);
const tpEnd = e => {
  const t0 = TP.get(e.pointerId); if (!t0) return; TP.delete(e.pointerId);
  // двойной тап пальцем по приближенной странице — вернуть 100%
  if (!G && VIEW.z > 1.01 && performance.now() - t0.t < 250 && Math.hypot(e.clientX - t0.x0, e.clientY - t0.y0) < 10) { if (performance.now() - lastTap < 320) { resetView(); lastTap = 0; } else lastTap = performance.now(); }
  if (G && (G.mode === 'pinch' ? TP.size < 2 : TP.size === 0)) { G = null; hiRes(); }
};
stage.addEventListener('pointerup', tpEnd, true); stage.addEventListener('pointercancel', tpEnd, true);
stage.addEventListener('wheel', e => { if (!NB) return; e.preventDefault();
  if (e.ctrlKey || e.metaKey) zoomAt(e.clientX, e.clientY, VIEW.z * Math.exp(-e.deltaY * .01));
  else if (VIEW.z > 1.01) { VIEW.x -= e.deltaX; VIEW.y -= e.deltaY; clampView(); applyView(); }
  hiRes(); }, { passive: false });
$('#zoomChip').onclick = () => resetView();

function liveDraw() { const c = ctxOf('cvLive'); clear(c); drawStroke(c, cur); }
function eraseAt(q) { const r = 12 + 8 * PEN.w; const keep = P().strokes.filter(s => !s.p.some(a => Math.hypot(a[0] - q[0], a[1] - q[1]) < r + s.w * (s.t === 'marker' ? 7 : 1.5)));
  if (keep.length !== P().strokes.length) { P().strokes = keep; redraw(); }
  const tx = P().texts || [], tk = tx.filter(t => !(q[0] > t.x - r && q[0] < t.x + textW(t) + r && q[1] > t.y - r && q[1] < t.y + (t.h || t.s * 1.5) + r));
  if (tk.length !== tx.length) { P().texts = tk; renderTexts(); savePage(); drawThumb(PI); markEdit(); } }
function markEdit() { IDX.edits[P().id] = today(); saveIdx(); }
document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } });

/* ── текст с клавиатуры: поля поверх бумаги, ручка рисует поверх текста ── */
// поле: { id, x, y, w, s — размер шрифта, c — цвет, v — текст, h — высота } в единицах страницы
let FOC = null;
const LH = 1.45;
const isEditable = el => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
function renderTexts() { const L = $('#txt'); if (!L || !NB) return; L.innerHTML = ''; (P().texts || []).forEach(t => L.appendChild(tbEl(t))); }
function posTb(w, t) { w.style.left = t.x * scale + 'px'; w.style.top = t.y * scale + 'px'; w.style.width = t.w * scale + 'px'; }
function tbEl(t) {
  const w = document.createElement('div'); w.className = 'tbw'; w.dataset.id = t.id; posTb(w, t);
  w.innerHTML = '<span class="grip" title="Перетащить">⋮⋮</span><div class="tb" spellcheck="true"></div>';
  const e = w.querySelector('.tb'); e.contentEditable = 'plaintext-only'; if (e.contentEditable !== 'plaintext-only') e.contentEditable = 'true';
  e.textContent = t.v; e.style.color = t.c; e.style.fontSize = t.s * fk(t) * scale + 'px'; e.style.fontFamily = FONTMAP[t.f || 'mont'];
  let thT;
  e.addEventListener('input', () => { t.v = e.innerText.replace(/\n$/, ''); t.h = Math.round(w.offsetHeight / scale); savePage(); markEdit(); clearTimeout(thT); thT = setTimeout(() => drawThumb(PI), 400); });
  e.addEventListener('focus', () => { FOC = t; w.classList.add('on'); });
  e.addEventListener('blur', () => { if (FOC === t) FOC = null; w.classList.remove('on'); if (!t.v.trim()) dropText(t); else { t.h = Math.round(w.offsetHeight / scale); savePage(); drawThumb(PI); } });
  e.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Escape') e.blur(); if (ev.key === 'Backspace' && !e.innerText.trim()) { ev.preventDefault(); e.blur(); } });
  // перетаскивание за ручку
  const g = w.querySelector('.grip');
  g.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); g.setPointerCapture(ev.pointerId); const s0 = [ev.clientX, ev.clientY, t.x, t.y];
    const mv = m => { t.x = Math.max(0, Math.min(PW - 60, s0[2] + (m.clientX - s0[0]) / es())); t.y = Math.max(0, Math.min(PH - 30, s0[3] + (m.clientY - s0[1]) / es())); posTb(w, t); };
    const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); savePage(); drawThumb(PI); };
    g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); });
  return w;
}
function addText(x, y, init = '') {
  const p = P(); p.texts = p.texts || [];
  x = Math.max(30, Math.min(x, PW - 240)); y = Math.max(10, Math.min(y, PH - 60));
  const t = { id: uid(), x, y, w: Math.min(PW - x - 40, 860), s: PEN.ts, c: PEN.color, f: PEN.f, v: init }; p.texts.push(t);
  const w = tbEl(t); $('#txt').appendChild(w); const e = w.querySelector('.tb'); e.focus();
  const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  if (init) { e.dispatchEvent(new Event('input')); }
  return t;
}
function dropText(t) { const p = P(); if (!p.texts) return; p.texts = p.texts.filter(x => x !== t); const el = $(`.tbw[data-id="${t.id}"]`); el && el.remove(); savePage(); drawThumb(PI); }
function styleFocused() { if (!FOC || PEN.tool !== 'text') return; FOC.c = PEN.color; FOC.s = PEN.ts; FOC.f = PEN.f; const e = $(`.tbw[data-id="${FOC.id}"] .tb`); if (e) { e.style.color = FOC.c; e.style.fontSize = FOC.s * fk(FOC) * scale + 'px'; e.style.fontFamily = FONTMAP[FOC.f || 'mont']; } savePage(); drawThumb(PI); }
// строки с переносом по ширине поля — для миниатюр, PDF и ластика
const mctx = document.createElement('canvas').getContext('2d');
const fk = t => t.f === 'hand' ? 1.25 : t.f === 'corm' ? 1.12 : 1;   // у рукописного и книжного шрифта буквы мельче — подравниваем
function wrapLines(x, t) { x.font = `${t.f === 'corm' ? 500 : 400} ${t.s * fk(t)}px ${FONTMAP[t.f || 'mont']}`; const out = [];
  for (const para of String(t.v).split('\n')) { let line = ''; for (const word of para.split(/(\s+)/)) { const test = line + word; if (x.measureText(test).width > t.w && line.trim()) { out.push(line); line = word.trimStart(); } else line = test; } out.push(line); }
  return out; }
function textW(t) { return Math.min(t.w, Math.max(30, ...wrapLines(mctx, t).map(l => mctx.measureText(l).width))); }
function drawTexts(x, p) { (p.texts || []).forEach(t => { x.save(); x.fillStyle = t.c; x.textBaseline = 'top'; wrapLines(x, t).forEach((l, i) => x.fillText(l, t.x + 2, t.y + i * t.s * fk(t) * LH + t.s * fk(t) * (LH - 1) / 2)); x.restore(); }); }
// подключённая клавиатура: просто начни печатать — текст встанет ниже всего на странице
function nextY() { const p = P(); let y = 90;
  (p.texts || []).forEach(t => { y = Math.max(y, t.y + (t.h || t.s * LH) + 16); }); p.strokes.forEach(s => s.p.forEach(q => { y = Math.max(y, q[1] + 30); })); return Math.min(y, PH - 80); }
document.addEventListener('keydown', e => {
  if (!NB || $('#nb').classList.contains('hide') || $('#modal').classList.contains('on') || isEditable(document.activeElement)) return;
  if (SEL && (e.key === 'Backspace' || e.key === 'Delete')) { e.preventDefault(); P().items = P().items.filter(x => x.id !== SEL); SEL = null; renderItems(); itemsChanged(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
  e.preventDefault(); if (PEN.tool !== 'text') { setTool('text'); renderBar(); } addText(60, nextY(), e.key);
});

/* ── наклейки и фото на странице: инструмент «рука» — выбрать, двигать, размер, поворот ── */
// элемент: { id, k: 'st' | 'ph', ref (наклейка) | src (фото), x, y, w, h, r — градусы, fr — рамка фото }
const itSrc = it => it.k === 'st' ? stickerURL(it.ref) : it.src;
const itStyle = it => `left:${it.x * scale}px;top:${it.y * scale}px;width:${it.w * scale}px;height:${it.h * scale}px;transform:rotate(${it.r || 0}deg);--k:${scale}`;
function renderItems() {
  const L = $('#items'); if (!L || !NB) return;
  L.innerHTML = (P().items || []).map(it => `<div class="it ${it.k}${it.fr ? ' fr-' + it.fr : ''}${SEL === it.id ? ' sel' : ''}" data-id="${it.id}" style="${itStyle(it)}"><img src="${itSrc(it)}" alt="">
    <span class="hd h-del" data-h="del" title="Удалить">✕</span><span class="hd h-res" data-h="res" title="Размер">⤡</span><span class="hd h-rot" data-h="rot" title="Повернуть">⟳</span>
    <span class="hd h-up" data-h="up" title="Наверх">⇡</span>${it.k === 'ph' ? '<span class="hd h-fr" data-h="fr" title="Рамка">▢</span>' : ''}</div>`).join('');
}
const itemsChanged = () => { savePage(); markEdit(); drawThumb(PI); };
function addItem(it) { const p = P(); p.items = p.items || []; it.id = uid(); p.items.push(it); SEL = it.id; setTool('hand'); renderBar(); renderItems(); itemsChanged(); }
function addSticker(id) { const k = STICK[id], f = 1.25; const w = k.w * f, h = k.h * f, n = (P().items || []).length;
  addItem({ k: 'st', ref: id, w, h, x: Math.max(20, PW / 2 - w / 2 + (n % 5 - 2) * 40), y: Math.min(PH - h - 20, 260 + (n % 7) * 46), r: k.cat === 'Ленты' ? Math.round(Math.random() * 14 - 7) : 0 }); }
$('#items').addEventListener('pointerdown', e => {
  if (PEN.tool !== 'hand' || TP.size > 1) return;
  const el = e.target.closest('.it'); if (!el) { if (SEL) { SEL = null; renderItems(); } return; }
  e.preventDefault(); e.stopPropagation();
  const it = P().items.find(x => x.id === el.dataset.id), h = e.target.closest('.hd'), mode = h ? h.dataset.h : 'move';
  if (mode === 'del') { P().items = P().items.filter(x => x !== it); SEL = null; renderItems(); itemsChanged(); return; }
  if (mode === 'fr') { it.fr = { white: 'pola', pola: '' }[it.fr || ''] ?? 'white'; if (!it.fr) delete it.fr; renderItems(); itemsChanged(); return; }
  if (mode === 'up') { P().items = [...P().items.filter(x => x !== it), it]; renderItems(); itemsChanged(); return; }
  if (SEL !== it.id) { SEL = it.id; renderItems(); }
  const node = $(`.it[data-id="${it.id}"]`), r = paper.getBoundingClientRect();
  const cx = r.left + (it.x + it.w / 2) * es(), cy = r.top + (it.y + it.h / 2) * es();
  const s0 = { x: e.clientX, y: e.clientY, ix: it.x, iy: it.y, iw: it.w, ih: it.h, ir: it.r || 0, d0: Math.hypot(e.clientX - cx, e.clientY - cy) || 1, a0: Math.atan2(e.clientY - cy, e.clientX - cx) };
  const L = $('#items'); L.setPointerCapture(e.pointerId);
  const mv = m => {
    if (G) return;
    if (mode === 'move') { it.x = s0.ix + (m.clientX - s0.x) / es(); it.y = s0.iy + (m.clientY - s0.y) / es(); }
    if (mode === 'res') { const k = Math.max(.15, Math.hypot(m.clientX - cx, m.clientY - cy) / s0.d0); it.w = Math.max(30, s0.iw * k); it.h = it.w * s0.ih / s0.iw; it.x = s0.ix + (s0.iw - it.w) / 2; it.y = s0.iy + (s0.ih - it.h) / 2; }
    if (mode === 'rot') { let a = s0.ir + (Math.atan2(m.clientY - cy, m.clientX - cx) - s0.a0) * 180 / Math.PI; const sn = Math.round(a / 90) * 90; if (Math.abs(a - sn) < 4) a = sn; it.r = Math.round(a * 10) / 10; }
    node.style.cssText = itStyle(it);
  };
  const up = () => { L.removeEventListener('pointermove', mv); L.removeEventListener('pointerup', up); L.removeEventListener('pointercancel', up); itemsChanged(); };
  L.addEventListener('pointermove', mv); L.addEventListener('pointerup', up); L.addEventListener('pointercancel', up);
});
// картинки для миниатюр и PDF
const IMGS = {}; let thumbsT;
function imgFor(it) { const key = it.k === 'st' ? 'st:' + it.ref : 'ph:' + it.id; let im = IMGS[key];
  if (!im) { im = new Image(); im.onload = () => { clearTimeout(thumbsT); thumbsT = setTimeout(() => NB && PAGES.forEach((_, i) => drawThumb(i)), 60); }; im.src = itSrc(it); IMGS[key] = im; } return im; }
function drawItems(x, p) {
  (p.items || []).forEach(it => { const im = imgFor(it); if (!im.complete || !im.naturalWidth) return;
    x.save(); x.translate(it.x + it.w / 2, it.y + it.h / 2); x.rotate((it.r || 0) * Math.PI / 180);
    if (it.k === 'ph') {
      const b = it.fr ? 14 : 0, bb = it.fr === 'pola' ? 52 : b, iw = it.w - 2 * b, ih = it.h - b - bb;
      if (it.fr) { x.fillStyle = '#FFFDF9'; x.shadowColor = 'rgba(43,32,28,.25)'; x.shadowBlur = 12; x.fillRect(-it.w / 2, -it.h / 2, it.w, it.h); x.shadowBlur = 0; }
      const k = Math.max(iw / im.naturalWidth, ih / im.naturalHeight), sw = iw / k, sh = ih / k;
      x.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, -it.w / 2 + b, -it.h / 2 + b, iw, ih);
    } else x.drawImage(im, -it.w / 2, -it.h / 2, it.w, it.h);
    x.restore(); });
}
// панель наклеек
let drCat = STICK_CATS[0];
function renderDrawer() {
  $('#drCats').innerHTML = STICK_CATS.map(c => `<button data-c="${c}" class="${c === drCat ? 'on' : ''}">${c}</button>`).join('');
  $('#drGrid').innerHTML = STICKERS.filter(k => k.cat === drCat).map(k => `<button data-s="${k.id}"><img src="${stickerURL(k.id)}" alt=""></button>`).join('');
}
$('#drCats').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { drCat = b.dataset.c; renderDrawer(); } };
$('#drGrid').onclick = e => { const b = e.target.closest('[data-s]'); if (b) { addSticker(b.dataset.s); if (innerWidth < 700) $('#drawer').classList.remove('on'); } };
function openStickers() { renderDrawer(); $('#drawer').classList.toggle('on'); }
$('#drClose').onclick = () => $('#drawer').classList.remove('on');
function addPhotoPick() { pickPhoto(img => { const f = fitTo(img, 1600); let w = 460, h = w * f.h / f.w; if (h > 620) { h = 620; w = h * f.w / f.h; }
  const n = (P().items || []).length; addItem({ k: 'ph', src: f.src, w, h: h + 0, x: PW / 2 - w / 2 + (n % 3 - 1) * 30, y: 220 + (n % 4) * 30, r: Math.round(Math.random() * 6 - 3), fr: 'white' }); }); }

/* ── PDF: страницы картинками → печать (на iPad: «Поделиться» → PDF) ── */
function tplOnCanvas(x, tpl) {
  x.fillStyle = '#FFFDF9'; x.fillRect(0, 0, PW, PH); const g = 40;
  if (tpl === 'dots') { x.fillStyle = 'rgba(74,44,34,.22)'; for (let y = g / 2; y < PH; y += g) for (let xx = g / 2; xx < PW; xx += g) { x.beginPath(); x.arc(xx, y, 1.8, 0, 7); x.fill(); } }
  if (tpl === 'grid') { x.strokeStyle = 'rgba(74,44,34,.1)'; x.lineWidth = 1; for (let y = 0; y < PH; y += g) { x.beginPath(); x.moveTo(0, y); x.lineTo(PW, y); x.stroke(); } for (let xx = 0; xx < PW; xx += g) { x.beginPath(); x.moveTo(xx, 0); x.lineTo(xx, PH); x.stroke(); } }
  if (tpl === 'lines') { x.strokeStyle = 'rgba(31,42,68,.15)'; x.lineWidth = 1; for (let y = g * 1.5 + g * 1.25; y < PH; y += g * 1.25) { x.beginPath(); x.moveTo(0, y); x.lineTo(PW, y); x.stroke(); } x.strokeStyle = 'rgba(185,90,80,.4)'; x.beginPath(); x.moveTo(g * 2.4, 0); x.lineTo(g * 2.4, PH); x.stroke(); }
}
$('#pdfBtn').onclick = async () => {
  toast('Готовлю PDF…'); const box = $('#print'); box.innerHTML = '';
  await Promise.all(PAGES.flatMap(p => (p.items || []).map(it => { const im = imgFor(it); return im.complete ? 0 : im.decode().catch(() => {}); })));
  for (const p of PAGES) { const c = document.createElement('canvas'); c.width = 1240; c.height = 1754; const x = c.getContext('2d'); x.scale(1240 / PW, 1754 / PH); tplOnCanvas(x, p.tpl); drawItems(x, p); drawTexts(x, p); p.strokes.forEach(s => drawStroke(x, s));
    const im = new Image(); im.src = c.toDataURL('image/jpeg', .9); box.appendChild(im); }
  document.title = NB.title; setTimeout(() => { print(); document.title = 'Notebook'; }, 300);
};

/* ── запуск ── */
(async () => {
  DB = await idb(); IDX = Object.assign({ nbs: [], goal: 20, edits: {} }, (await get('index')) || {}); theme(); if (IDX.tools) for (const k in PREF) Object.assign(PREF[k], IDX.tools[k] || {}); setTool(PEN.tool); renderBar(); renderLib();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
