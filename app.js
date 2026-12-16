'use strict';
// «Рычаги счастья» — приложение участницы по мастер-документу Гульнары Хакимовой (версия 1.0, ноябрь 2026).
// Без сборки и библиотек. Все расчёты карты и рекомендаций делает сервер, здесь — экраны.
const S = {k: null, st: null, tg: null, buf: {}};
const $ = s => document.querySelector(s);
const APP = () => $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const safeUrl = u => { u = String(u || '').trim(); return /^(https:\/\/|\/media\/|\/img\/)/i.test(u) ? u : ''; };
const fmt = x => (x === null || x === undefined || x === '') ? '—' : String(Math.round(x * 100) / 100).replace('.', ',');
const SF = {
  telo: {n: 'Тело', c: '#2AAFA3', soft: 'var(--tur-soft)', lvl: 'Уровень I — Тело'},
  um: {n: 'Ум', c: '#1F4A3D', soft: 'var(--spruce-soft)', lvl: 'Уровень II — Ум'},
  dusha: {n: 'Душа', c: '#C6A14A', soft: 'var(--gold-soft)', lvl: 'Уровень III — Душа'},
};
const CHASTOTY = {den: 'Ежедневно', n5: '5 раз в неделю', n3: '3 раза в неделю', n1: '1 раз в неделю', m1: '1 раз в месяц', d2: '2 раза в день', d3: '3 раза в день', d5: '5 раз в день'};
const CHAST_TIP = {standart: ['den', 'n5', 'n3', 'n1'], neskolko_v_den: ['d3', 'd2', 'd5', 'den'], nedelya: ['n1'], mesyac: ['m1']};
const VREMYA = {posle_probuzhdeniya: 'После пробуждения', utrom: 'Утром', dnem: 'Днём', vecher: 'Вечером', pered_snom: 'Перед сном', udobnoe: 'В удобное время'};
const DNI_OBYAZ = [7, 21, 30];
const MINUTY = [5, 10, 15, 30];
const MES = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const DN = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

async function api(path, data) {
  const o = data === undefined ? {credentials: 'same-origin'} :
    {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data), credentials: 'same-origin'};
  let r;
  try { r = await fetch(path, o); } catch (e) { throw new Error('Нет связи с сервером. Проверь интернет и попробуй ещё раз'); }
  let j = {};
  try { j = await r.json(); } catch (e) {}
  if (!r.ok) { const e = new Error(j.oshibka || 'Что-то пошло не так. Попробуй ещё раз'); e.code = r.status; throw e; }
  return j;
}
let toastT;
function toast(t) {
  const el = $('#toast'); el.textContent = t; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2600);
}
// маленький строитель DOM: h('div', {class: 'x', onclick: f}, 'текст', другойЭлемент)
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e[k] = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); });
  return e;
}
const T = k => S.k.teksty[k];
const P = list => (Array.isArray(list) ? list : [list]).filter(Boolean).map(p => `<p class="txt">${esc(p)}</p>`).join('');
const L = id => S.k.rychagi.find(r => r.id === id);
const Qv = id => S.k.voprosy.find(v => v.id === id);
const Hb = id => S.k.privychki.find(x => x.id === id);
const put = () => S.st.put;
const imya = () => S.st ? S.st.ya.imya : '';
function dataRu(iso) { if (!iso) return ''; const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso); return d.getDate() + ' ' + MES[d.getMonth()] + ' ' + d.getFullYear(); }
function go(hh) { if (location.hash === '#' + hh) render(); else location.hash = hh; }
const lstate = id => S.st.stoyanki[id] || {gotovo: 0, vsego: 0};
const stopDone = id => { const s = lstate(id); return s.vsego > 0 && s.gotovo >= s.vsego; };
const vsegoOtvetov = () => S.k.voprosy.length;
const gotovoOtvetov = () => Object.values(S.st.stoyanki).reduce((a, s) => a + s.gotovo, 0);
const qOf = lid => S.k.voprosy.filter(v => v.rychag === lid);

// ---------- подписи значений ----------
function oboznach(p, v) {
  if (v === undefined || v === null) return '—';
  const opt = k => (p.varianty.find(o => o.k === k) || {}).t || k;
  switch (p.tip) {
    case 'vremya': return v;
    case 'chislo': return fmt(v) + (p.edinica ? ' ' + p.edinica : '');
    case 'shkala': return v + ' из 10';
    case 'odin': case 'chastota': return opt(v);
    case 'neskolko': return v.k.map(k => k === 'drugoe' && v.drugoe ? 'Другое: ' + v.drugoe : opt(k)).join(', ');
    case 'procent': return `Беру ${100 - v}% · Даю ${v}%`;
  }
  return String(v);
}
function tekstOtveta(v, o, tochka) {
  const s = o && (tochka === 'a' ? o.sa : o.sb);
  if (!s) return '—';
  if (s === 'neznayu') return 'Не знаю';
  if (s === 'neaktualno') return 'Не актуально';
  const vals = tochka === 'b' && s === 'ostavit' ? o.a : o[tochka];
  const parts = v.polya.map(p => (v.polya.length > 1 ? p.podpis + ': ' : '') + oboznach(p, vals[p.id]));
  return parts.join(' · ') + (s === 'ostavit' ? ' (оставить как сейчас)' : '');
}

// ---------- круговая карта счастья ----------
function pt(cx, cy, r, a) { const t = a * Math.PI / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; }
function arc(cx, cy, r, a0, a1) { const [x0, y0] = pt(cx, cy, r, a0), [x1, y1] = pt(cx, cy, r, a1); return `M${cx},${cy} L${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1} Z`; }
function ring(cx, cy, r, a0, a1) { const [x0, y0] = pt(cx, cy, r, a0), [x1, y1] = pt(cx, cy, r, a1); return `M${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1}`; }
// Части карты общие для экрана (SVG) и картинки (canvas). vals — балл А по рычагам (0–10 или null), точка Б всегда 10.
function kartaParts(vals, {R = 100, cx = 150, cy = 150, vals2 = null, sel = null, big = true} = {}) {
  const r0 = R * 0.16, parts = [];
  for (let k = 1; k <= 5; k++) parts.push({circle: [cx, cy, r0 + (R - r0) * k / 5], stroke: '#E1E7E3', w: big ? 1 : 2});
  S.k.rychagi.forEach((l, i) => {
    const a0 = -110 + i * 40 + 1.2, a1 = a0 + 40 - 2.4, c = SF[l.sfera].c, v = vals[l.id];
    parts.push({d: arc(cx, cy, R, a0, a1), fill: c, op: sel === l.id ? .3 : .15, id: l.id});
    const rr = x => r0 + (R - r0) * x / 10;
    if (vals2) {
      if (v != null) parts.push({d: arc(cx, cy, rr(v), a0, a1), fill: '#8D9C96', op: .5});
      const v2 = vals2[l.id];
      if (v2 != null) parts.push({d: arc(cx, cy, rr(v2), a0 + 4, a1 - 4), fill: c, op: .95});
    } else if (v != null) {
      parts.push({d: arc(cx, cy, rr(v), a0, a1), fill: c, op: .95});
    }
    const mid = (a0 + a1) / 2, [px] = pt(cx, cy, R, mid), an = px > cx + 24 ? 'start' : px < cx - 24 ? 'end' : 'middle';
    const [lx, ly] = pt(cx, cy, R + R * (an === 'middle' ? .2 : .1), mid);
    const val = vals2 ? ((v != null ? fmt(v) : '—') + (vals2[l.id] != null ? '→' + fmt(vals2[l.id]) : '')) : (v != null ? fmt(v) : '—');
    parts.push({an, label: [lx, ly + (an === 'middle' && ly < cy ? -6 : 0), l.korotko || l.nazvanie, val, l.id]});
  });
  [['#2AAFA3', -110], ['#1F4A3D', 10], ['#C6A14A', 130]].forEach(([c, a]) => parts.push({ring: ring(cx, cy, R + R * .05, a + 2, a + 118), stroke: c, w: big ? 4 : 8}));
  parts.push({circle: [cx, cy, r0], fill: '#fff', stroke: '#C6A14A', w: big ? 2 : 4});
  return parts;
}
function kartaSVG(vals, opt = {}) {
  const parts = kartaParts(vals, opt);
  let hh = '';
  for (const p of parts) {
    if (p.circle) hh += `<circle cx="${p.circle[0]}" cy="${p.circle[1]}" r="${p.circle[2]}" fill="${p.fill || 'none'}" stroke="${p.stroke}" stroke-width="${p.w}"/>`;
    else if (p.d) hh += `<path d="${p.d}" fill="${p.fill}" opacity="${p.op}" ${p.id ? `class="sec" data-l="${p.id}" tabindex="0" role="button" aria-label="${esc(L(p.id).nazvanie)}"` : ''}/>`;
    else if (p.ring) hh += `<path d="${p.ring}" fill="none" stroke="${p.stroke}" stroke-width="${p.w}" stroke-linecap="round"/>`;
    else if (p.label) hh += `<g class="seclab" data-l="${p.label[4]}"><text x="${p.label[0]}" y="${p.label[1]}" text-anchor="${p.an}" dominant-baseline="middle" font-family="Manrope" font-size="11.5" font-weight="700" fill="#16271F">${esc(p.label[2])}</text><text x="${p.label[0]}" y="${p.label[1] + 13}" text-anchor="${p.an}" dominant-baseline="middle" font-family="Manrope" font-size="11" font-weight="800" fill="#5F716A">${esc(p.label[3])}</text></g>`;
  }
  return `<svg viewBox="-50 0 400 300" role="img" aria-label="Моя карта счастья">${hh}</svg>`;
}
function ballyA(r = '1') { const o = {}; for (const id in (S.st.karta[r] || {})) o[id] = S.st.karta[r][id].a; return o; }

// ---------- запуск ----------
async function start() {
  const tg = window.Telegram && Telegram.WebApp;
  if (tg && tg.initData) { S.tg = tg; try { tg.ready(); tg.expand(); } catch (e) {} }
  try { S.k = await api('/api/kontent'); } catch (e) { return oshibkaEkran(e.message); }
  try { S.st = await api('/api/ya'); } catch (e) {
    if (e.code !== 401) return oshibkaEkran(e.message);
    if (S.tg && S.k.telegram) { try { S.st = await api('/api/tg', {initData: S.tg.initData}); } catch (e2) { toast(e2.message); } }
  }
  window.addEventListener('hashchange', render);
  render();
}
function oshibkaEkran(msg) {
  APP().innerHTML = `<div class="body center"><h2 class="t">Не получилось открыть</h2><p class="sub">${esc(msg)}</p><button class="btn tur mt16" onclick="location.reload()">Попробовать снова</button></div>`;
}
const SEEN = () => 'rg_privet_' + (S.st ? S.st.ya.id : '');

// Куда перенаправить, если раздел ещё закрыт
function dostup(r, a) {
  const p = put(), demo = p.demo;
  if (r === 'stoyanka' || r === 'vopros') {
    const lid = r === 'stoyanka' ? a : (Qv(a) || {}).rychag, i = S.k.rychagi.findIndex(l => l.id === lid);
    if (i < 0) return 'karta';
    if (!demo && !lstate(lid).gotovo && !S.k.rychagi.slice(0, i).every(l => stopDone(l.id))) return 'karta';
    return null;
  }
  if (['karta-schastya', 'vebinar', 'kabinet'].includes(r)) return p.den1 || demo ? null : 'karta';
  if (['den2', 'privychki', 'nastroyka', 'start'].includes(r)) return p.den2_otkryt ? null : 'karta';
  if (r === 'plan') return p.den2 || demo ? null : (p.den2_otkryt ? 'privychki' : 'karta');
  if (r === 'vershina') return p.den3_otkryt ? null : 'karta';
  if (r === 'itog') return p.den3 || demo ? null : 'karta';
  if (r === 'bis') return p.bis_otkryt ? null : 'karta';
  if (r === 'segodnya') return p.den2 || demo ? null : 'karta';
  if (r === 'povtor') return p.povtor_otkryt ? null : 'segodnya';
  return null;
}
const ZAKRYTO = {'karta-schastya': 'Карта появится после диагностики', vebinar: 'Вебинар откроется после диагностики', kabinet: 'Кабинет откроется после диагностики',
  den2: 'День 2 откроется после диагностики', privychki: 'День 2 откроется после диагностики', nastroyka: 'День 2 откроется после диагностики', start: 'День 2 откроется после диагностики',
  vershina: 'Вершина откроется после плана действий', itog: 'Итог откроется после медитации', bis: 'Предложение откроется после медитации', segodnya: 'Отметки начнутся после плана действий'};

function render() {
  window.scrollTo(0, 0);
  APP().classList.remove('dark');
  const hs = decodeURIComponent(location.hash.slice(1));
  const tb = $('#tabbar');
  if (hs.startsWith('novyy-parol=')) { tb.classList.add('hidden'); return ekranNovyyParol(hs.slice(12)); }
  if (!S.st) { tb.classList.add('hidden'); return ekranVhod(); }
  if (!S.st.ya.soglasie) { tb.classList.add('hidden'); return ekranSoglasie(); }
  tb.classList.remove('hidden');
  const [r, a, b] = hs.split('/');
  const p = put(), demo = p.demo;
  const kabOtkryt = p.den1 || demo, segOtkryt = p.den2 || demo;
  tb.querySelectorAll('a').forEach(x => {
    const t = x.dataset.tab;
    const kab = ['kabinet', 'karta-schastya', 'vebinar', 'itog', 'bis', 'plan'];
    x.classList.toggle('on', t === (r || 'karta') || (t === 'karta' && ['privet', 'den1', 'stoyanka', 'vopros', 'den2', 'privychki', 'nastroyka', 'start', 'vershina'].includes(r)) ||
      (t === 'kabinet' && kab.includes(r)) || (t === 'segodnya' && r === 'povtor'));
    x.classList.toggle('lock', (t === 'kabinet' && !kabOtkryt) || (t === 'segodnya' && !segOtkryt));
  });
  const red = dostup(r, a);
  if (red) { if (ZAKRYTO[r]) toast(ZAKRYTO[r]); return go(red); }
  if ((!r || r === 'karta') && !S.st.ya.imya) return;
  const f = {privet: ekranPrivet, den1: ekranDen1, stoyanka: () => ekranStoyanka(a), vopros: () => ekranVopros(a, b === '2' ? 2 : 1), 'karta-schastya': ekranKartaSchastya,
    vebinar: ekranVebinar, den2: ekranDen2, privychki: ekranPrivychki, nastroyka: ekranNastroyka, start: ekranStart, plan: ekranPlan, vershina: ekranVershina, itog: ekranItog,
    kabinet: ekranKabinet, bis: ekranBis, segodnya: ekranSegodnya, povtor: ekranPovtor, profil: ekranProfil}[r];
  if (!r || r === 'karta') {
    if (!f && !localStorage.getItem(SEEN()) && !gotovoOtvetov() && !p.den1) return go('privet');
    return ekranKarta();
  }
  (f || ekranKarta)();
}
document.addEventListener('click', e => {
  const a = e.target.closest('.tabbar a.lock');
  if (a) { e.preventDefault(); toast(a.dataset.tab === 'kabinet' ? 'Кабинет откроется после диагностики' : 'Откроется после плана действий'); }
});

// ---------- вход ----------
function hero(maly) {
  const [n1, ...n2] = (T('nazvanie') || 'Рычаги счастья').split(' ');
  return `<div class="hero ${maly ? 'small' : ''}">
    <div class="ph"><img src="img/gulnara.jpg" alt="Гульнара Хакимова"></div>
    <div class="brand">${esc(n1)} <em>${esc(n2.join(' '))}</em></div>
    <div class="slog">${esc(T('podzagolovok'))}</div>
    <svg class="mtn" viewBox="0 0 340 110" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 110 L0 82 L60 42 L95 64 L150 10 L205 60 L240 38 L340 88 L340 110Z" fill="#2A5E4E" opacity=".55"/>
      <path d="M0 110 L0 94 L80 60 L130 82 L190 36 L250 78 L300 62 L340 86 L340 110Z" fill="#fff"/>
    </svg></div>`;
}
function ekranVhod(rezhim) {
  rezhim = rezhim || S.buf.vhod || 'reg';
  S.buf.vhod = rezhim;
  APP().innerHTML = hero() + `<div class="body" style="padding-top:0">
    <div class="triad"><span style="background:var(--tur-soft);color:var(--tur-deep)">Тело</span><span style="background:var(--spruce-soft);color:var(--spruce)">Ум</span><span style="background:var(--gold-soft);color:var(--gold-deep)">Душа</span></div>
    <div class="facts"><div><b>3</b><small>уровня</small></div><div><b>9</b><small>рычагов</small></div><div><b>63</b><small>привычки</small></div></div>
    <div class="seg2" role="tablist"><button class="${rezhim === 'reg' ? 'on' : ''}" data-r="reg">Начать путешествие</button><button class="${rezhim === 'vhod' ? 'on' : ''}" data-r="vhod">Я уже в пути — войти</button></div>
    <form id="f" novalidate>
      ${rezhim === 'reg' ? `<label class="field"><span>Как к тебе обращаться</span><input name="imya" autocomplete="given-name" maxlength="60" required></label>` : ''}
      <label class="field"><span>Почта</span><input name="email" type="email" autocomplete="email" inputmode="email" required></label>
      <label class="field"><span>Пароль${rezhim === 'reg' ? ' — не короче 8 символов' : ''}</span><input name="parol" type="password" autocomplete="${rezhim === 'reg' ? 'new-password' : 'current-password'}" minlength="8" required></label>
      ${rezhim === 'reg' ? `<label class="check"><input type="checkbox" name="soglasie"><span>Даю <a href="soglasie.html" target="_blank">согласие на обработку персональных данных</a> и принимаю <a href="politika.html" target="_blank">политику конфиденциальности</a></span></label>` : ''}
      <div class="err" id="err"></div>
      <button class="btn tur mt8" type="submit">${rezhim === 'reg' ? 'Начать путешествие' : 'Войти'}</button>
    </form>
    ${rezhim === 'vhod' ? `<p class="author">Забыла пароль? Напиши Гульнаре — она пришлёт ссылку для нового пароля.</p>` : ''}
    <div class="author">${esc(T('avtor'))}</div></div>`;
  APP().querySelectorAll('.seg2 button').forEach(b => b.onclick = () => ekranVhod(b.dataset.r));
  $('#f').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('button[type=submit]');
    const d = {email: f.email.value, parol: f.parol.value};
    if (rezhim === 'reg') { d.imya = f.imya.value; d.soglasie = f.soglasie.checked; }
    btn.disabled = true;
    try { S.st = await api(rezhim === 'reg' ? '/api/registraciya' : '/api/vhod', d); go('karta'); }
    catch (er) { $('#err').textContent = er.message; btn.disabled = false; }
  };
}
function ekranNovyyParol(kod) {
  APP().innerHTML = hero(true) + `<div class="body"><h2 class="t">Новый пароль</h2>
    <form id="f"><label class="field"><span>Придумай пароль — не короче 8 символов</span><input name="parol" type="password" autocomplete="new-password" minlength="8"></label>
    <div class="err" id="err"></div><button class="btn tur mt8">Сохранить и войти</button></form></div>`;
  $('#f').onsubmit = async e => {
    e.preventDefault();
    try { S.st = await api('/api/novyy-parol', {kod, parol: e.target.parol.value}); history.replaceState(null, '', location.pathname); toast('Пароль сохранён'); go('karta'); }
    catch (er) { $('#err').textContent = er.message; }
  };
}
function ekranSoglasie() {
  APP().innerHTML = hero(true) + `<div class="body"><h2 class="t">Здравствуй, ${esc(imya())}!</h2>
    <p class="sub">Чтобы сохранять твои ответы и собрать карту счастья, нужно твоё согласие.</p>
    <label class="check mt16"><input type="checkbox" id="sg"><span>Даю <a href="soglasie.html" target="_blank">согласие на обработку персональных данных</a> и принимаю <a href="politika.html" target="_blank">политику конфиденциальности</a></span></label>
    <div class="err" id="err"></div><button class="btn tur mt8" id="ok">Продолжить</button></div>`;
  $('#ok').onclick = async () => {
    try { S.st = await api('/api/soglasie', {soglasie: $('#sg').checked}); go('karta'); } catch (e) { $('#err').textContent = e.message; }
  };
}

// ---------- приветствие и введение дня 1 ----------
function ekranPrivet() {
  const privUrl = safeUrl(T('privet_audio_url'));
  APP().innerHTML = hero(true) + `<div class="body" style="padding-top:4px">
    <h2 class="t" style="text-align:center">${esc(T('privet_zagolovok'))}</h2>
    <div class="audiocard"><div class="ah"><img class="av" src="img/gulnara.jpg" alt=""><div><small>Аудиопослание</small><b>Гульнара Хакимова</b></div></div>
      ${privUrl ? pleerHtml('plp') : '<p class="sub" style="margin:10px 0 2px">Аудиопослание скоро появится. Путешествие можно начать уже сейчас</p>'}</div>
    <div class="prose" style="margin-top:14px">${P(T('privet_tekst'))}</div>
    <button class="btn tur mt16" id="nach">${esc(T('privet_knopka'))}</button></div>`;
  if (privUrl) pleerPodklyuchit('plp', privUrl, 'privet');
  $('#nach').onclick = () => { localStorage.setItem(SEEN(), '1'); go('den1'); };
}
function ekranDen1() {
  const first = S.k.rychagi.find(l => !stopDone(l.id)) || S.k.rychagi[0];
  APP().innerHTML = `<div class="body">
    <div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div class="step">День 1 · Осознание</div><div></div></div>
    <span class="tag telo">Я осознаю</span>
    <h2 class="t">${esc(T('den1_zagolovok'))}</h2>
    <div class="prose">${P(T('den1_vvod'))}</div>
    <div class="triad3"><div><b>3</b><small>уровня</small></div><div><b>9</b><small>стоянок</small></div><div><b>${vsegoOtvetov()}</b><small>вопроса</small></div></div>
    <button class="btn tur mt16" id="nach">${esc(T('den1_knopka'))}</button></div>`;
  $('#nazad').onclick = () => go('karta');
  $('#nach').onclick = () => { localStorage.setItem(SEEN(), '1'); go('stoyanka/' + first.id); };
}

// ---------- гора: путь ----------
const POS = [[92, 388], [206, 356], [122, 322], [212, 280], [112, 240], [200, 204], [132, 164], [194, 124], [158, 84]];
function sledStoyanka() { return S.k.rychagi.findIndex(l => !stopDone(l.id)); }
function sledShag() {
  const p = put(), i = sledStoyanka();
  if (i >= 0) {
    const l = S.k.rychagi[i], gg = gotovoOtvetov();
    if (!gg && !localStorage.getItem(SEEN())) return {h: 'privet', m: 'Начало пути', t: 'Приветствие и первая стоянка'};
    return {h: 'stoyanka/' + l.id, m: `День 1 · Стоянка ${i + 1} · ${SF[l.sfera].n}`, t: l.nazvanie};
  }
  if (!p.den2) {
    if (!p.vebinar_konec) return {h: 'karta-schastya', m: 'День 1 · Осознание', t: 'Моя карта счастья и вебинар'};
    return p.den2_otkryt ? {h: 'den2', m: 'День 2 · Действие', t: 'Выбрать привычки и составить план'} : {h: 'karta-schastya', m: 'День 2 откроется завтра', t: 'Посмотреть свою карту'};
  }
  if (!p.den3) return p.den3_otkryt ? {h: 'vershina', m: 'День 3 · Ресурс', t: 'Авторская ресурсная медитация'} : {h: 'plan', m: 'Вершина откроется завтра', t: 'Посмотреть свой план'};
  return {h: 'itog', m: 'Путь пройден', t: 'Моя карта, план и «Богатые и счастливые»'};
}
function ekranKarta() {
  const p = put(), nxt = sledStoyanka(), s = sledShag(), n = gotovoOtvetov(), vs = vsegoOtvetov();
  const den = !p.den1 ? 1 : !p.den2 ? 2 : !p.den3 ? 3 : 4;
  const dbtn = (d, nazv, done, open, hh) => `<button class="${done ? 'done' : den === d ? 'on' : ''} ${open ? '' : 'lock'}" data-h="${open ? hh : ''}" data-d="${d}">День ${d}<b>${done ? '✓ ' : ''}${nazv}</b></button>`;
  let stops = '';
  S.k.rychagi.forEach((l, i) => {
    const [x, y] = POS[i], done = stopDone(l.id), cur = i === nxt;
    const right = x < 158, lx = right ? x + 20 : x - 20;
    stops += `<g class="stop" tabindex="0" role="button" aria-label="Стоянка ${i + 1}: ${esc(l.nazvanie)}" data-i="${i}">`;
    if (cur) stops += `<circle cx="${x}" cy="${y}" r="16" fill="#2AAFA3" class="pulse"/>`;
    stops += `<circle cx="${x}" cy="${y}" r="${cur ? 16 : done ? 14 : 13}" fill="${done ? '#C6A14A' : cur ? '#2AAFA3' : '#1F4A3D'}" stroke="${!done && !cur && i >= 6 ? '#C6A14A' : '#fff'}" stroke-width="${done || cur ? 3 : 2}"/>`;
    stops += `<text x="${x}" y="${y + 4}" fill="#fff" text-anchor="middle" font-family="Manrope" font-weight="800" font-size="11">${done ? '✓' : i + 1}</text>`;
    stops += `<text x="${lx}" y="${y + 4}" text-anchor="${right ? 'start' : 'end'}" font-family="Manrope" font-size="10" font-weight="700" fill="#fff" stroke="#14332A" stroke-width="3" stroke-linejoin="round" paint-order="stroke" opacity="${done || cur ? 1 : .8}">${esc(l.korotko || l.nazvanie)}</text></g>`;
  });
  APP().innerHTML = `<div class="body">
    <div class="navbar"><div class="step">Привет, ${esc(imya())}</div><div class="fire">${n} из ${vs}</div></div>
    <div class="daybar">${dbtn(1, 'Осознание', !!p.den1, true, p.den1 ? 'karta-schastya' : s.h)}${dbtn(2, 'Действие', !!p.den2, p.den2_otkryt, p.den2 ? 'plan' : 'den2')}${dbtn(3, 'Ресурс', !!p.den3, p.den3_otkryt, 'vershina')}</div>
    <div class="mapwrap"><svg viewBox="0 0 316 420" preserveAspectRatio="xMidYMax meet">
      <defs><linearGradient id="mg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2C6553"/><stop offset="1" stop-color="#1F4A3D"/></linearGradient></defs>
      <circle cx="262" cy="56" r="22" fill="#F6EDD5"/>
      <path d="M-30 420 L60 190 L120 280 L200 150 L360 420Z" fill="#CFE3DC"/>
      <path d="M-40 420 L158 34 L356 420Z" fill="url(#mg)"/>
      <path d="M158 34 L180 76 L168 72 L158 86 L148 72 L136 76Z" fill="${p.den3 ? '#F0DCA0' : '#C6A14A'}"/>
      <line x1="0" y1="300" x2="316" y2="300" stroke="#fff" stroke-opacity=".35" stroke-dasharray="3 5"/>
      <line x1="0" y1="184" x2="316" y2="184" stroke="#fff" stroke-opacity=".35" stroke-dasharray="3 5"/>
      <g font-family="Manrope" font-size="9" font-weight="700" letter-spacing="1.5"><text x="10" y="410" fill="#2AAFA3">ТЕЛО</text><text x="10" y="292" fill="#8FB8AA">УМ</text><text x="10" y="176" fill="#C6A14A">ДУША</text></g>
      <polyline points="${POS.map(q => q.join(',')).join(' ')}" fill="none" stroke="#C6A14A" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round"/>
      ${stops}</svg></div>
    <button class="nextcard" data-h="${s.h}"><div class="ntx"><small>${esc(s.m)}</small><b>${esc(s.t)}</b></div><div class="go">→</div></button>
    ${p.den1 || p.demo ? `<button class="btn ghost mt12" data-h="karta-schastya">Моя карта счастья</button>` : ''}
  </div>`;
  APP().querySelectorAll('[data-h]').forEach(b => b.onclick = () => {
    if (b.dataset.h) go(b.dataset.h); else toast(b.dataset.d === '2' ? 'День 2 откроется после диагностики' : 'День 3 откроется после плана действий');
  });
  APP().querySelectorAll('.stop').forEach(g => {
    const [x, y] = POS[Number(g.dataset.i)];
    const bounds = g.getBBox();
    const left = Math.min(x - 20, bounds.x), right = Math.max(x + 20, bounds.x + bounds.width);
    const hit = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    hit.setAttribute('x', left); hit.setAttribute('y', y - 20); hit.setAttribute('width', right - left); hit.setAttribute('height', 40); hit.setAttribute('fill', 'transparent');
    g.prepend(hit);
    const f = () => {
      const i = +g.dataset.i, l = S.k.rychagi[i];
      if (put().demo || lstate(l.id).gotovo || i <= nxt || nxt < 0) go('stoyanka/' + l.id);
      else toast(`Сначала стоянка ${nxt + 1}: ${S.k.rychagi[nxt].nazvanie}`);
    };
    g.onclick = f; g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } };
  });
}

// ---------- аудиоплеер: воспроизведение, пауза, перемотка, длительность, повтор, позиция ----------
let zvuk = null, zvukDop = null, zvukT = 0;
function ostanovit(z) { try { z.onerror = z.onplay = z.onpause = z.ontimeupdate = z.onended = null; if (z.currentTime > 1 && !z.ended && z.__klyuch) sohranitPoziciyu(z.__klyuch, z.currentTime); z.pause(); } catch (e) {} }
function stopZvuk() { const z = zvuk, d = zvukDop; zvuk = zvukDop = null; if (z) ostanovit(z); if (d) ostanovit(d); }
window.addEventListener('hashchange', stopZvuk);
const mmss = s => isFinite(s) && s >= 0 ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : '—';
function sohranitPoziciyu(klyuch, sek, extra) {
  S.st.pozicii[klyuch] = Math.floor(sek);
  api('/api/pozitsiya', {klyuch, sek: Math.floor(sek), ...(extra || {})}).catch(() => {});
}
function pleer({url, klyuch, play, pos, cur, dur, rew, sun, naPlay, dop}) {
  url = safeUrl(url);
  if (!url) return;
  if (!dop) stopZvuk();
  const a = rgNewAudio(url);
  if (dop) zvukDop = a; else zvuk = a;
  a.__klyuch = klyuch;
  a.preload = 'metadata';
  const saved = (S.st.pozicii || {})[klyuch] || 0;
  const upd = () => { cur.textContent = mmss(a.currentTime); dur.textContent = mmss(a.duration); if (a.duration) pos.value = a.currentTime / a.duration * 100; };
  a.onloadedmetadata = () => {
    if (saved > 5 && a.duration && saved < a.duration - 5) { a.currentTime = saved; toast('Продолжаем с ' + mmss(saved)); }
    upd();
  };
  a.ontimeupdate = () => { upd(); if (Date.now() - zvukT > 15000) { zvukT = Date.now(); sohranitPoziciyu(klyuch, a.currentTime); } };
  a.onplay = () => { const drugoy = dop ? zvuk : zvukDop; if (drugoy && !drugoy.paused) drugoy.pause(); play.textContent = '❚❚'; play.setAttribute('aria-label', 'Пауза'); if (sun) sun.classList.add('igraet'); if (naPlay) naPlay(); };
  a.onpause = () => { play.textContent = '▶'; play.setAttribute('aria-label', 'Слушать'); if (sun) sun.classList.remove('igraet'); if (a.currentTime > 1) sohranitPoziciyu(klyuch, a.currentTime); };
  a.onended = () => { play.textContent = '▶'; if (sun) sun.classList.remove('igraet'); sohranitPoziciyu(klyuch, 0); };
  a.onerror = () => toast('Не получилось загрузить аудио. Проверь интернет');
  play.onclick = () => a.paused ? a.play().catch(() => toast('Нажми ещё раз, чтобы включить звук')) : a.pause();
  pos.oninput = () => { if (a.duration) a.currentTime = pos.value / 100 * a.duration; };
  if (rew) rew.onclick = () => { a.currentTime = 0; a.play().catch(() => {}); };
  upd();
}
function pleerHtml(id, dark) {
  return `<div class="pl ${dark ? 'dark' : ''}"><button class="play" id="${id}-play" aria-label="Слушать">▶</button>
    <div class="pl-mid"><input type="range" id="${id}-pos" min="0" max="100" step="0.1" value="0" aria-label="Перемотка"><div class="pl-t"><span id="${id}-cur">0:00</span><span id="${id}-dur">—</span></div></div>
    <button class="rew" id="${id}-rew" aria-label="Слушать сначала" title="Слушать сначала">↺</button></div>`;
}
function pleerPodklyuchit(id, url, klyuch, dop) {
  pleer({url, klyuch, dop, play: $('#' + id + '-play'), pos: $('#' + id + '-pos'), cur: $('#' + id + '-cur'), dur: $('#' + id + '-dur'), rew: $('#' + id + '-rew')});
}

// ---------- стоянка ----------
function stoyankaNav(l, i, hrefNazad) {
  const seg = S.k.rychagi.map((x, j) => `<i class="${stopDone(x.id) ? 'done' : j === i ? 'now' : ''}"></i>`).join('');
  return `<div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div class="step">Стоянка ${i + 1} из 9</div><div class="fire">${lstate(l.id).gotovo}/${lstate(l.id).vsego}</div></div><div class="segbar">${seg}</div>`;
}
function ekranStoyanka(id) {
  const l = L(id), i = S.k.rychagi.indexOf(l), qs = qOf(id), o1 = S.st.otvety['1'], st = lstate(id);
  const url = safeUrl((l.golos || {}).url), purl = safeUrl((l.praktika || {}).url);
  const pervyy = (qs.find(v => !o1[v.id] || o1[v.id].sa == null) || qs[0]).id;
  const hotovy = st.gotovo >= st.vsego;
  APP().innerHTML = `<div class="body">${stoyankaNav(l, i)}
    <span class="tag ${l.sfera}">${SF[l.sfera].lvl}</span>
    <h2 class="t">Стоянка №${i + 1} — ${esc(l.nazvanie)}</h2>
    <div class="audiocard"><div class="ah"><img class="av" src="img/gulnara.jpg" alt=""><div><small>Авторское аудио №${i + 1}</small><b>Гульнара Хакимова</b></div></div>
      ${url ? pleerHtml('pl') : '<p class="sub" style="margin:10px 0 2px">Авторское аудио скоро появится. Диагностику можно пройти уже сейчас</p>'}</div>
    ${purl ? `<div class="audiocard"><div class="ah"><img class="av" src="img/gulnara.jpg" alt=""><div><small>Практика</small><b>${esc(l.praktika.nazvanie || 'Практика')}</b></div></div>${pleerHtml('plp')}</div>` : ''}
    <div class="abrow"><div class="abbox a"><small>Моя точка А</small><b>сейчас</b></div><div class="abbox b"><small>Моя точка Б</small><b>как я хочу</b></div></div>
    <button class="btn tur mt8" id="dalee">${hotovy ? 'Изменить мои ответы' : st.gotovo ? 'Продолжить диагностику' : 'Перейти к диагностике'}</button>
    <button class="btn ghost mt8" id="dalshe">Далее</button>
    <div class="qlist"><b>Вопросы стоянки</b>${qs.map((v, j) => `<button class="qrow" data-q="${v.id}"><span class="n">${j + 1}</span><span class="t">${esc(v.nazvanie)}</span><span class="s ${zapolnenoQ(v.id) ? 'ok' : ''}">${zapolnenoQ(v.id) ? '✓' : '→'}</span></button>`).join('')}</div>
  </div>`;
  if (url) pleerPodklyuchit('pl', url, 'audio:' + id);
  if (purl) pleerPodklyuchit('plp', purl, 'praktika:' + id, true);
  $('#nazad').onclick = () => go('karta');
  $('#dalee').onclick = () => go('vopros/' + pervyy);
  $('#dalshe').onclick = () => {
    if (!hotovy && !put().demo) return toast('Сначала ответь на вопросы этой стоянки');
    const sl = S.k.rychagi[i + 1];
    go(sl ? 'stoyanka/' + sl.id : 'karta');
  };
  APP().querySelectorAll('.qrow').forEach(b => b.onclick = () => go('vopros/' + b.dataset.q));
}
function zapolnenoQ(qid, raund = '1') { const o = S.st.otvety[raund][qid]; return !!o && o.sa != null && (raund === '2' || o.sb != null); }

// ---------- вопрос диагностики: ответ А и ответ Б ----------
// Компоненты ввода: время, число, шкала 0–10, частота, один вариант, несколько вариантов, проценты.
function kompVremya(p, st, ch) {
  const inp = h('input', {type: 'time', class: 'timein', value: st.v || '', 'aria-label': p.podpis});
  inp.oninput = () => { st.v = inp.value || undefined; ch(); };
  return inp;
}
function kompChislo(p, st, ch) {
  const inp = h('input', {type: 'number', inputmode: 'decimal', class: 'numin', min: p.min, max: p.max, step: p.shag, placeholder: '—', 'aria-label': p.podpis});
  if (st.v != null) inp.value = st.v;
  const set = x => { x = Math.min(+p.max, Math.max(+p.min, Math.round(x * 100) / 100)); st.v = x; inp.value = x; ch(); };
  inp.oninput = () => { const x = parseFloat(String(inp.value).replace(',', '.')); st.v = isNaN(x) ? undefined : Math.min(+p.max, Math.max(+p.min, x)); ch(); };
  const base = () => st.v != null ? st.v : null;
  return h('div', {class: 'stepper2'},
    h('button', {type: 'button', 'aria-label': 'Меньше', onclick: () => set(base() == null ? (p.start ?? p.min) : base() - p.shag)}, '−'),
    h('div', {class: 'v'}, inp, h('small', {}, p.edinica || '')),
    h('button', {type: 'button', 'aria-label': 'Больше', onclick: () => set(base() == null ? (p.start ?? p.min) : base() + p.shag)}, '+'));
}
function kompShkala(p, st, ch) {
  const kn = [];
  const box = h('div', {class: 'sc11'}, Array.from({length: +p.max - +p.min + 1}, (_, i) => {
    const n = +p.min + i;
    const b = h('button', {type: 'button', class: 'sc ' + (st.v === n ? 'on' : ''), 'aria-label': String(n), onclick: () => { st.v = n; kn.forEach((x, j) => x.classList.toggle('on', +p.min + j === n)); ch(); }}, String(n));
    kn.push(b); return b;
  }));
  return h('div', {}, box, h('div', {class: 'scx'}, h('span', {}, p.min_podpis ? `${p.min} — ${p.min_podpis}` : String(p.min)), h('span', {}, p.max_podpis ? `${p.max} — ${p.max_podpis}` : String(p.max))));
}
function kompVarianty(p, st, ch) {
  const kn = [];
  return h('div', {class: 'chips'}, p.varianty.map(o => {
    const b = h('button', {type: 'button', class: 'chip ' + (st.v === o.k ? 'on' : ''), onclick: () => { st.v = o.k; kn.forEach((x, j) => x.classList.toggle('on', p.varianty[j].k === o.k)); ch(); }}, o.t);
    kn.push(b); return b;
  }));
}
function kompNeskolko(p, st, ch) {
  st.v = st.v || {k: []};
  const kn = [], tx = h('input', {class: 'drugoe', placeholder: 'Напиши своё', maxlength: 200, value: st.v.drugoe || ''});
  const obn = () => {
    kn.forEach((x, j) => x.classList.toggle('on', st.v.k.includes(p.varianty[j].k)));
    tx.style.display = p.drugoe && st.v.k.includes('drugoe') ? '' : 'none';
  };
  tx.oninput = () => { st.v.drugoe = tx.value; ch(); };
  const box = h('div', {class: 'chips'}, p.varianty.map(o => {
    const b = h('button', {type: 'button', class: 'chip', onclick: () => {
      const i = st.v.k.indexOf(o.k);
      if (i >= 0) st.v.k.splice(i, 1);
      else { if (p.isklyuch === o.k) st.v.k = []; else if (p.isklyuch) st.v.k = st.v.k.filter(x => x !== p.isklyuch); st.v.k.push(o.k); }
      obn(); ch();
    }}, o.t);
    kn.push(b); return b;
  }));
  obn();
  return h('div', {}, box, tx);
}
function kompProcent(p, st, ch) {
  const lab = h('div', {class: 'prc'});
  const inp = h('input', {type: 'range', min: 0, max: 100, step: 1, value: st.v ?? 50, 'aria-label': p.podpis});
  const upd = () => {
    const d = st.v ?? 50;
    inp.style.setProperty('--p', d + '%');
    lab.innerHTML = st.v == null ? '<span>Передвинь ползунок</span>' : `<span>Беру: <b>${100 - d}%</b></span><span>Даю: <b>${d}%</b></span>`;
  };
  inp.oninput = () => { st.v = +inp.value; upd(); ch(); };
  upd();
  return h('div', {class: 'rng'}, lab, inp, h('div', {class: 'scale'}, h('span', {}, 'беру'), h('span', {}, 'даю')));
}
const KOMP = {vremya: kompVremya, chislo: kompChislo, shkala: kompShkala, odin: kompVarianty, chastota: kompVarianty, neskolko: kompNeskolko, procent: kompProcent};
const polnoPole = (p, v) => v !== undefined && v !== null && (p.tip !== 'neskolko' || (v.k && v.k.length > 0));

function bufVoprosa(v, raund) {
  const key = 'q:' + v.id + ':' + raund;
  if (!S.buf[key]) {
    const o = S.st.otvety[String(raund)][v.id], o1 = S.st.otvety['1'][v.id];
    const kop = x => JSON.parse(JSON.stringify(x || {}));
    S.buf[key] = {
      a: {status: o ? o.sa : null, vals: o ? kop(o.a) : {}},
      b: raund === 2 ? {status: o1 ? o1.sb : null, vals: kop(o1 && o1.b)} : {status: o ? o.sb : null, vals: o ? kop(o.sb === 'ostavit' ? o.a : o.b) : {}},
    };
  }
  return S.buf[key];
}
function ekranVopros(qid, raund) {
  const v = Qv(qid);
  if (!v) return go('karta');
  const l = L(v.rychag), vs = S.k.voprosy, gi = vs.indexOf(v), qs = qOf(l.id), qi = qs.indexOf(v), li = S.k.rychagi.indexOf(l);
  if (raund === 2 && !put().povtor_otkryt) return go('segodnya');
  const buf = bufVoprosa(v, raund);
  const seg = qs.map((x, j) => `<i class="${zapolnenoQ(x.id, String(raund)) ? 'done' : j === qi ? 'now' : ''}"></i>`).join('');
  APP().innerHTML = `<div class="body">
    <div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div class="step">${raund === 2 ? 'Повторный замер · ' : ''}Стоянка ${li + 1} · вопрос ${qi + 1} из ${qs.length}</div><div class="fire">${gi + 1}/${vs.length}</div></div>
    <div class="segbar" style="grid-template-columns:repeat(${qs.length},1fr)">${seg}</div>
    <span class="tag ${l.sfera}">${SF[l.sfera].n} · ${esc(l.nazvanie)}</span>
    <div id="bloki"></div>
    <div class="err" id="err"></div>
    <div class="duo2"><button class="btn ghost" id="prev">← Назад</button><button class="btn tur" id="next">${gi === vs.length - 1 ? 'Завершить' : 'Дальше'}</button></div>
  </div>`;
  const bloki = $('#bloki');
  const blok = (tochka, tekst, bufB, mogutOstavit) => {
    const root = h('div', {class: 'qblock ' + tochka}), body = h('div', {class: 'qbody'});
    const st = bufB;
    const nazvanie = tochka === 'a' ? 'Моя точка А' : 'Моя точка Б';
    const chipsSt = h('div', {class: 'stchips'});
    const statuses = [['neznayu', 'Не знаю']];
    const chipEls = {};
    const vse = () => { st.vals = st.vals || {}; };
    const risuyVvod = () => {
      body.innerHTML = '';
      vse();
      if (st.status === 'neznayu' || st.status === 'neaktualno') {
        body.append(h('p', {class: 'sub stmsg'}, st.status === 'neznayu' ? 'Отмечено «не знаю». Этот показатель не будет учтён в карте' : 'Отмечено «не актуально». Этот показатель исключён из анализа'));
        return;
      }
      if (st.status === 'ostavit') {
        const a = buf.a.vals;
        body.append(h('p', {class: 'sub stmsg'}, 'Остаётся как сейчас: ' + v.polya.map(p => (v.polya.length > 1 ? p.podpis + ' — ' : '') + oboznach(p, a[p.id])).join('; ')));
        return;
      }
      v.polya.forEach(p => {
        const sub = h('div', {class: 'pole'});
        if (v.polya.length > 1) sub.append(h('div', {class: 'plabel'}, p.podpis));
        st.vals[p.id] = st.vals[p.id];
        const stP = {get v() { return st.vals[p.id]; }, set v(x) { if (x === undefined) delete st.vals[p.id]; else st.vals[p.id] = x; }};
        sub.append(KOMP[p.tip](p, stP, () => { st.status = 'ok'; obnovit(); }));
        body.append(sub);
      });
    };
    const obnovit = () => { Object.entries(chipEls).forEach(([k, e]) => e.classList.toggle('on', st.status === k)); if (tochka === 'a') obnovitB(); };
    statuses.forEach(([k, t]) => {
      const b = h('button', {type: 'button', class: 'stchip', onclick: () => {
        if (st.status === k) { st.status = null; } else {
          if (k === 'ostavit' && buf.a.status !== 'ok') return toast('Сначала ответь в точке А');
          st.status = k;
        }
        if (tochka === 'a' && st.status === 'neaktualno') buf.b.status = 'neaktualno';
        risuyVvod(); obnovit(); if (tochka === 'a') risuyB();
      }}, t);
      chipEls[k] = b; chipsSt.append(b);
    });
    root.append(h('div', {class: 'qhead'}, h('span', {class: 'qt'}, nazvanie), h('small', {}, tochka === 'a' ? 'сейчас' : 'хочу')), h('p', {class: 'qtext'}, tekst), body, chipsSt);
    risuyVvod(); obnovit();
    return {root, risuyVvod, obnovit};
  };
  let blokB = null, blokA = null;
  const risuyB = () => {
    if (!blokB) return;
    const hide = buf.a.status === 'neaktualno';
    blokB.root.style.display = hide ? 'none' : '';
    if (buf.b.status === 'ostavit' && buf.a.status !== 'ok') buf.b.status = null;
    blokB.risuyVvod(); blokB.obnovit();
  };
  const obnovitB = () => { if (blokB && buf.b.status === 'ostavit') blokB.risuyVvod(); };
  blokA = blok('a', v.vopros_a, buf.a, false);
  bloki.append(blokA.root);
  if (raund === 2) {
    const o1 = S.st.otvety['1'][v.id];
    bloki.append(h('div', {class: 'qblock b ro'}, h('div', {class: 'qhead'}, h('span', {class: 'qt'}, 'Моя точка Б'), h('small', {}, 'из первого замера')),
      h('p', {class: 'qtext'}, tekstOtveta(v, o1, 'b'))));
  } else {
    blokB = blok('b', v.vopros_b, buf.b, true);
    bloki.append(blokB.root);
    risuyB();
  }
  $('#nazad').onclick = () => go(raund === 2 ? 'povtor' : 'stoyanka/' + l.id);
  $('#prev').onclick = () => { if (qi > 0 || gi > 0) go('vopros/' + vs[Math.max(0, gi - 1)].id + (raund === 2 ? '/2' : '')); else go('stoyanka/' + l.id); };
  const polny = (b) => b.status && (b.status !== 'ok' || v.polya.every(p => polnoPole(p, b.vals[p.id])));
  $('#next').onclick = async e => {
    const A = buf.a, B = buf.b;
    if (!polny(A)) { $('#err').textContent = A.status === 'ok' ? 'В точке А заполни все поля' : 'В точке А выбери ответ или отметь «не знаю»'; return; }
    if (raund === 1 && A.status !== 'neaktualno' && !polny(B)) { $('#err').textContent = B.status === 'ok' ? 'В точке Б заполни все поля' : 'В точке Б выбери ответ или отметь «не знаю»'; return; }
    $('#err').textContent = '';
    e.target.disabled = true;
    const bylDen1 = !!put().den1, bylaStoyanka = stopDone(l.id);
    const d = {vopros: v.id, raund, sa: A.status, a: A.status === 'ok' ? A.vals : {}};
    if (raund === 1) { d.sb = A.status === 'neaktualno' ? 'neaktualno' : B.status; d.b = B.status === 'ok' ? B.vals : {}; }
    try {
      S.st = await api('/api/otvet', d);
      delete S.buf['q:' + v.id + ':' + raund];
      if (raund === 2) {
        const sl = vs[gi + 1];
        if (!sl) { toast('Замер сохранён'); return go('povtor'); }
        return go('vopros/' + sl.id + '/2');
      }
      if (!bylDen1 && put().den1) { S.buf.pervayaKarta = true; toast('Диагностика пройдена. Карта счастья готова'); return go('karta-schastya'); }
      if (qi === qs.length - 1) {
        toast(bylaStoyanka ? 'Изменения сохранены' : `Стоянка «${l.nazvanie}» пройдена`);
        const nx = S.k.rychagi[li + 1];
        return go(bylaStoyanka || !nx || put().demo ? 'stoyanka/' + l.id : 'stoyanka/' + nx.id);
      }
      go('vopros/' + qs[qi + 1].id);
    } catch (er) { $('#err').textContent = er.message; e.target.disabled = false; }
  };
}

// ---------- карта счастья ----------
function ekranKartaSchastya() {
  const p = put(), vals = ballyA('1'), sel = S.buf.sel || null;
  const potomuchto = !p.vebinar_konec && !p.den2;
  APP().innerHTML = `<div class="body">
    <div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div class="step">Моя карта счастья</div><div class="fire">${gotovoOtvetov()}/${vsegoOtvetov()}</div></div>
    ${S.buf.pervayaKarta ? `<h2 class="t" style="text-align:center;margin-top:0">${esc(T('diag_final_zagolovok'))}</h2>` : `<h2 class="t" style="text-align:center;margin-top:0">Моя карта счастья</h2>`}
    <p class="sub" style="text-align:center">Три уровня · девять рычагов. Точка Б — твоё желаемое состояние, она всегда равна 10</p>
    <div class="wheelbox" id="wb">${kartaSVG(vals, {sel})}</div>
    <div class="wkey"><span><i style="background:#8a9a93"></i>Точка А — сейчас</span><span><i style="background:var(--tur);opacity:.35"></i>Точка Б — 10</span></div>
    <div class="wkey"><span><i style="background:var(--tur)"></i>Тело</span><span><i style="background:var(--spruce)"></i>Ум</span><span><i style="background:var(--gold)"></i>Душа</span></div>
    <div id="det"></div>
    ${p.den1 || p.demo ? `<div class="card" style="background:var(--gold-soft);border:0"><div class="prose sm">${P(T('diag_final'))}</div>
      <button class="btn gold mt8" id="veb">${esc(T('diag_final_knopka'))}</button>
      ${p.den2_otkryt ? `<button class="link" id="den2">${esc(T('posle_vebinara_knopka'))} без вебинара</button>` : ''}</div>` : ''}
    <div class="duo"><button class="btn ghost" id="kartinka">Сохранить картинкой</button><button class="btn tur" id="otpr">${p.pasport_otpravlen ? 'Отправлено ✓' : 'Отправить Гульнаре'}</button></div>
    <div id="otprForm" class="hidden mt12"><label class="field"><span>Хочешь что-то написать Гульнаре? Можно не писать</span><textarea class="ta" id="slovo" maxlength="1500"></textarea></label>
      <button class="btn gold" id="otprOk">Отправить карту</button></div>
    ${p.pasport_otpravlen ? `<p class="sub mt8" style="text-align:center">Карта у Гульнары с ${esc(dataRu(p.pasport_otpravlen))}</p>` : ''}
    <div id="kartinkaBox" class="hidden mt16" style="text-align:center"><img id="kimg" alt="Карта счастья картинкой" style="width:100%;border-radius:16px;box-shadow:0 10px 30px -10px rgba(0,0,0,.3)"><p class="sub mt8">На телефоне нажми на картинку и удерживай, чтобы сохранить. <a id="kdl" download="karta-schastya.png">Скачать файл</a></p></div>
    <p class="note2">${esc((T('predupr') || [])[0] || '')}</p>
  </div>`;
  const detail = () => {
    const el = $('#det'); if (!el) return;
    const sl = S.buf.sel;
    if (!sl) { el.innerHTML = `<p class="sub" style="text-align:center;margin:4px 0 12px">Нажми на сектор, чтобы увидеть свои ответы</p>`; return; }
    const l = L(sl), o1 = S.st.otvety['1'], k1 = S.st.karta['1'][sl] || {};
    el.innerHTML = `<div class="detail" style="border-color:${SF[l.sfera].c}"><div class="dh"><div><small>${SF[l.sfera].lvl}</small><b>${esc(l.nazvanie)}</b></div><div class="dv">${k1.a != null ? fmt(k1.a) : '—'}<em>/10</em></div></div>
      ${k1.a == null ? `<p class="sub">По этому рычагу пока нет ответов, которые можно сравнить${S.st.rek[sl].netdannyh ? '' : ' («не знаю» и «не актуально» в карту не входят)'}</p>` : ''}
      ${qOf(sl).map(v => `<div class="drow"><b>${esc(v.nazvanie)}</b><div><span class="ta_">А</span> ${esc(tekstOtveta(v, o1[v.id], 'a'))}</div><div><span class="tb_">Б</span> ${esc(tekstOtveta(v, o1[v.id], 'b'))}</div></div>`).join('')}
      <button class="btn ghost mt8" id="izm">Изменить ответы</button></div>`;
    $('#izm').onclick = () => go('vopros/' + qOf(sl)[0].id);
  };
  const vybrat = id => { S.buf.sel = S.buf.sel === id ? null : id; $('#wb').innerHTML = kartaSVG(vals, {sel: S.buf.sel}); podklSektory(); detail(); if (S.buf.sel) $('#det').scrollIntoView({behavior: 'smooth', block: 'nearest'}); };
  const podklSektory = () => APP().querySelectorAll('#wb .sec, #wb .seclab').forEach(el => { el.onclick = () => vybrat(el.dataset.l); el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); vybrat(el.dataset.l); } }; });
  podklSektory(); detail();
  $('#nazad').onclick = () => { S.buf.pervayaKarta = false; go('kabinet'); };
  if ($('#veb')) $('#veb').onclick = () => { S.buf.pervayaKarta = false; go('vebinar'); };
  if ($('#den2')) $('#den2').onclick = () => go('den2');
  $('#otpr').onclick = () => $('#otprForm').classList.toggle('hidden');
  $('#otprOk').onclick = async e => {
    e.target.disabled = true;
    try { S.st = await api('/api/pasport', {slovo: $('#slovo').value}); toast('Карта отправлена Гульнаре'); render(); }
    catch (er) { toast(er.message); e.target.disabled = false; }
  };
  $('#kartinka').onclick = async e => {
    e.target.disabled = true;
    try { const url = await kartaPNG(); $('#kimg').src = url; $('#kdl').href = url; $('#kartinkaBox').classList.remove('hidden'); $('#kartinkaBox').scrollIntoView({behavior: 'smooth'}); }
    catch (er) { toast('Не получилось собрать картинку'); }
    e.target.disabled = false;
  };
}
function zagruzitImg(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }); }
function strokiTeksta(ctx, t, w) {
  const slova = String(t).split(/\s+/), out = []; let s = '';
  for (const x of slova) { const n = s ? s + ' ' + x : x; if (ctx.measureText(n).width > w && s) { out.push(s); s = x; } else s = n; }
  if (s) out.push(s); return out;
}
async function kartaPNG() {
  await document.fonts.ready;
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#FFFDF7'); g.addColorStop(1, '#FFFFFF');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#C6A14A'; x.lineWidth = 4; x.beginPath(); x.roundRect(50, 50, W - 100, H - 100, 48); x.stroke();
  x.fillStyle = '#A8853A'; x.font = '800 30px Manrope'; x.letterSpacing = '6px'; x.fillText('МОЯ КАРТА СЧАСТЬЯ', 110, 170); x.letterSpacing = '0px';
  x.fillStyle = '#14332A'; x.font = '600 96px "Cormorant Garamond"'; x.fillText(imya(), 110, 270);
  x.fillStyle = '#5F716A'; x.font = '600 32px Manrope'; x.fillText(dataRu(put().den1 || S.st.segodnya), 110, 325);
  const parts = kartaParts(ballyA('1'), {R: 300, cx: 540, cy: 760, big: false});
  for (const p of parts) {
    x.globalAlpha = 1;
    if (p.circle) { x.beginPath(); x.arc(p.circle[0], p.circle[1], p.circle[2], 0, Math.PI * 2); if (p.fill) { x.fillStyle = p.fill; x.fill(); } x.strokeStyle = p.stroke; x.lineWidth = p.w; x.stroke(); }
    else if (p.d) { x.globalAlpha = p.op; x.fillStyle = p.fill; x.fill(new Path2D(p.d)); }
    else if (p.ring) { x.globalAlpha = 1; x.strokeStyle = p.stroke; x.lineWidth = 12; x.lineCap = 'round'; x.stroke(new Path2D(p.ring)); }
    else if (p.label) {
      x.globalAlpha = 1; x.textAlign = p.an === 'start' ? 'left' : p.an === 'end' ? 'right' : 'center';
      x.fillStyle = '#16271F'; x.font = '800 26px Manrope'; x.fillText(p.label[2], p.label[0], p.label[1] + 4);
      x.fillStyle = '#5F716A'; x.font = '800 24px Manrope'; x.fillText(p.label[3], p.label[0], p.label[1] + 34);
      x.textAlign = 'left';
    }
  }
  x.globalAlpha = 1;
  let y = 1210;
  x.fillStyle = '#5F716A'; x.font = '800 24px Manrope'; x.fillText('Точка А — сейчас · Точка Б — 10', 110, y);
  const start = S.st.privychki.filter(q => q.startovaya).slice(0, 3);
  if (start.length) {
    y += 70;
    x.fillStyle = '#14332A'; x.beginPath(); x.roundRect(110, y, W - 220, 120 + start.length * 110, 36); x.fill();
    x.fillStyle = '#C6A14A'; x.font = '800 24px Manrope'; x.fillText('МОИ СТАРТОВЫЕ ПРИВЫЧКИ', 150, y + 62);
    x.fillStyle = '#fff'; x.font = '600 30px Manrope';
    start.forEach((q, i) => { const st = strokiTeksta(x, q.nazvanie, 760); st.slice(0, 2).forEach((s, j) => x.fillText((j ? '' : '•  ') + s, j ? 190 : 150, y + 118 + i * 110 + j * 38)); });
    y += 120 + start.length * 110 + 50;
  }
  try {
    const im = await zagruzitImg('img/gulnara.jpg');
    x.save(); x.beginPath(); x.arc(160, y + 50, 50, 0, Math.PI * 2); x.clip(); x.drawImage(im, 110, y, 100, 100); x.restore();
    x.strokeStyle = '#C6A14A'; x.lineWidth = 4; x.beginPath(); x.arc(160, y + 50, 50, 0, Math.PI * 2); x.stroke();
  } catch (e) {}
  x.fillStyle = '#5F716A'; x.font = 'italic 500 30px Manrope'; x.fillText('Твоё счастье начинается с тебя', 240, y + 60);
  x.fillStyle = '#A8853A'; x.font = '700 26px Manrope'; x.textAlign = 'center';
  x.fillText((T('nazvanie') || 'Рычаги счастья') + ' · методика Гульнары Хакимовой', W / 2, H - 100);
  return c.toDataURL('image/png');
}

// ---------- вебинар ----------
function vstavkaVideo(url) {
  let m;
  if ((m = url.match(/^https:\/\/(?:www\.)?(?:youtube\.com\/watch\?(?:[^#]*&)?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{6,20})/i))) return 'https://www.youtube.com/embed/' + m[1];
  if ((m = url.match(/^https:\/\/rutube\.ru\/(?:video|play\/embed)\/([0-9a-f]{20,40})/i))) return 'https://rutube.ru/play/embed/' + m[1];
  if ((m = url.match(/^https:\/\/(?:www\.)?vimeo\.com\/(\d{5,12})/i))) return 'https://player.vimeo.com/video/' + m[1];
  if ((m = url.match(/^https:\/\/(?:www\.)?(?:vk\.com|vkvideo\.ru)\/video(-?\d+)_(\d+)/i))) return `https://vk.com/video_ext.php?oid=${m[1]}&id=${m[2]}&hd=2`;
  if (/^https:\/\/(?:vk\.com|vkvideo\.ru)\/video_ext\.php\?/i.test(url)) return url;
  return '';
}
function ekranVebinar() {
  const v = S.k.vebinar, url = safeUrl(v.url), p = put();
  const faylVideo = /^\/media\/.+\.(mp4|webm|m4v)$/i.test(url) || /^https:\/\/.+\.(mp4|webm|m4v)(\?.*)?$/i.test(url);
  const emb = !faylVideo && url ? vstavkaVideo(url) : '';
  let plr;
  if (!url) plr = `<div class="vplace"><b>Вебинар скоро появится</b><span>Видеозапись загрузит Гульнара. Дальше можно идти уже сейчас</span></div>`;
  else if (faylVideo) plr = `<video id="vid" class="vid" controls playsinline preload="metadata"${window.rgVideoSrc ? '' : ` src="${esc(url)}"`}></video>`;
  else if (emb) plr = `<div class="vframe"><iframe src="${esc(emb)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy" title="Вебинар"></iframe></div>`;
  else plr = `<a class="btn gold" href="${esc(url)}" target="_blank" rel="noopener">Открыть вебинар</a>`;
  APP().innerHTML = `<div class="body">
    <div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div class="step">День 1 · Вебинар</div><div></div></div>
    <span class="tag um">Авторский вебинар</span>
    <h2 class="t" style="font-size:25px">${esc(v.nazvanie)}</h2>
    <p class="sub">Длительность: ${esc(v.dlitelnost)} · можно смотреть в любое время и возвращаться</p>
    ${plr}
    ${emb || (!faylVideo && url) ? `<button class="btn ghost mt12" id="gotov">Я посмотрела вебинар</button>` : ''}
    <div class="card" style="background:var(--gold-soft);border:0"><h3 style="font-family:var(--serif);font-size:22px">${esc(T('posle_vebinara_zagolovok'))}</h3>
      <div class="prose sm">${P(T('posle_vebinara'))}</div>
      <button class="btn tur mt8" id="dalee">${esc(T('posle_vebinara_knopka'))}</button></div>
  </div>`;
  $('#nazad').onclick = () => go('kabinet');
  $('#dalee').onclick = () => go(p.den2_otkryt ? 'den2' : 'karta');
  const vid = $('#vid');
  if (vid && window.rgVideoSrc) window.rgVideoSrc(vid, url);
  if (vid) {
    const sv = (S.st.pozicii || {}).vebinar || 0;
    vid.onloadedmetadata = () => { if (sv > 5 && vid.duration && sv < vid.duration - 10) { vid.currentTime = sv; toast('Продолжаем с ' + mmss(sv)); } };
    vid.ontimeupdate = () => { if (Date.now() - zvukT > 15000) { zvukT = Date.now(); sohranitPoziciyu('vebinar', vid.currentTime); } };
    vid.onpause = () => { if (vid.currentTime > 1 && !vid.ended) sohranitPoziciyu('vebinar', vid.currentTime); };
    vid.onended = async () => { sohranitPoziciyu('vebinar', 0, {konec: true}); try { S.st = await api('/api/ya'); } catch (e) {} toast('Вебинар досмотрен'); };
  }
  if ($('#gotov')) $('#gotov').onclick = async e => { e.target.disabled = true; try { await api('/api/pozitsiya', {klyuch: 'vebinar', sek: 1, konec: true}); S.st = await api('/api/ya'); toast('Отлично! Идём дальше'); } catch (er) { toast(er.message); } e.target.disabled = false; };
}

// ---------- день 2: привычки ----------
function ekranDen2() {
  APP().innerHTML = `<div class="body">
    <div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div class="step">День 2 · Действие</div><div></div></div>
    <span class="tag telo">Я выбираю</span>
    <h2 class="t">${esc(T('den2_zagolovok'))}</h2>
    <div class="prose">${P(T('den2_vvod'))}</div>
    <button class="btn tur mt16" id="dalee">${esc(T('den2_knopka'))}</button>
    ${put().den2 ? `<button class="btn ghost mt8" id="plan">Мой план действий</button>` : ''}
    <button class="link mt8" id="karta">Вернуться к моей карте счастья</button></div>`;
  $('#nazad').onclick = () => go('kabinet');
  $('#dalee').onclick = () => go('privychki');
  if ($('#plan')) $('#plan').onclick = () => go('plan');
  $('#karta').onclick = () => go('karta-schastya');
}
function paramPo(hb) {
  return {minuty: hb.minuty ?? null, chastota: hb.chastota, vremya: hb.vremya, dney: 21};
}
function bufVybor() {
  if (!S.buf.vybor) S.buf.vybor = S.st.privychki.map(x => JSON.parse(JSON.stringify(x)));
  return S.buf.vybor;
}
function toggleBanka(hb) {
  const v = bufVybor(), i = v.findIndex(x => x.hid === hb.id);
  if (i >= 0) v.splice(i, 1);
  else v.push({hid: hb.id, nazvanie: hb.nazvanie, rychag: hb.rychag, svoya: false, param: paramPo(hb), startovaya: false});
}
function ekranPrivychki() {
  const vyb = bufVybor(), rek = S.st.rek, vse = S.k.privychki.filter(x => !x.skryta);
  const est = hid => vyb.some(x => x.hid === hid);
  const svoi = vyb.filter(x => x.svoya);
  const hCard = (hb, pochemu) => `<button class="hab ${est(hb.id) ? 'on' : ''}" data-h="${hb.id}" aria-pressed="${est(hb.id)}"><span class="ck">${est(hb.id) ? '✓' : ''}</span><span class="tx"><b>${esc(hb.nazvanie)}</b>${pochemu ? `<small>${esc(pochemu)}</small>` : ''}</span></button>`;
  const blokLev = l => {
    const r = rek[l.id], k1 = S.st.karta['1'][l.id] || {}, recs = r.h.map(Hb).filter(Boolean);
    const ostal = vse.filter(x => x.rychag === l.id && !r.h.includes(x.id));
    const otkryt = S.buf.pvOpen && S.buf.pvOpen[l.id] !== undefined ? S.buf.pvOpen[l.id] : recs.length > 0;
    const pochem = hb => 'Из ответов: ' + [...new Set((r.q[hb.id] || []).map(q => (Qv(q) || {}).nazvanie))].join(', ');
    let body = '';
    if (r.netdannyh) body = `<p class="sub">По этому рычагу нет ответов, которые можно сравнить. Можно выбрать привычку из общего списка</p>`;
    else if (r.sovpadenie && !recs.length) body = `<p class="sub okmsg">${esc(T('sovpadenie'))}</p>`;
    if (recs.length) body += `<div class="minihead">Рекомендации для тебя</div>` + recs.map(hb => hCard(hb, pochem(hb))).join('');
    if (r.neznayu) body += `<p class="sub">Где отмечено «не знаю», автоматических рекомендаций нет — выбери привычку наблюдения из списка ниже</p>`;
    if (ostal.length) body += `<details class="all" ${S.buf.pvAll && S.buf.pvAll[l.id] ? 'open' : ''} data-l="${l.id}"><summary>Все привычки рычага (${ostal.length})</summary>${ostal.map(hb => hCard(hb, hb.uslovie)).join('')}</details>`;
    body += svoi.filter(x => x.rychag === l.id).map(x => `<div class="hab on svoya"><span class="ck">✓</span><span class="tx"><b>${esc(x.nazvanie)}</b><small>Моя привычка</small></span><button class="x" data-del="${x.hid}" aria-label="Убрать">✕</button></div>`).join('');
    const kol = vyb.filter(x => x.rychag === l.id).length;
    return `<div class="plev ${otkryt ? 'open' : ''}" data-l="${l.id}"><button class="phead"><span class="ic" style="background:${SF[l.sfera].soft}">${esc(l.ikonka || '•')}</span>
      <span class="in"><b>${esc(l.nazvanie)}</b><small>${SF[l.sfera].n} · ${k1.a != null ? 'балл А ' + fmt(k1.a) + ' из 10' : 'нет баллов'}${recs.length ? ' · рекомендаций ' + recs.length : ''}</small></span>
      ${kol ? `<span class="cnt">${kol}</span>` : ''}<span class="chev">▾</span></button><div class="pbody">${body}</div></div>`;
  };
  APP().innerHTML = `<div class="body" style="padding-bottom:150px">
    <div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div class="step">День 2 · Мои привычки</div><div></div></div>
    <h2 class="t" style="margin-top:0">Выбери привычки</h2>
    <p class="sub mb12">Всего в банке ${vse.length} привычек. Начни с рекомендаций по своей карте или добавь свои. Не нужно менять всё и сразу</p>
    ${S.k.rychagi.map(blokLev).join('')}
    <div class="card own2"><h3>Добавить свою привычку</h3>
      <label class="field"><span>Что ты хочешь делать</span><input id="svNazv" maxlength="200" placeholder="Например: Пью травяной чай вечером"></label>
      <label class="field"><span>К какому рычагу относится</span><select id="svRych">${S.k.rychagi.map(l => `<option value="${l.id}">${esc(l.nazvanie)}</option>`).join('')}</select></label>
      <button class="btn ghost" id="svAdd">Добавить</button></div>
  </div>
  <div class="vbar"><div class="vin"><b id="vcnt"></b><button class="btn tur" id="vdalee">${esc(T('privychki_knopka'))}</button></div></div>`;
  const obn = () => { $('#vcnt').textContent = 'Выбрано привычек: ' + vyb.length; $('#vdalee').disabled = !vyb.length; };
  obn();
  S.buf.pvOpen = S.buf.pvOpen || {}; S.buf.pvAll = S.buf.pvAll || {};
  APP().querySelectorAll('.phead').forEach(b => b.onclick = () => { const pl = b.closest('.plev'); const o = pl.classList.toggle('open'); S.buf.pvOpen[pl.dataset.l] = o; });
  APP().querySelectorAll('details.all').forEach(d => d.ontoggle = () => { S.buf.pvAll[d.dataset.l] = d.open; });
  APP().querySelectorAll('.hab[data-h]').forEach(b => b.onclick = () => {
    toggleBanka(Hb(b.dataset.h));
    const on = vyb.some(x => x.hid === b.dataset.h);
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.querySelector('.ck').textContent = on ? '✓' : '';
    obn();
    const pl = b.closest('.plev'), kol = vyb.filter(x => x.rychag === pl.dataset.l).length;
    let c = pl.querySelector('.cnt');
    if (kol && !c) { c = h('span', {class: 'cnt'}); pl.querySelector('.phead .chev').before(c); }
    if (c) { if (kol) c.textContent = kol; else c.remove(); }
  });
  APP().querySelectorAll('[data-del]').forEach(b => b.onclick = e => { e.stopPropagation(); const i = vyb.findIndex(x => x.hid === b.dataset.del); if (i >= 0) vyb.splice(i, 1); ekranPrivychki(); });
  $('#svAdd').onclick = () => {
    const nz = $('#svNazv').value.trim();
    if (!nz) return toast('Напиши свою привычку');
    const hid = 'C' + Array.from(crypto.getRandomValues(new Uint8Array(4))).map(x => x.toString(16).padStart(2, '0')).join('');
    vyb.push({hid, nazvanie: nz, rychag: $('#svRych').value, svoya: true, param: {minuty: null, chastota: 'den', vremya: 'udobnoe', dney: 21}, startovaya: false});
    S.buf.pvOpen[$('#svRych').value] = true;
    toast('Привычка добавлена');
    ekranPrivychki();
  };
  $('#nazad').onclick = () => go('den2');
  $('#vdalee').onclick = () => { if (!vyb.length) return toast('Выбери хотя бы одну привычку'); go('nastroyka'); };
}

// ---------- настройка привычек ----------
function namerenie(x) {
  const pr = x.param, tip = x.svoya ? 'standart' : (Hb(x.hid) || {}).chastota_tip;
  const bits = [x.nazvanie];
  const t = [];
  if (pr.minuty) t.push(pr.minuty + ' ' + (pr.minuty % 10 === 1 && pr.minuty % 100 !== 11 ? 'минута' : 'минут'));
  t.push((CHASTOTY[pr.chastota] || '').toLowerCase());
  t.push((VREMYA[pr.vremya] || '').toLowerCase());
  return bits[0] + ' — ' + t.filter(Boolean).join(', ') + '. Период обязательства — ' + pr.dney + ' ' + (pr.dney === 21 ? 'день' : 'дней');
}
function ekranNastroyka() {
  const vyb = bufVybor();
  if (!vyb.length) return go('privychki');
  const kart = x => {
    const hb = x.svoya ? null : Hb(x.hid), pr = x.param, l = L(x.rychag);
    const tip = x.svoya ? 'standart' : hb.chastota_tip, minOk = x.svoya || (hb && hb.minuty != null);
    const chips = (lst, cur, dat, fmtf) => lst.map(v => `<button type="button" class="chip ${cur === v ? 'on' : ''}" data-hid="${x.hid}" data-f="${dat}" data-v="${v}">${esc(fmtf(v))}</button>`).join('');
    return `<div class="setcard" data-hid="${x.hid}"><div class="sh"><span class="tag ${l.sfera}">${esc(l.nazvanie)}</span><button class="x" data-del="${x.hid}" aria-label="Убрать привычку">✕</button></div>
      <h3>${esc(x.nazvanie)}</h3>
      ${minOk ? `<div class="flab">Продолжительность, минут</div><div class="chips">${chips(MINUTY, pr.minuty, 'minuty', v => v)}<input class="numsm" type="number" min="1" max="600" placeholder="Своё" value="${pr.minuty && !MINUTY.includes(pr.minuty) ? pr.minuty : ''}" data-hid="${x.hid}" data-own="1" aria-label="Своя продолжительность в минутах"></div>` : ''}
      <div class="flab">Как часто</div><div class="chips">${chips(CHAST_TIP[tip], pr.chastota, 'chastota', v => CHASTOTY[v])}</div>
      <div class="flab">Когда</div><div class="chips">${chips(Object.keys(VREMYA), pr.vremya, 'vremya', v => VREMYA[v])}</div>
      <div class="flab">На какой период беру обязательство</div><div class="chips">${chips(DNI_OBYAZ, pr.dney, 'dney', v => v + ' дней')}</div>
      <div class="intent"><small>Моё намерение</small><span id="in-${x.hid}">${esc(namerenie(x))}</span></div></div>`;
  };
  APP().innerHTML = `<div class="body" style="padding-bottom:150px">
    <div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div class="step">День 2 · Настройка</div><div class="fire">${vyb.length}</div></div>
    <h2 class="t" style="margin-top:0">Моё решение</h2>
    <p class="sub mb12">Определи, сколько времени уделять, как часто и когда. Периоды 7, 21 и 30 дней — это сроки личного обязательства, а не гарантированные сроки формирования привычки</p>
    ${vyb.map(kart).join('')}
  </div>
  <div class="vbar"><div class="vin"><b>Привычек: ${vyb.length}</b><button class="btn tur" id="vdalee">Дальше — стартовые привычки</button></div></div>`;
  const nz = hid => vyb.find(x => x.hid === hid);
  APP().querySelectorAll('.chip[data-f]').forEach(b => b.onclick = () => {
    const x = nz(b.dataset.hid), f = b.dataset.f;
    x.param[f] = (f === 'minuty' || f === 'dney') ? +b.dataset.v : b.dataset.v;
    const card = b.closest('.setcard');
    card.querySelectorAll(`.chip[data-f="${f}"]`).forEach(c => c.classList.toggle('on', c === b));
    if (f === 'minuty') { const o = card.querySelector('[data-own]'); if (o) o.value = ''; }
    $('#in-' + x.hid).textContent = namerenie(x);
  });
  APP().querySelectorAll('[data-own]').forEach(inp => inp.oninput = () => {
    const x = nz(inp.dataset.hid), m = parseInt(inp.value, 10);
    x.param.minuty = m >= 1 && m <= 600 ? m : null;
    inp.closest('.chips').querySelectorAll('.chip').forEach(c => c.classList.toggle('on', +c.dataset.v === x.param.minuty));
    $('#in-' + x.hid).textContent = namerenie(x);
  });
  APP().querySelectorAll('[data-del]').forEach(b => b.onclick = () => { const i = vyb.findIndex(x => x.hid === b.dataset.del); if (i >= 0) vyb.splice(i, 1); if (!vyb.length) return go('privychki'); ekranNastroyka(); });
  $('#nazad').onclick = () => go('privychki');
  $('#vdalee').onclick = async e => {
    e.target.disabled = true;
    try { S.st = await api('/api/privychki', {vybrannye: vyb}); S.buf.vybor = null; go('start'); }
    catch (er) { toast(er.message); e.target.disabled = false; }
  };
}

// ---------- три стартовые привычки ----------
function ekranStart() {
  const vyb = bufVybor();
  if (!vyb.length) return go('privychki');
  const kol = () => vyb.filter(x => x.startovaya).length;
  APP().innerHTML = `<div class="body" style="padding-bottom:150px">
    <div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div class="step">День 2 · Стартовые</div><div class="fire" id="skol"></div></div>
    <h2 class="t" style="margin-top:0">${esc(T('start_zagolovok'))}</h2>
    <div class="prose sm">${P(T('start_tekst'))}</div>
    <p class="sub mb12">Можно выбрать меньше трёх, если так комфортнее. Не обязательно по одной на каждый уровень</p>
    ${vyb.map(x => { const l = L(x.rychag); return `<button class="hab big ${x.startovaya ? 'on' : ''}" data-hid="${x.hid}"><span class="ck">${x.startovaya ? '✓' : ''}</span><span class="tx"><b>${esc(x.nazvanie)}</b><small>${SF[l.sfera].n} · ${esc(l.nazvanie)} · ${esc(CHASTOTY[x.param.chastota])}</small></span></button>`; }).join('')}
  </div>
  <div class="vbar"><div class="vin"><b id="vcnt"></b><button class="btn tur" id="vdalee">${esc(T('start_knopka'))}</button></div></div>`;
  const obn = () => { $('#skol').textContent = kol() + ' из 3'; $('#vcnt').textContent = 'Стартовых: ' + kol() + ' из 3'; };
  obn();
  APP().querySelectorAll('.hab[data-hid]').forEach(b => b.onclick = () => {
    const x = vyb.find(q => q.hid === b.dataset.hid);
    if (!x.startovaya && kol() >= 3) return toast('Стартовых привычек — не больше трёх. Сначала сними одну');
    x.startovaya = !x.startovaya;
    b.classList.toggle('on', x.startovaya); b.querySelector('.ck').textContent = x.startovaya ? '✓' : '';
    obn();
  });
  $('#nazad').onclick = () => go('nastroyka');
  $('#vdalee').onclick = async e => {
    if (!kol()) return toast('Отметь хотя бы одну стартовую привычку');
    e.target.disabled = true;
    try {
      S.st = await api('/api/privychki', {vybrannye: vyb});
      S.st = await api('/api/plan', {});
      S.buf.vybor = null; S.buf.planNovyy = true;
      go('plan');
    } catch (er) { toast(er.message); e.target.disabled = false; }
  };
}

// ---------- персональный план действий ----------
function ekranPlan() {
  const priv = S.st.privychki, start = priv.filter(x => x.startovaya), ost = priv.filter(x => !x.startovaya), p = put();
  const opis = x => { const pr = x.param; return [pr.minuty ? pr.minuty + ' мин' : '', CHASTOTY[pr.chastota], VREMYA[pr.vremya]].filter(Boolean).join(' · '); };
  const kartaX = x => { const l = L(x.rychag); return `<div class="planc"><span class="tag ${l.sfera}">${SF[l.sfera].n} — ${esc(l.nazvanie)}</span><b>${esc(x.nazvanie)}</b><div class="pm">${esc(opis(x))}</div><div class="po">Период обязательства — ${x.param.dney} ${x.param.dney === 21 ? 'день' : 'дней'}</div></div>`; };
  APP().innerHTML = `<div class="body">
    <div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div class="step">Мой маршрут к счастью</div><div></div></div>
    ${S.buf.planNovyy ? `<h2 class="t" style="margin-top:0">${esc(T('plan_zagolovok'))}</h2><div class="prose sm">${P(T('plan_tekst'))}</div>` : `<h2 class="t" style="margin-top:0">Мой маршрут к счастью</h2>`}
    <div class="minihead">Мои стартовые привычки</div>
    ${start.map(kartaX).join('') || '<p class="sub">Стартовые привычки не выбраны</p>'}
    ${ost.length ? `<p class="sub mt8">Остальные выбранные привычки сохраняются в персональном маршруте</p><details class="all"><summary>Остальные привычки (${ost.length})</summary>${ost.map(kartaX).join('')}</details>` : ''}
    <div class="duo"><button class="btn ghost" id="izm">Изменить привычки</button><button class="btn ghost" id="copy">Скопировать план</button></div>
    ${!p.den3 ? `<button class="btn tur mt12" id="dalee">${esc(T('plan_knopka'))}</button>` : `<button class="btn tur mt12" id="itog">К итогу программы</button>`}
  </div>`;
  $('#nazad').onclick = () => go(S.buf.planNovyy ? 'karta' : 'kabinet');
  $('#izm').onclick = () => { S.buf.vybor = null; S.buf.planNovyy = false; go('privychki'); };
  $('#copy').onclick = async () => {
    const t = ['Мой маршрут к счастью', '', 'Мои стартовые привычки:', ...start.map(x => '• ' + namerenie(x)), ...(ost.length ? ['', 'Остальные привычки:', ...ost.map(x => '• ' + namerenie(x))] : [])].join('\n');
    try { await navigator.clipboard.writeText(t); toast('План скопирован'); } catch (e) { toast('Не получилось скопировать'); }
  };
  if ($('#dalee')) $('#dalee').onclick = () => { S.buf.planNovyy = false; go(p.den3_otkryt ? 'vershina' : 'karta'); };
  if ($('#itog')) $('#itog').onclick = () => go('itog');
}

// ---------- день 3: вершина ----------
function ekranVershina() {
  const p = put(), m = {...S.k.meditaciya, url: safeUrl(S.k.meditaciya.url)};
  APP().classList.add('dark');
  APP().innerHTML = `<div class="body summit">
    <div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div></div><div></div></div>
    <div class="lab">День 3 · Ресурс · Я наполняюсь</div>
    <div class="sun" id="sun"><div class="ring"></div><div class="ring r2"></div><button class="core" id="mplay" ${m.url ? '' : 'disabled'} aria-label="Слушать медитацию">▶</button></div>
    <h2>${esc(m.nazvanie)}</h2><p>${esc(m.opisanie)}</p>
    <div class="timeline"><input type="range" id="mpos" min="0" max="100" value="0" step="0.1" ${m.url ? '' : 'disabled'} aria-label="Перемотка"><div class="tt"><span id="mcur">0:00</span><span id="mdur">—</span></div></div>
    <div class="themes">${(m.temy || []).map(t => `<span>${esc(t)}</span>`).join('')}</div>
    ${m.url ? '<button class="link2" id="mrew">↺ Слушать сначала</button>' : '<p class="note">Аудио медитации скоро появится</p>'}
    <div class="prose dark sm" style="margin-top:12px"><h3>${esc(T('den3_zagolovok'))}</h3>${P(T('den3_vvod'))}</div>
    ${m.primechanie ? `<p class="note">${esc(m.primechanie)}</p>` : ''}
    <button class="btn gold mt16" id="fin">${p.den3 ? 'К итогу программы' : esc(T('den3_knopka'))}</button>
    <p class="note">Надень наушники и найди 15–40 минут тишины. Медитацию можно остановить в любой момент</p></div>`;
  if (m.url) pleer({url: m.url, klyuch: 'meditaciya', play: $('#mplay'), pos: $('#mpos'), cur: $('#mcur'), dur: $('#mdur'), rew: $('#mrew'), sun: $('#sun')});
  $('#nazad').onclick = () => go(p.den3 ? 'itog' : 'karta');
  $('#fin').onclick = async e => {
    if (put().den3) return go('itog');
    e.target.disabled = true;
    try { stopZvuk(); S.st = await api('/api/zavershit', {}); toast('Путешествие завершено'); go('itog'); }
    catch (er) { toast(er.message); e.target.disabled = false; }
  };
}

// ---------- итог ----------
function ekranItog() {
  const fp = T('final_podpis') || [];
  APP().innerHTML = `<div class="body">
    <div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div class="step">Итог путешествия</div><div></div></div>
    <h2 class="t" style="margin-top:0">${esc(T('final_zagolovok'))}</h2>
    <div class="prose">${P(T('final_tekst'))}</div>
    <div class="signf"><img src="img/gulnara.jpg" alt=""><div><i>${esc(fp[0] || '')}</i><b>${esc(fp[1] || '')}</b></div></div>
    <div class="minihead">Твои результаты</div>
    <div class="lnk" data-h="karta-schastya"><i>🗺</i><span>Моя карта счастья<small>Круговая диаграмма с точками А и Б</small></span><em>→</em></div>
    <div class="lnk" data-h="plan"><i>🌱</i><span>Мой план действий<small>Привычки и личные обязательства</small></span><em>→</em></div>
    <div class="lnk" data-h="vebinar"><i>🎥</i><span>Авторский вебинар<small>Можно пересматривать</small></span><em>→</em></div>
    <div class="lnk" data-h="vershina"><i>🌅</i><span>Моя медитация<small>Повторное прослушивание</small></span><em>→</em></div>
    <button class="btn gold mt16" id="bis">${esc(T('final_knopka'))}</button>
  </div>`;
  $('#nazad').onclick = () => go('karta');
  APP().querySelectorAll('.lnk').forEach(b => b.onclick = () => go(b.dataset.h));
  $('#bis').onclick = () => go('bis');
}

// ---------- кабинет ----------
function ekranKabinet() {
  const p = put(), demo = p.demo;
  const rows = [
    ['karta-schastya', '🗺', 'Моя карта счастья', 'Круговая диаграмма с точками А и Б', true],
    ['vebinar', '🎥', 'Авторский вебинар', 'Возможность повторного просмотра', true],
    ['plan', '🌱', 'Мой план действий', 'Выбранные привычки и личные обязательства', !!(p.den2 || demo)],
    ['vershina', '🌅', 'Моя медитация', 'Повторное прослушивание авторской медитации', !!(p.den3_otkryt || demo)],
    ['bis', '✨', T('final_knopka') ? 'Богатые и счастливые' : 'Богатые и счастливые', 'Описание программы и возможность покупки', !!(p.bis_otkryt || demo)],
  ];
  APP().innerHTML = `<div class="body">
    <h2 class="t" style="margin-top:0">Мои результаты</h2>
    <p class="sub mb12">Всё, что ты прошла и создала, — в одном месте</p>
    ${rows.map(([hh, ic, t, s, ok]) => `<div class="lnk ${ok ? '' : 'lock'}" data-h="${ok ? hh : ''}"><i>${ic}</i><span>${esc(t)}<small>${esc(s)}${ok ? '' : ' · откроется позже'}</small></span><em>${ok ? '→' : '🔒'}</em></div>`).join('')}
    <div class="minihead">Мои девять рычагов</div>
    ${S.k.rychagi.map((l, i) => { const s = lstate(l.id); return `<div class="lnk" data-h="stoyanka/${l.id}"><i>${esc(l.ikonka || '•')}</i><span>${i + 1}. ${esc(l.nazvanie)}<small>${SF[l.sfera].n} · авторское аудио и ответы · ${s.gotovo}/${s.vsego}</small></span><em>→</em></div>`; }).join('')}
  </div>`;
  APP().querySelectorAll('.lnk').forEach(b => b.onclick = () => { if (b.dataset.h) go(b.dataset.h); else toast('Откроется позже'); });
}

// ---------- предложение «Богатые и счастливые» ----------
function ekranBis() {
  const b = S.k.bis, p = put(), url = safeUrl(b.ssylka_oplaty), kont = safeUrl(T('kontakt_ssylka'));
  if (!p.bis_prosmotr) api('/api/bis', {sobytie: 'prosmotr'}).then(s => { S.st = s; }).catch(() => {});
  const dni = (b.dni || []).map(d => `<details class="den7"><summary><span class="dn">День ${d.n}</span><b>${esc(d.nazvanie)}</b><small>${esc(d.podzagolovok)}</small></summary>
      ${d.boli && d.boli.length ? `<div class="bol">${d.boli.map(x => `<i>${esc(x)}</i>`).join('')}</div>` : ''}
      ${d.zapros ? `<p class="txt">${esc(d.zapros)}</p>` : ''}
      <div class="minihead">Содержание</div><ul class="ul">${d.soderzhanie.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <div class="minihead">Ожидаемый результат</div><p class="txt">${esc(d.rezultat)}</p>${d.otzyv ? `<p class="otz">${esc(d.otzyv)}</p>` : ''}</details>`).join('');
  APP().innerHTML = `<div class="body bisb">
    <div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div class="step">Я могу больше</div><div></div></div>
    <div class="biscover"><small>Авторская программа Гульнары Хакимовой</small><h2>${esc(b.nazvanie)}</h2><span>Тело · Ум · Душа</span></div>
    <h2 class="t">${esc(b.zagolovok_perehoda)}</h2>
    <div class="prose">${P(b.perehod)}</div>
    <h2 class="t" style="margin-top:22px">${esc(b.oyfer_zagolovok)}</h2>
    <p class="lead">${esc(b.oyfer_podzagolovok)}</p>
    <p class="txt">${esc(b.oyfer_dlya)}</p>
    <div class="prose sm">${P(b.oyfer_osnovy)}</div>
    <div class="minihead">Что тебя ждёт</div><ul class="ul">${(b.chto_zhdet || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <p class="txt"><b>${esc(b.oyfer_final)}</b></p>
    <div class="minihead">Программа по дням</div>${dni}
    <div class="vnedr">${P(b.vnedrenie)}</div>
    <div class="minihead">Как рычаги связаны с программой</div>
    <div class="ptab">${(b.svyaz || []).map(([id, t]) => `<div><span>${esc((L(id) || {}).nazvanie || id)}</span><b>${esc(t)}</b></div>`).join('')}</div>
    <div class="minihead">Кейсы и отзывы</div>
    ${(b.kejsy || []).map(c => `<div class="kejs"><h4>${esc(c.nazvanie)}</h4>
      <div><span class="ta_">Точка А</span> ${esc(c.a)}</div>${c.sdelano ? `<div><span class="tm_">Что было сделано</span> ${esc(c.sdelano)}</div>` : ''}
      ${c.b ? `<div><span class="tb_">Точка Б</span> ${esc(c.b)}</div>` : ''}${c.citata ? `<p class="otz">${esc(c.citata)}</p>` : ''}</div>`).join('')}
    <p class="sub">${esc(b.kejsy_primechanie)}</p>
    <div class="buy"><small>Авторская программа Гульнары Хакимовой</small><h3>${esc(b.nazvanie)}</h3><span>Тело · Ум · Душа</span>
      <div class="cif">${(b.cifry || []).map(([n, t]) => `<div><b>${esc(n)}</b><small>${esc(t)}</small></div>`).join('')}</div>
      <p>Поддержка в чате и обратная связь</p>
      <div class="price"><small>Стоимость участия</small><b>${esc(b.stoimost)} ${esc(b.valyuta || '₽')}</b></div>
      <p class="pri">${esc(b.pripiska)}</p>
      ${url || kont ? `<a class="btn gold" id="kupit" href="${esc(url || kont)}" target="_blank" rel="noopener">${esc(url ? b.knopka_kupit : b.knopka_bez_ssylki)}</a>` : `<button class="btn gold" id="kupit" disabled>${esc(b.knopka_kupit)}</button>`}
      <button class="btn ghost light mt8" id="nazad2">${esc(b.knopka_nazad)}</button></div>
    <p class="note2">Покупка не обязательна: все результаты программы «Рычаги счастья» остаются у тебя</p>
  </div>`;
  $('#nazad').onclick = () => go('itog');
  $('#nazad2').onclick = () => go('karta-schastya');
  const k = $('#kupit');
  if (k && !k.disabled) k.onclick = () => { api('/api/bis', {sobytie: 'klik'}).then(s => { S.st = s; }).catch(() => {}); };
}

// ---------- сегодня ----------
function ekranSegodnya() {
  const st = S.st, priv = st.privychki, start = priv.filter(x => x.startovaya), ost = priv.filter(x => !x.startovaya);
  const seg = st.segodnya, sdel = st.segodnya_priv, chas = new Date().getHours();
  const privet = chas < 12 ? 'Доброе утро' : chas < 18 ? 'Добрый день' : 'Добрый вечер';
  let dni = '';
  for (let i = 6; i >= 0; i--) {
    const d = new Date(seg + 'T12:00:00'); d.setDate(d.getDate() - i);
    const iso = d.toISOString().slice(0, 10), on = st.otmetki.includes(iso);
    dni += `<div><div class="fl ${on ? 'on' : i === 0 ? 'now' : ''}"></div>${DN[d.getDay()]}</div>`;
  }
  const ps = st.put.povtor_s, pd = ps ? new Date(ps + 'T12:00:00') : null;
  const tile = x => { const l = L(x.rychag), ok = sdel.includes(x.hid); return `<button class="htile ${ok ? 'ok' : ''}" data-hid="${x.hid}" aria-pressed="${ok}"><span class="ck">${ok ? '✓' : ''}</span><span class="tx"><b>${esc(x.nazvanie)}</b><small>${esc(l.nazvanie)} · ${esc(CHASTOTY[x.param.chastota])} · ${esc(VREMYA[x.param.vremya])}</small></span></button>`; };
  APP().innerHTML = `<div class="body">
    <div class="navbar"><div class="step">${privet}, ${esc(imya())}</div><div class="fire">🔥 ${st.serija} ${st.serija === 1 ? 'день' : st.serija >= 2 && st.serija <= 4 ? 'дня' : 'дней'} подряд</div></div>
    <div class="today"><small>Мои стартовые привычки</small><b>${sdel.length ? `Сегодня сделано: ${sdel.length}` : 'Что сделаешь сегодня?'}</b>
      ${start.length ? start.map(tile).join('') : '<p style="opacity:.9">Стартовые привычки не выбраны. Выбери их в плане</p>'}</div>
    <div class="streak">${dni}</div>
    ${ost.length ? `<details class="all"><summary>Остальные привычки маршрута (${ost.length})</summary>${ost.map(tile).join('')}</details>` : ''}
    ${st.put.povtor_otkryt ? `<button class="again" data-h="povtor"><div class="cal">✓<small>открыт</small></div><div><b>Повторный замер карты</b><span>Сравни «до и после» — только точка А</span></div></button>` :
      `<div class="again"><div class="cal">${pd ? pd.getDate() : ''}<small>${pd ? MES[pd.getMonth()] : ''}</small></div><div><b>Повторный замер карты</b><span>Сравним «до и после» через ${S.k.nastroyki.povtor_dney || 30} дней</span></div></div>`}
    <div class="duo"><button class="btn ghost" data-h="plan">Мой план</button><button class="btn ghost" data-h="karta-schastya">Моя карта</button></div>
    ${st.put.bis_otkryt ? `<div class="course mt12"><small>Я могу больше</small><b>${esc(S.k.bis.nazvanie)}</b><p>28 дней на пути к жизни, которой ты действительно хочешь жить</p><button class="btn gold" data-h="bis">Узнать о программе</button></div>` : ''}
  </div>`;
  APP().querySelectorAll('[data-h]').forEach(b => b.onclick = () => go(b.dataset.h));
  APP().querySelectorAll('.htile').forEach(b => b.onclick = async () => {
    const ok = b.classList.contains('ok');
    b.disabled = true;
    try { S.st = await api('/api/otmetka', {hid: b.dataset.hid, snyat: ok, deystvie: ok ? undefined : b.querySelector('b').textContent}); if (!ok) toast('Огонёк зажжён 🔥'); ekranSegodnya(); }
    catch (er) { toast(er.message); b.disabled = false; }
  });
}

// ---------- повторный замер ----------
function ekranPovtor() {
  const o2 = S.st.otvety['2'], n2 = S.k.voprosy.filter(v => o2[v.id]).length, vs = vsegoOtvetov(), pervyy = S.k.voprosy.find(v => !o2[v.id]) || S.k.voprosy[0];
  const k1 = ballyA('1'), k2 = S.st.karta['2'] ? ballyA('2') : null;
  APP().innerHTML = `<div class="body">
    <div class="navbar"><button class="back" id="nazad" aria-label="Назад">←</button><div class="step">Повторный замер</div><div class="fire">${n2}/${vs}</div></div>
    <h2 class="t" style="margin-top:0">Как изменилась карта?</h2>
    <p class="sub mb12">Ответь ещё раз только про своё состояние сейчас. Точка Б остаётся прежней — так ты увидишь «до и после»</p>
    ${k2 ? `<div class="wheelbox">${kartaSVG(k1, {vals2: k2})}</div><p class="sub" style="text-align:center">Серым — первый замер, цветом — повторный</p>
      <div class="cmp"><span class="h">Рычаг</span><span class="h">Было</span><span class="h">Стало</span>
      ${S.k.rychagi.map(l => { const a = k1[l.id], b = k2[l.id]; return `<span>${esc(l.nazvanie)}</span><em>${a != null ? fmt(a) : '—'}</em><em class="${b != null && a != null ? (b > a ? 'up' : b < a ? 'down' : '') : ''}">${b != null ? fmt(b) : '—'}${b != null && a != null ? (b > a ? ' ↑' : b < a ? ' ↓' : '') : ''}</em>`; }).join('')}</div>` : ''}
    <button class="btn tur mt12" id="nach">${n2 >= vs ? 'Пройти замер заново' : n2 ? 'Продолжить замер' : 'Начать повторный замер'}</button>
  </div>`;
  $('#nazad').onclick = () => go('segodnya');
  $('#nach').onclick = () => go('vopros/' + (n2 >= vs ? S.k.voprosy[0].id : pervyy.id) + '/2');
}

// ---------- профиль ----------
function ekranProfil() {
  const ya = S.st.ya, kont = safeUrl(T('kontakt_ssylka')), n = S.k.nastroyki;
  APP().innerHTML = `<div class="body">
    <h2 class="t" style="margin-top:0">Профиль</h2>
    <form id="fi" class="card"><label class="field"><span>Как к тебе обращаться</span><input name="imya" value="${esc(ya.imya)}" maxlength="60"></label>
      <button class="btn ghost">Сохранить имя</button></form>
    <div class="card"><h3>Вход</h3><p class="sub">${ya.email ? 'Почта: ' + esc(ya.email) : 'Через Telegram'}</p>
      <button class="btn ghost mt12" id="vyhod">Выйти</button></div>
    ${kont ? `<a class="btn ghost mb12" href="${esc(kont)}" target="_blank" rel="noopener">Написать Гульнаре</a>` : ''}
    <div class="card"><h3>Документы</h3><p class="sub"><a href="politika.html" target="_blank">Политика конфиденциальности</a><br><a href="soglasie.html" target="_blank">Согласие на обработку данных</a></p>
      <p class="sub mt8">Оператор данных: ${esc(n.operator || '')}</p></div>
    <div class="card"><h3>О программе</h3>${(T('predupr') || []).map(x => `<p class="sub" style="margin-bottom:6px">${esc(x)}</p>`).join('')}</div>
    <div class="card"><h3>Удалить мои данные</h3><p class="sub">Удалятся профиль, ответы, план и отметки. Вернуть их будет нельзя</p>
      <button class="btn danger mt12" id="udal">Удалить мои данные</button></div>
  </div>`;
  $('#fi').onsubmit = async e => { e.preventDefault(); try { S.st = await api('/api/imya', {imya: e.target.imya.value}); toast('Имя сохранено'); } catch (er) { toast(er.message); } };
  $('#vyhod').onclick = async () => { await api('/api/vyhod', {}).catch(() => {}); S.st = null; S.buf = {}; go(''); };
  let raz = 0;
  $('#udal').onclick = async e => {
    if (!raz++) { e.target.textContent = 'Точно удалить? Нажми ещё раз'; return; }
    try { await api('/api/udalit-sebya', {podtverzhdayu: true}); S.st = null; S.buf = {}; toast('Данные удалены'); go(''); } catch (er) { toast(er.message); }
  };
}

start();
