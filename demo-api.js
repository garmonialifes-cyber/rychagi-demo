'use strict';
// «Рычаги счастья» — демо без сервера. Перехватывает запросы /api/* и отвечает так же, как server.py,
// храня данные одного участника в localStorage этого браузера. Расчёты карты и рекомендаций — тот же алгоритм,
// что на сервере (сверено автоматическим сравнением, см. проверка_демо.mjs). Админки в демо нет.
(function () {
  const K = window.__KONTENT;                       // расшифрованный контент: рычаги, вопросы, привычки, тексты, вебинар, медитация, БИС
  const KEY = 'rg_demo_v2';
  const SOGLASIE_VER = '2026-12-03';
  const SA = ['ok', 'neznayu', 'neaktualno'];
  const SB = SA.concat(['ostavit']);
  const TZ = 'Europe/Moscow';
  const DNI_OBYAZ = [7, 21, 30];
  const VREMYA = ['posle_probuzhdeniya', 'utrom', 'dnem', 'vecher', 'pered_snom', 'udobnoe'];
  const CHASTOTY_TIP = {standart: ['den', 'n5', 'n3', 'n1'], neskolko_v_den: ['d3', 'd2', 'd5', 'den'], nedelya: ['n1'], mesyac: ['m1']};
  const BEZ_SOGLASIYA = ['/api/soglasie', '/api/udalit-sebya'];

  // ---------- аудио: файлы лежат на сайте зашифрованными, в браузере расшифровываются тем же кодом доступа ----------
  const b64b = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  let _akey = null;
  const audioKlyuch = () => _akey || (_akey = (async () => {
    const kod = localStorage.getItem('rg_kod');
    if (!kod) throw new Error('нет кода');
    const m = await (await fetch('audio/meta.json', {cache: 'no-cache'})).json();
    const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(kod), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({name: 'PBKDF2', salt: b64b(m.s), iterations: m.n, hash: 'SHA-256'}, km, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  })());
  const _audioUrl = {};
  const audioBlob = name => _audioUrl[name] || (_audioUrl[name] = (async () => {
    const [key, buf] = await Promise.all([audioKlyuch(), fetch('audio/' + name + '.enc').then(r => { if (!r.ok) throw new Error('нет файла'); return r.arrayBuffer(); })]);
    const iv = new Uint8Array(buf, 0, 12);
    const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv}, key, new Uint8Array(buf, 12));
    return URL.createObjectURL(new Blob([pt], {type: 'audio/mp4'}));
  })());
  // видео вебинара: файл большой, поэтому качаем с показом процентов, расшифровываем и отдаём плееру как blob
  const _videoUrl = {};
  const videoBlob = (name, pokaz) => _videoUrl[name] || (_videoUrl[name] = (async () => {
    const key = await audioKlyuch();
    const r = await fetch('audio/' + name + '.enc');
    if (!r.ok) throw new Error('нет файла');
    const vsego = +r.headers.get('content-length') || 0;
    let buf;
    if (r.body && vsego) {
      buf = new Uint8Array(vsego);
      const rd = r.body.getReader();
      let got = 0;
      for (;;) {
        const {done, value} = await rd.read();
        if (done) break;
        buf.set(value, got); got += value.length;
        pokaz(Math.min(99, Math.floor(got * 100 / vsego)));
      }
    } else buf = new Uint8Array(await r.arrayBuffer());
    pokaz(99);
    const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: buf.subarray(0, 12)}, key, buf.subarray(12));
    return URL.createObjectURL(new Blob([pt], {type: 'video/mp4'}));
  })());
  window.rgVideoSrc = function (vid, url) {
    const m = /^\/media\/([A-Za-z0-9._-]+)$/.exec(String(url));
    if (!m) { vid.src = url; return; }
    const st = document.createElement('p');
    st.className = 'sub';
    st.style.cssText = 'text-align:center;margin:8px 0';
    st.textContent = 'Загружаю видео… 0%';
    vid.insertAdjacentElement('afterend', st);
    vid.style.opacity = '.4';
    videoBlob(m[1], n => { st.textContent = 'Загружаю видео… ' + n + '%'; })
      .then(u => { vid.src = u; vid.style.opacity = ''; st.remove(); })
      .catch(() => { st.textContent = 'Видео не загрузилось. Обнови страницу и попробуй ещё раз'; });
  };
  window.rgNewAudio = function (url) {
    const a = new Audio();
    const m = /^\/media\/([A-Za-z0-9._-]+)$/.exec(String(url));
    if (!m) { a.src = url; return a; }
    const igrat = a.play.bind(a);
    const gotovo = audioBlob(m[1]).then(u => { a.src = u; });
    gotovo.catch(() => { if (a.onerror) a.onerror(); });
    a.play = () => gotovo.then(() => igrat());
    return a;
  };

  // ---------- хранилище ----------
  const pusto = () => ({u: null, vhod: false, otvety: {1: {}, 2: {}}, priv: [], pozicii: {}, otm: [], otmPriv: []});
  let DB;
  try { DB = JSON.parse(localStorage.getItem(KEY) || 'null') || pusto(); } catch (e) { DB = pusto(); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} };

  const now = () => new Date().toISOString();
  const denMsk = d => new Intl.DateTimeFormat('sv-SE', {timeZone: TZ}).format(d instanceof Date ? d : new Date(d));
  const segodnya = () => denMsk(new Date());
  const dobavitDni = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

  async function sha(s) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
  }

  // ---------- проверка ответа ----------
  // Округление как в Python: по точному значению числа, ровно пополам — к чётному (6,25 → 6,2)
function rnd(x, n) {
  const s = x.toFixed(60), i = s.indexOf('.'), rest = s.slice(i + 1 + n);
  if (!/^50*$/.test(rest)) return Number(x.toFixed(n));
  const base = Number(s.slice(0, i + 1 + n)), d = Number(s[i + n]);
  return d % 2 === 0 ? base : Number((base + Math.pow(10, -n)).toFixed(n));
}
function chislo(x) { const f = Number(x); return f === Math.trunc(f) ? Math.trunc(f) : rnd(f, 2); }
  const jeq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function znachenieP(p, v) {
    const t = p.tip;
    if (t === 'vremya') { if (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return v; }
    else if (t === 'chislo' || t === 'shkala') {
      if (typeof v === 'number' && isFinite(v) && Number(p.min) - 1e-9 <= v && v <= Number(p.max) + 1e-9) return chislo(v);
    } else if (t === 'odin' || t === 'chastota') {
      if (typeof v === 'string' && p.varianty.some(o => o.k === v)) return v;
    } else if (t === 'neskolko') {
      if (v && typeof v === 'object' && Array.isArray(v.k) && v.k.length) {
        const ks = p.varianty.map(o => o.k);
        if (v.k.every(x => typeof x === 'string' && ks.includes(x)) && new Set(v.k).size === v.k.length) {
          if (v.k.includes(p.isklyuch) && v.k.length > 1) throw new Error('bad');
          const res = {k: ks.filter(x => v.k.includes(x))};
          if (p.drugoe && res.k.includes('drugoe')) {
            const tx = String(v.drugoe || '').trim().slice(0, 200);
            if (tx) res.drugoe = tx;
          }
          return res;
        }
      }
    } else if (t === 'procent') {
      if (typeof v === 'number' && isFinite(v) && v >= 0 && v <= 100) { const r = Math.round(v); return (v % 1 === 0.5 && r % 2 !== 0) ? r - 1 : r; }
    }
    throw new Error('bad');
  }
  function proverOtvet(vopros, ab) {
    if (!ab || typeof ab !== 'object' || Array.isArray(ab)) throw new Error('bad');
    const out = {};
    for (const p of vopros.polya) {
      if (!(p.id in ab)) throw new Error('bad');
      out[p.id] = znachenieP(p, ab[p.id]);
    }
    return out;
  }

  // ---------- расчёты (порт server.py) ----------
  const minuty = s => parseInt(s.slice(0, 2), 10) * 60 + parseInt(s.slice(3), 10);
  function ballChislo(a, b, napr, p) {
    a = Number(a); b = Number(b);
    if (napr === 'up') return a >= b ? 10 : 10 * a / b;
    if (napr === 'down') {
      if (a <= b) return 10;
      const rng = (p.tip === 'chislo' || p.tip === 'shkala') ? Number(p.max || 0) - Number(p.min || 0) : 0;
      return rng > 0 ? Math.max(0, 10 * (1 - (a - b) / rng)) : (a > 0 ? 10 * b / a : 10);
    }
    if (a === b) return 10;
    return 10 * Math.min(a, b) / Math.max(a, b);
  }
  const poryadkovyy = p => p.tip === 'chastota' || !!p.uporyadochen;
  function ballPolya(p, a, b) {
    if (a == null || b == null) return null;
    const t = p.tip, napr = p.napr;
    if (t === 'vremya') {
      let d = Math.abs(minuty(a) - minuty(b)); d = Math.min(d, 1440 - d);
      return Math.max(0, 10 * (1 - d / 240));
    }
    if (t === 'chislo' || t === 'shkala') return Math.min(10, Math.max(0, ballChislo(a, b, napr, p)));
    if (t === 'odin' || t === 'chastota') {
      if (poryadkovyy(p)) {
        const ks = p.varianty.map(o => o.k), ia = ks.indexOf(a), ib = ks.indexOf(b), span = Math.max(1, ks.length - 1);
        if (napr === 'up') return ia >= ib ? 10 : 10 * (1 - (ib - ia) / span);
        if (napr === 'down') return ia <= ib ? 10 : 10 * (1 - (ia - ib) / span);
        return 10 * (1 - Math.abs(ia - ib) / span);
      }
      return a === b ? 10 : 0;
    }
    if (t === 'neskolko') {
      const sa = new Set(a.k), sb = new Set(b.k), pere = [...sa].filter(x => sb.has(x)).length;
      if (napr === 'jaccard') { const u = new Set([...sa, ...sb]).size; return u ? 10 * pere / u : null; }
      return sb.size ? 10 * pere / sb.size : null;
    }
    if (t === 'procent') return 10 * (1 - Math.abs(a - b) / 100);
    return null;
  }
  function smenaPolya(p, a, b) {
    if (a == null || b == null || jeq(a, b)) return null;
    const t = p.tip;
    if (t === 'chislo' || t === 'shkala' || t === 'procent') return b > a ? 'up' : 'down';
    if (t === 'odin' || t === 'chastota') {
      if (poryadkovyy(p)) { const ks = p.varianty.map(o => o.k); return ks.indexOf(b) > ks.indexOf(a) ? 'up' : 'down'; }
      return 'any';
    }
    if (t === 'neskolko') {
      const sa = new Set(a.k), sb = new Set(b.k);
      const dob = [...sb].filter(x => !sa.has(x)).length, ub = [...sa].filter(x => !sb.has(x)).length;
      return !dob && !ub ? null : (dob && ub) ? 'mixed' : dob ? 'up' : 'down';
    }
    return 'any';
  }
  const zapolnen = o => !!o && o.sa === 'ok' && (o.sb === 'ok' || o.sb === 'ostavit');
  const otvechen = o => !!o && SA.includes(o.sa) && SB.includes(o.sb);
  const round1 = x => rnd(x, 1);

  function vychislitKartu(otv) {
    const res = {};
    for (const lev of K.rychagi) {
      const sc = []; let vsego = 0;
      for (const v of K.voprosy) {
        if (v.rychag !== lev.id) continue;
        vsego += v.polya.length;
        const o = otv[v.id];
        if (!zapolnen(o)) continue;
        for (const p of v.polya) {
          if (o.sb === 'ostavit') { sc.push(10); continue; }
          const s = ballPolya(p, o.a[p.id], o.b[p.id]);
          if (s !== null) sc.push(s);
        }
      }
      res[lev.id] = {a: sc.length ? round1(sc.reduce((x, y) => x + y, 0) / sc.length) : null, n: sc.length, vsego};
    }
    return res;
  }
  function rekomenduet(v, o) {
    if (!zapolnen(o) || o.sb === 'ostavit') return false;
    const napr = v.polya.map(p => smenaPolya(p, o.a[p.id], o.b[p.id])).filter(x => x);
    if (!napr.length) return false;
    const rek = v.rek || 'any';
    return rek === 'any' || napr.some(x => x === rek || x === 'mixed' || x === 'any');
  }
  function rekomendacii(otv) {
    const banka = new Set(K.privychki.filter(h => !h.skryta).map(h => h.id));
    const res = {};
    K.rychagi.forEach(l => { res[l.id] = {h: [], q: {}, sovpadenie: false, netdannyh: true, neznayu: false}; });
    const prim = {}, izm = {};
    for (const v of K.voprosy) {
      const o = otv[v.id], r = res[v.rychag];
      if (!o) continue;
      if (o.sa === 'neznayu' || o.sb === 'neznayu') r.neznayu = true;
      if (!zapolnen(o)) continue;
      r.netdannyh = false;
      prim[v.rychag] = (prim[v.rychag] || 0) + 1;
      if (rekomenduet(v, o)) {
        izm[v.rychag] = (izm[v.rychag] || 0) + 1;
        for (const hid of v.privychki) {
          if (banka.has(hid)) {
            if (!r.h.includes(hid)) r.h.push(hid);
            (r.q[hid] = r.q[hid] || []).push(v.id);
          }
        }
      }
    }
    for (const lid in res) res[lid].sovpadenie = (prim[lid] || 0) > 0 && !(izm[lid] || 0);
    return res;
  }
  function otvetyPovtora(o1, o2) {
    const out = {};
    for (const qid in o2) {
      const r1 = o1[qid], r2 = o2[qid];
      if (r1) out[qid] = {a: r2.a, b: r1.b, sa: r2.sa, sb: r1.sb === 'ostavit' ? 'ok' : r1.sb};
    }
    return out;
  }

  // ---------- состояние участника ----------
  function sostoyanie() {
    const u = DB.u;
    const o1 = DB.otvety[1], o2 = DB.otvety[2];
    const karta = {'1': vychislitKartu(o1)};
    const povtorO = otvetyPovtora(o1, o2);
    const hasPovtor = Object.keys(povtorO).length > 0;
    if (hasPovtor) karta['2'] = vychislitKartu(povtorO);
    const stoyanki = {};
    for (const lev of K.rychagi) {
      const qs = K.voprosy.filter(v => v.rychag === lev.id).map(v => v.id);
      stoyanki[lev.id] = {gotovo: qs.filter(x => otvechen(o1[x])).length, vsego: qs.length};
    }
    const sled = (K.voprosy.find(v => !otvechen(o1[v.id])) || {}).id || null;
    const den = segodnya();
    const dniOtm = [...new Set(DB.otm.map(x => x.den))].filter(d => d > dobavitDni(den, -60)).sort();
    const segPriv = DB.otmPriv.filter(x => x.den === den).map(x => x.hid);
    const nast = K.nastroyki || {};
    const demo = nast.demo === true;
    const srazu = nast.dni_srazu === undefined ? true : !!nast.dni_srazu;
    const otkryt = konec => !konec ? false : (srazu || denMsk(konec) < den);
    const povtorDney = parseInt(nast.povtor_dney || 30, 10) || 30;
    const povtorS = u.den3_konec ? dobavitDni(denMsk(u.den3_konec), povtorDney) : null;
    let serija = 0, d = den;
    const s = new Set(dniOtm);
    if (!s.has(den)) d = dobavitDni(den, -1);
    while (s.has(d)) { serija++; d = dobavitDni(d, -1); }
    const iso = x => x || null;
    return {
      ya: {id: u.id, imya: u.imya, email: u.email, telegram: false, soglasie: u.soglasie_ver === SOGLASIE_VER},
      otvety: {'1': o1, '2': hasPovtor ? Object.fromEntries(Object.entries(o2).map(([x, r]) => [x, {a: r.a}])) : {}},
      karta, stoyanki,
      rek: rekomendacii(o1),
      privychki: DB.priv.map(p => ({hid: p.hid, nazvanie: p.nazvanie, rychag: p.rychag, svoya: p.svoya, param: p.param, startovaya: p.startovaya})),
      pozicii: DB.pozicii,
      put: {
        den1: iso(u.den1_konec), vebinar_konec: iso(u.vebinar_konec), den2: iso(u.den2_konec), den3: iso(u.den3_konec),
        demo, sled_vopros: sled,
        den2_otkryt: demo || otkryt(u.den1_konec),
        den3_otkryt: demo || otkryt(u.den2_konec),
        bis_otkryt: demo || !!u.den3_konec,
        meditaciya_sek: u.meditaciya_sek || 0,
        pasport_otpravlen: iso(u.pasport_otpravlen),
        bis_prosmotr: iso(u.bis_prosmotr), bis_klik: iso(u.bis_klik), bis_kuplen: iso(u.bis_kuplen),
        povtor_s: povtorS,
        povtor_otkryt: demo || (!!povtorS && (!!nast.povtor_srazu || povtorS <= den)),
      },
      otmetki: dniOtm,
      segodnya_priv: segPriv,
      segodnya: den,
      serija,
    };
  }

  // ---------- обработчики ----------
  const normEmail = e => { e = String(e || '').trim().toLowerCase(); return /^[^@\s]{1,64}@[^@\s]{1,190}\.[a-zа-я0-9-]{2,24}$/.test(e) ? e : ''; };
  const ok = x => [200, x];
  const err = (c, t) => [c, {oshibka: t}];

  async function registraciya(d) {
    const imya = String(d.imya || '').trim().slice(0, 60), email = normEmail(d.email), parol = String(d.parol || '');
    if (!imya) return err(400, 'Напиши, как к тебе обращаться');
    if (!email) return err(400, 'Проверь адрес почты');
    if (parol.length < 8) return err(400, 'Пароль — не короче 8 символов');
    if (d.soglasie !== true) return err(400, 'Нужно согласие на обработку персональных данных');
    if (DB.u && DB.u.email === email) return err(409, 'Эта почта уже зарегистрирована. Войди с паролем');
    if (DB.u) return err(409, 'В этом демо уже есть участница. Войди или удали данные в профиле');
    DB = pusto();
    DB.u = {id: 1, imya, email, parol: await sha(parol), soglasie_ver: SOGLASIE_VER, den1_konec: null, vebinar_konec: null,
            den2_konec: null, den3_konec: null, meditaciya_sek: 0, pasport_otpravlen: null, pasport_slovo: null,
            bis_prosmotr: null, bis_klik: null, bis_kuplen: null};
    DB.vhod = true; save();
    return ok(sostoyanie());
  }
  async function vhod(d) {
    const email = normEmail(d.email), parol = String(d.parol || '');
    if (!DB.u || DB.u.email !== email || DB.u.parol !== await sha(parol)) return err(401, 'Неверная почта или пароль');
    DB.vhod = true; save();
    return ok(sostoyanie());
  }
  function soglasie(d) {
    if (d.soglasie !== true) return err(400, 'Нужно согласие');
    DB.u.soglasie_ver = SOGLASIE_VER; save();
    return ok(sostoyanie());
  }
  function imya(d) {
    const v = String(d.imya || '').trim().slice(0, 60);
    if (!v) return err(400, 'Имя не может быть пустым');
    DB.u.imya = v; save();
    return ok(sostoyanie());
  }
  function otvet(d) {
    const v = K.voprosy.find(x => x.id === String(d.vopros || ''));
    if (!v) return err(400, 'Такого вопроса нет');
    const raund = d.raund === 2 ? 2 : 1;
    const sa = d.sa;
    if (!SA.includes(sa)) return err(400, 'Выбери ответ или отметь «не знаю» либо «не актуально»');
    let a;
    try { a = sa === 'ok' ? proverOtvet(v, d.a) : {}; } catch (e) { return err(400, 'Проверь ответ в точке А'); }
    let b, sb;
    if (raund === 2) {
      if (!sostoyanie().put.povtor_otkryt) return err(403, 'Повторный замер ещё не открыт');
      const r1 = DB.otvety[1][v.id];
      if (!r1) return err(400, 'Сначала нужен первый замер');
      b = r1.b; sb = r1.sb === 'ostavit' ? 'ok' : r1.sb;
    } else {
      sb = d.sb;
      if (sa === 'neaktualno') sb = 'neaktualno';
      if (!SB.includes(sb)) return err(400, 'Выбери ответ в точке Б или отметь «не знаю» либо «не актуально»');
      if (sb === 'ostavit' && sa !== 'ok') return err(400, '«Оставить как сейчас» доступно, когда есть ответ в точке А');
      try { b = sb === 'ostavit' ? a : (sb === 'ok' ? proverOtvet(v, d.b) : {}); } catch (e) { return err(400, 'Проверь ответ в точке Б'); }
    }
    DB.otvety[raund][v.id] = {a, b, sa, sb};
    if (raund === 1) {
      const o1 = DB.otvety[1];
      if (K.voprosy.every(x => otvechen(o1[x.id])) && !DB.u.den1_konec) DB.u.den1_konec = now();
    }
    save();
    return ok(sostoyanie());
  }
  function pozitsiya(d) {
    const klyuch = String(d.klyuch || '');
    if (!(klyuch === 'vebinar' || klyuch === 'meditaciya' || klyuch === 'privet' || (klyuch.startsWith('audio:') && K.rychagi.some(r => r.id === klyuch.slice(6))) || (klyuch.startsWith('praktika:') && K.rychagi.some(r => r.id === klyuch.slice(9))))) return err(400, 'Неизвестное аудио');
    let sek = parseInt(d.sek, 10); if (!isFinite(sek)) sek = 0;
    sek = Math.max(0, Math.min(sek, 6 * 3600));
    DB.pozicii[klyuch] = sek;
    if (klyuch === 'meditaciya') DB.u.meditaciya_sek = Math.max(DB.u.meditaciya_sek || 0, sek);
    if (klyuch === 'vebinar' && d.konec === true && !DB.u.vebinar_konec) DB.u.vebinar_konec = now();
    save();
    return ok({ok: true});
  }
  function paramPrivychki(banka, p, svoya) {
    if (!p || typeof p !== 'object') throw new Error('bad');
    let tip, minutyOk;
    if (svoya) { tip = 'standart'; minutyOk = true; } else { tip = banka.chastota_tip; minutyOk = banka.minuty != null; }
    let m = p.minuty;
    if (m !== undefined && m !== null) { if (!(Number.isInteger(m) && m >= 1 && m <= 600)) throw new Error('bad'); }
    else m = null;
    if (!minutyOk) m = null;
    if (!CHASTOTY_TIP[tip].includes(p.chastota) || !VREMYA.includes(p.vremya) || !DNI_OBYAZ.includes(p.dney)) throw new Error('bad');
    return {minuty: m, chastota: p.chastota, vremya: p.vremya, dney: p.dney};
  }
  function privychki(d) {
    const st = sostoyanie();
    if (!st.put.den2_otkryt) return err(403, 'День 2 откроется после диагностики');
    const banka = Object.fromEntries(K.privychki.filter(x => !x.skryta).map(x => [x.id, x]));
    const idsR = K.rychagi.map(r => r.id);
    const spisok = d.vybrannye;
    if (!Array.isArray(spisok) || spisok.length > 100) return err(400, 'Неверный список привычек');
    const out = [], seen = new Set();
    for (let i = 0; i < spisok.length; i++) {
      const it = spisok[i];
      if (!it || typeof it !== 'object') return err(400, 'Неверная привычка');
      const hid = String(it.hid || '');
      const svoya = /^C[0-9a-f]{6,12}$/.test(hid);
      if (seen.has(hid) || !(svoya || banka[hid])) return err(400, 'Привычка не найдена или повторяется');
      seen.add(hid);
      let nazv, ry;
      if (svoya) {
        nazv = String(it.nazvanie || '').trim().slice(0, 200); ry = it.rychag;
        if (!nazv || !idsR.includes(ry)) return err(400, 'У своей привычки нужны название и рычаг');
      } else { nazv = banka[hid].nazvanie; ry = banka[hid].rychag; }
      let pr;
      try { pr = paramPrivychki(svoya ? null : banka[hid], it.param, svoya); } catch (e) { return err(400, 'Проверь настройки привычки «' + nazv.slice(0, 40) + '»'); }
      out.push({hid, nazvanie: nazv, rychag: ry, svoya, param: pr, startovaya: !!it.startovaya});
    }
    if (out.filter(x => x.startovaya).length > 3) return err(400, 'Стартовых привычек — не больше трёх');
    DB.priv = out; save();
    return ok(sostoyanie());
  }
  function plan() {
    const st = sostoyanie();
    if (!st.put.den2_otkryt) return err(403, 'День 2 откроется после диагностики');
    if (!st.privychki.length) return err(400, 'Выбери хотя бы одну привычку');
    if (!st.privychki.some(x => x.startovaya)) return err(400, 'Отметь хотя бы одну стартовую привычку');
    if (!DB.u.den2_konec) DB.u.den2_konec = now();
    save(); return ok(sostoyanie());
  }
  function zavershit() {
    if (!sostoyanie().put.den3_otkryt) return err(403, 'Вершина откроется после плана');
    if (!DB.u.den3_konec) DB.u.den3_konec = now();
    save(); return ok(sostoyanie());
  }
  function bis(d) {
    if (!sostoyanie().put.bis_otkryt) return err(403, 'Предложение откроется после медитации');
    const kol = {prosmotr: 'bis_prosmotr', klik: 'bis_klik'}[d.sobytie];
    if (!kol) return err(400, 'Неизвестное событие');
    if (!DB.u[kol]) DB.u[kol] = now();
    save(); return ok(sostoyanie());
  }
  function pasport(d) {
    const st = sostoyanie();
    if (!(st.put.den1 || st.put.demo)) return err(403, 'Карта будет готова после диагностики');
    DB.u.pasport_otpravlen = now();
    DB.u.pasport_slovo = String(d.slovo || '').trim().slice(0, 1500) || null;
    save(); return ok(sostoyanie());
  }
  function otmetka(d) {
    const st = sostoyanie();
    if (!(st.put.den2 || st.put.demo)) return err(403, 'Отметки начнутся после плана действий');
    const hid = String(d.hid || ''), den = segodnya();
    if (hid) {
      if (!st.privychki.some(x => x.hid === hid)) return err(400, 'Такой привычки нет в плане');
      if (d.snyat === true) {
        DB.otmPriv = DB.otmPriv.filter(x => !(x.den === den && x.hid === hid));
        if (!DB.otmPriv.some(x => x.den === den)) DB.otm = DB.otm.filter(x => x.den !== den);
        save(); return ok(sostoyanie());
      }
      if (!DB.otmPriv.some(x => x.den === den && x.hid === hid)) DB.otmPriv.push({den, hid});
    }
    if (!DB.otm.some(x => x.den === den)) DB.otm.push({den, deystvie: String(d.deystvie || '').trim().slice(0, 200) || null});
    save(); return ok(sostoyanie());
  }
  function udalitSebya(d) {
    if (d.podtverzhdayu !== true) return err(400, 'Нужно подтверждение');
    DB = pusto(); save();
    return ok({udaleno: true});
  }

  const KONTENT_OTVET = () => {
    const o = {};
    ['rychagi', 'voprosy', 'privychki', 'teksty', 'vebinar', 'meditaciya', 'bis'].forEach(k => { o[k] = K[k]; });
    const n = K.nastroyki || {};
    o.nastroyki = {povtor_dney: n.povtor_dney, operator: n.operator, email_operatora: n.email_operatora};
    o.telegram = false;
    return o;
  };

  async function marshrut(metod, path, d) {
    if (metod === 'GET') {
      if (path === '/api/kontent') return ok(KONTENT_OTVET());
      if (path === '/api/ya') return (DB.u && DB.vhod) ? ok(sostoyanie()) : err(401, 'Нужен вход');
      return err(404, 'Не найдено');
    }
    if (path === '/api/registraciya') return registraciya(d);
    if (path === '/api/vhod') return vhod(d);
    if (path === '/api/tg') return err(404, 'Вход через Telegram ещё не подключён');
    if (path === '/api/novyy-parol') return err(400, 'Ссылка устарела. Попроси новую у Гульнары');
    if (path === '/api/vyhod') { DB.vhod = false; save(); return ok({ok: true}); }
    const tabl = {'/api/soglasie': soglasie, '/api/imya': imya, '/api/otvet': otvet, '/api/pozitsiya': pozitsiya,
                  '/api/privychki': privychki, '/api/plan': plan, '/api/zavershit': zavershit, '/api/bis': bis,
                  '/api/pasport': pasport, '/api/otmetka': otmetka, '/api/udalit-sebya': udalitSebya};
    if (tabl[path]) {
      if (!(DB.u && DB.vhod)) return err(401, 'Нужен вход');
      if (!BEZ_SOGLASIYA.includes(path) && DB.u.soglasie_ver !== SOGLASIE_VER) return err(403, 'nuzhno_soglasie');
      return tabl[path](d);
    }
    return err(404, 'Не найдено');
  }

  // ---------- перехват запросов ----------
  const orig = window.fetch.bind(window);
  window.fetch = async function (url, opts) {
    const path = String(url).split('?')[0];
    if (!path.startsWith('/api/')) return orig(url, opts);
    let d = {};
    try { d = opts && opts.body ? JSON.parse(opts.body) : {}; } catch (e) {}
    const metod = opts && opts.method ? String(opts.method).toUpperCase() : 'GET';
    let res;
    try { res = await marshrut(metod, path, d); } catch (e) { res = err(500, 'Что-то пошло не так. Попробуй ещё раз'); }
    return new Response(JSON.stringify(res[1]), {status: res[0], headers: {'Content-Type': 'application/json'}});
  };

  // для автоматической проверки расчётов (node)
  window.__demo = {vychislitKartu, rekomendacii, ballPolya, proverOtvet, sostoyanie, marshrut, reset: () => { DB = pusto(); save(); }};
})();
