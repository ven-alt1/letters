/* Letters for Zenter.
   Letters are encrypted in the browser with a 4-digit code (AES-GCM) and kept in the GitHub repo as unreadable boxes.
   Zenter's mailbox decrypts them on her device. */
(() => {
  'use strict';

  // ---------- options ----------
  const FONTS = {
    caveat:  { name: 'Caveat',         css: "'Caveat', cursive",          k: 1.05 },
    indie:   { name: 'Indie Flower',   css: "'Indie Flower', cursive",    k: .86 },
    patrick: { name: 'Patrick Hand',   css: "'Patrick Hand', cursive",    k: .88 },
    kalam:   { name: 'Kalam',          css: "'Kalam', cursive",           k: .78 },
    dancing: { name: 'Dancing Script', css: "'Dancing Script', cursive",  k: .95 },
    apple:   { name: 'Homemade Apple', css: "'Homemade Apple', cursive",  k: .66 },
  };
  const PAPERS = {
    ruled: { name: 'Ruled', bg: '#fffaf1' },
    plain: { name: 'Plain', bg: '#fffaf1' },
    grid:  { name: 'Grid',  bg: '#fbf8f1' },
    blush: { name: 'Blush', bg: '#f7e3e0' },
    kraft: { name: 'Kraft', bg: '#d8bf98' },
    night: { name: 'Night', bg: '#1f2740' },
  };
  // [ink on light paper, ink on night paper]
  const INKS = {
    navy:   ['#24355e', '#bccbf0'],
    black:  ['#1f1f24', '#f1ead8'],
    sepia:  ['#6b4423', '#e9c99f'],
    red:    ['#a3262a', '#f3aaa2'],
    green:  ['#2f5d50', '#acd6c0'],
    violet: ['#4b2f72', '#d2bdf2'],
  };
  const ENVS = { kraft: '#c9a57a', cream: '#efe4cf', blush: '#e6b3b0', sage: '#a7b99e', sky: '#a6c0d6', night: '#2d3753' };
  const SEALS = { red: '#a3262a', gold: '#b8892f', plum: '#6b2d5c', forest: '#2f5d46', navy: '#22325a', black: '#26262b' };
  const EMBLEMS = ['heart', 'star', 'flower', 'moon', 'leaf'];
  const TO = 'Zenter';
  const MAX_PHOTOS = 3, PHOTO_PX = 900;

  // ---------- state ----------
  const blank = () => ({ to: TO, from: '', body: '', font: 'caveat', paper: 'ruled', ink: 'navy', env: 'kraft', seal: 'red', emblem: 'heart', openAt: '', photos: [] });
  let S = blank();
  try { const d = JSON.parse(localStorage.getItem('zenter-draft') || 'null'); if (d && typeof d === 'object') S = { ...S, ...d, to: TO }; } catch (_) {}
  if (!EMBLEMS.includes(S.emblem)) S.emblem = 'heart';
  const save = () => { try { localStorage.setItem('zenter-draft', JSON.stringify(S)); } catch (_) { /* photos may exceed quota: keep text */ try { localStorage.setItem('zenter-draft', JSON.stringify({ ...S, photos: [] })); } catch (_) {} } };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v; else if (k === 'style') n.style.cssText = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
    }
    for (const c of kids) if (c != null) n.append(c.nodeType ? c : document.createTextNode(c));
    return n;
  };
  const svgUse = (id) => { const ns = 'http://www.w3.org/2000/svg'; const s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); const u = document.createElementNS(ns, 'use'); u.setAttribute('href', '#' + id); s.append(u); return s; };
  const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 2200); };

  // ---------- encoding helpers ----------
  const b64url = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64url = (str) => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  const deflate = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  const inflate = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  // old-style self-contained links (#/l/...) still open
  async function unpack(str) {
    const kind = str[0], bytes = unb64url(str.slice(1));
    const raw = kind === 'z' ? await inflate(bytes) : bytes;
    return JSON.parse(new TextDecoder().decode(raw));
  }

  // ---------- encryption (AES-GCM, key from the code via PBKDF2) ----------
  const ITER = 600000;
  async function deriveKey(secret, salt, iterations = ITER) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  }
  async function lock(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await deflate(new TextEncoder().encode(JSON.stringify(obj)));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
    return { iv: b64url(iv), ct: b64url(ct) };
  }
  async function unlock(key, box) {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64url(box.iv) }, key, unb64url(box.ct));
    return JSON.parse(new TextDecoder().decode(await inflate(new Uint8Array(pt))));
  }
  const KEY_STORE = 'zenter-key', SESSION_KEY = 'zenter-open', TOKEN_STORE = 'zenter-token', READ_STORE = 'zenter-read';
  async function storedKey(store = localStorage) {
    const raw = store.getItem(store === localStorage ? KEY_STORE : SESSION_KEY); if (!raw) return null;
    try { return await crypto.subtle.importKey('raw', unb64url(raw), 'AES-GCM', true, ['encrypt', 'decrypt']); } catch (_) { return null; }
  }
  async function keepKey(key, store = localStorage) { store.setItem(store === localStorage ? KEY_STORE : SESSION_KEY, b64url(new Uint8Array(await crypto.subtle.exportKey('raw', key)))); }
  async function keyFromSecret(secret, vault) {
    const key = await deriveKey(secret, unb64url(vault.salt), vault.it || 310000);
    try { if ((await unlock(key, vault.check)) !== 'zenter') throw 0; } catch (_) { return null; }
    return key;
  }

  // ---------- the mailbox lives in the GitHub repo (only encrypted boxes) ----------
  const REPO = { owner: 'ven-alt1', name: 'letters', branch: 'main' }, DIR = 'letters';
  const API = `https://api.github.com/repos/${REPO.owner}/${REPO.name}/contents/`;
  async function getJSON(path) {
    try {   // API is always fresh (Pages can lag a few minutes)
      const r = await fetch(`${API}${path}?ref=${REPO.branch}&t=${Date.now()}`, { headers: { Accept: 'application/vnd.github.raw+json' }, cache: 'no-store' });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
    } catch (_) {}
    const r = await fetch(`${path}?t=${Date.now()}`, { cache: 'no-store' });
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    throw new Error('mailbox unreachable');
  }
  async function ghPut(token, path, obj, message) {
    const h = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    let sha;
    const g = await fetch(`${API}${path}?ref=${REPO.branch}&t=${Date.now()}`, { headers: h, cache: 'no-store' });
    if (g.ok) sha = (await g.json()).sha; else if (g.status !== 404) throw new Error(`GitHub said ${g.status}`);
    const r = await fetch(API + path, { method: 'PUT', headers: h, body: JSON.stringify({ message, branch: REPO.branch, content: btoa(JSON.stringify(obj)), ...(sha ? { sha } : {}) }) });
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'The GitHub token was refused. Check it has Contents: Read and write on the letters repo.' : `GitHub said ${r.status}`);
  }

  // short keys keep stored letters small
  const toWire = (s) => ({ v: 1, t: s.to, b: s.body, fo: s.font, p: s.paper, i: s.ink, e: s.env, s: s.seal, m: s.emblem, o: s.openAt ? new Date(s.openAt).getTime() : 0, ph: s.photos });
  const fromWire = (w) => {
    const pick = (v, set, d) => (Object.prototype.hasOwnProperty.call(set, v) ? v : d);
    const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
    return {
      to: str(w.t, 60) || TO, body: str(w.b, 4000),
      font: pick(w.fo, FONTS, 'caveat'), paper: pick(w.p, PAPERS, 'ruled'), ink: pick(w.i, INKS, 'navy'),
      env: pick(w.e, ENVS, 'kraft'), seal: pick(w.s, SEALS, 'red'), emblem: EMBLEMS.includes(w.m) ? w.m : 'heart',
      openAt: Number.isFinite(w.o) ? w.o : 0,
      photos: Array.isArray(w.ph) ? w.ph.filter((p) => typeof p === 'string' && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(p)).slice(0, MAX_PHOTOS) : [],
    };
  };
  const baseUrl = () => location.href.split('#')[0];
  const fmtDate = (t) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
  const readSet = () => { try { return new Set(JSON.parse(localStorage.getItem(READ_STORE) || '[]')); } catch (_) { return new Set(); } };
  const markRead = (id) => { const s = readSet(); s.add(id); localStorage.setItem(READ_STORE, JSON.stringify([...s])); };

  // ---------- shared renderers ----------
  function styleSheetFor(s) {
    const f = FONTS[s.font], night = s.paper === 'night';
    return `--font:${f.css};--k:${f.k};--ink:${INKS[s.ink][night ? 1 : 0]};`;
  }
  function applyPaper(node, s) {
    node.dataset.paper = s.paper;
    node.style.cssText = styleSheetFor(s);
  }
  function envelope(s, { to = '', interactive = false } = {}) {
    const dark = s.env === 'night';
    const mark = el('span', { class: 'seal-mark' });
    if (s.emblem === 'initial') mark.textContent = (s.from || '✉').trim().charAt(0).toUpperCase() || '✉';
    else mark.append(svgUse('ico-' + s.emblem));
    const sealSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); sealSvg.setAttribute('viewBox', '0 0 100 100');
    const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#blob'); sealSvg.append(u);
    const env = el('div', { class: 'env' + (dark ? ' dark' : ''), style: `--env:${ENVS[s.env]};--seal:${SEALS[s.seal]}` },
      el('div', { class: 'env-back' }),
      el('div', { class: 'env-letter' }, el('span'), el('span'), el('span')),
      el('div', { class: 'env-front' }),
      to ? el('div', { class: 'env-to' }, to) : null,
      el('div', { class: 'env-flap' }),
      el('div', { class: 'seal' }, sealSvg, mark));
    if (interactive) { env.setAttribute('role', 'button'); env.setAttribute('tabindex', '0'); env.setAttribute('aria-label', 'Open the letter'); }
    return env;
  }
  function photosBlock(list) {
    const box = el('div', { class: 'pinned' });
    list.forEach((src) => box.append(el('figure', { class: 'polaroid', style: 'margin:0' }, el('img', { src, alt: '', loading: 'lazy' }))));
    return box;
  }
  function letterView(s) {
    const p = el('article', { class: 'paper letter-in' });
    applyPaper(p, s);
    p.append(el('p', { class: 'salut' }, s.to ? `Dear ${s.to},` : 'Hello,'));
    p.append(el('div', { class: 'body' }, s.body));
    if (s.photos.length) p.append(photosBlock(s.photos));
    return p;
  }

  // ---------- composer ----------
  let step = 1;
  const bodyEl = $('#body'), paperEl = $('#paper');

  function buildOptions() {
    const fonts = $('#fonts');
    Object.entries(FONTS).forEach(([id, f]) => fonts.append(el('button', { type: 'button', 'data-v': id, style: `font-family:${f.css};font-size:${1.35 * f.k}rem`, onclick: () => set('font', id) }, f.name)));
    const papers = $('#papers');
    Object.entries(PAPERS).forEach(([id, p]) => {
      const b = el('button', { type: 'button', 'data-v': id, 'aria-label': p.name, onclick: () => set('paper', id) }, el('span', {}, p.name));
      b.style.background = p.bg; if (id === 'ruled') b.style.backgroundImage = 'repeating-linear-gradient(transparent 0 9px, rgba(84,120,170,.3) 9px 10px)';
      papers.append(b);
    });
    const inks = $('#inks');
    Object.entries(INKS).forEach(([id, c]) => inks.append(el('button', { type: 'button', 'data-v': id, 'aria-label': id + ' ink', style: `background:${c[0]}`, onclick: () => set('ink', id) })));
    const envs = $('#envs');
    Object.entries(ENVS).forEach(([id, c]) => envs.append(el('button', { type: 'button', 'data-v': id, 'aria-label': id + ' envelope', style: `background:${c}`, onclick: () => set('env', id) })));
    const seals = $('#seals');
    Object.entries(SEALS).forEach(([id, c]) => seals.append(el('button', { type: 'button', 'data-v': id, 'aria-label': id + ' wax', style: `background:${c}`, onclick: () => set('seal', id) })));
    const em = $('#emblems');
    EMBLEMS.forEach((id) => {
      const b = el('button', { type: 'button', 'data-v': id, 'aria-label': id, onclick: () => set('emblem', id) });
      if (id === 'initial') b.textContent = 'A'; else b.append(svgUse('ico-' + id));
      em.append(b);
    });
  }
  function markOn() {
    [['#fonts', 'font'], ['#papers', 'paper'], ['#inks', 'ink'], ['#envs', 'env'], ['#seals', 'seal'], ['#emblems', 'emblem']]
      .forEach(([sel, key]) => $$(sel + ' button').forEach((b) => b.classList.toggle('on', b.dataset.v === S[key])));
  }
  function set(key, val) { S[key] = val; markOn(); syncPaper(); if (step === 3) showEnvelopeStage(); save(); }

  function autosize() { bodyEl.style.height = 'auto'; bodyEl.style.height = bodyEl.scrollHeight + 'px'; }
  function syncPaper() {
    applyPaper(paperEl, S);
    $('#count').textContent = S.body.length;
    const pin = $('#pinnedEdit'); pin.replaceChildren(...photosBlock(S.photos).children);
    renderThumbs();
    autosize();
  }
  function renderThumbs() {
    const t = $('#thumbs'); t.replaceChildren();
    S.photos.forEach((src, i) => t.append(el('div', { class: 'thumb' }, el('img', { src, alt: '' }),
      el('button', { type: 'button', 'aria-label': 'Remove photo', onclick: () => { S.photos.splice(i, 1); syncPaper(); save(); } }, '✕'))));
    $('#drop').style.display = S.photos.length >= MAX_PHOTOS ? 'none' : '';
  }
  async function shrink(file) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, PHOTO_PX / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    let url = c.toDataURL('image/webp', .72);
    if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/jpeg', .75);
    return url;
  }
  $('#photoInput').addEventListener('change', async (e) => {
    const files = [...e.target.files].filter((f) => f.type.startsWith('image/'));
    for (const f of files) {
      if (S.photos.length >= MAX_PHOTOS) { toast(`Up to ${MAX_PHOTOS} photos`); break; }
      try { S.photos.push(await shrink(f)); } catch (_) { toast("Couldn't read that image"); }
    }
    e.target.value = ''; syncPaper(); save();
  });

  bodyEl.addEventListener('input', () => { S.body = bodyEl.value; $('#count').textContent = S.body.length; autosize(); save(); });
  $('#openAt').addEventListener('change', (e) => { S.openAt = e.target.value; save(); });

  function showEnvelopeStage() {
    const st = $('#envStage'); st.replaceChildren(envelope(S, { to: S.to.trim() ? `for ${S.to.trim()}` : '' }));
  }
  async function goStep(n) {
    if (n > 1 && !S.body.trim()) { toast('Write something first ✍️'); bodyEl.focus(); n = 1; }
    step = n; $('.studio').dataset.step = n; $('.nav-btns').hidden = false;
    $$('.steps button').forEach((b) => { const k = +b.dataset.step; b.classList.toggle('on', k === n); b.classList.toggle('done', k < n); });
    $$('.panel').forEach((p) => (p.hidden = +p.dataset.panel !== n));
    const envMode = n >= 3;
    paperEl.hidden = envMode; $('#envStage').hidden = !envMode;
    bodyEl.readOnly = n !== 1;
    if (envMode) showEnvelopeStage();
    $('#backBtn').style.visibility = n === 1 ? 'hidden' : 'visible';
    $('#nextBtn').hidden = n === 4;
    $('#nextBtn').textContent = n === 3 ? 'Seal it' : 'Next';
    if (n === 4) await showSendPanel();
    if (n === 1) autosize();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $$('.steps button').forEach((b) => b.addEventListener('click', () => goStep(+b.dataset.step)));
  $('#nextBtn').addEventListener('click', () => goStep(Math.min(4, step + 1)));
  $('#backBtn').addEventListener('click', () => goStep(Math.max(1, step - 1)));

  // ---------- step 4: mailbox setup + posting ----------
  let lastLink = '';
  async function showSendPanel() {
    const ready = !!localStorage.getItem(TOKEN_STORE) && !!(await storedKey());
    $('#setupBox').hidden = ready; $('#sendBox').hidden = !ready; $('#sentBox').hidden = true;
    $('#postErr').hidden = true; $('#setupErr').hidden = true; $('#postBtn').disabled = false;
  }
  $('#connectBtn').addEventListener('click', async () => {
    const secret = $('#secretIn').value, token = $('#tokenIn').value.trim(), err = $('#setupErr'), btn = $('#connectBtn');
    err.hidden = true;
    if (!/^\d{4}$/.test(secret)) { err.hidden = false; err.textContent = 'The code needs to be exactly 4 digits.'; return; }
    if (!token) { err.hidden = false; err.textContent = 'Paste your GitHub token.'; return; }
    btn.disabled = true; btn.textContent = 'Connecting…';
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO.owner}/${REPO.name}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error('That token can’t see the letters repo. Make sure you picked the “letters” repository when creating it.');
      const vault = await getJSON(`${DIR}/vault.json`);
      let key;
      if (vault) {
        key = await keyFromSecret(secret, vault);
        if (!key) throw new Error('That’s not the code this mailbox was set up with.');
      } else {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        key = await deriveKey(secret, salt);
        await ghPut(token, `${DIR}/vault.json`, { v: 2, salt: b64url(salt), it: ITER, check: await lock(key, 'zenter') }, 'Set up the mailbox');
      }
      await keepKey(key); localStorage.setItem(TOKEN_STORE, token);
      $('#secretIn').value = ''; $('#tokenIn').value = '';
      toast('Mailbox connected'); await showSendPanel();
    } catch (e) { err.hidden = false; err.textContent = e.message || 'Something went wrong. Try again.'; }
    btn.disabled = false; btn.textContent = 'Connect';
  });
  $('#resetSetup').addEventListener('click', () => {
    if (!confirm('Disconnect this device from the mailbox? You can connect again with the same code and a token.')) return;
    localStorage.removeItem(TOKEN_STORE); localStorage.removeItem(KEY_STORE); showSendPanel();
  });
  $('#postBtn').addEventListener('click', async () => {
    const btn = $('#postBtn'), err = $('#postErr'); err.hidden = true;
    const key = await storedKey(), token = localStorage.getItem(TOKEN_STORE);
    if (!key || !token) return showSendPanel();
    btn.disabled = true; btn.textContent = 'Sealing…';
    try {
      const now = new Date(), pad = (n) => String(n).padStart(2, '0');
      const id = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}-${b64url(crypto.getRandomValues(new Uint8Array(3)))}`;
      const wire = toWire(S);
      await ghPut(token, `${DIR}/${id}.json`, await lock(key, wire), 'A new letter');
      btn.textContent = 'Putting it in her mailbox…';
      const index = (await getJSON(`${DIR}/index.json`)) || { v: 1, letters: [] };
      index.letters = (index.letters || []).filter((x) => x.id !== id);
      index.letters.push({ id, box: await lock(key, { date: now.getTime(), openAt: wire.o, env: wire.e, seal: wire.s, emblem: wire.m }) });
      await ghPut(token, `${DIR}/index.json`, index, 'Update the mailbox');
      lastLink = `${baseUrl()}#/m/${id}`;
      $('#linkOut').value = lastLink; $('#previewBtn').href = lastLink;
      $('#waBtn').href = 'https://wa.me/?text=' + encodeURIComponent(`Zenter, you've got a letter ✉️ ${lastLink}`);
      $('#shareBtn').hidden = !navigator.share;
      S = { ...blank(), font: S.font, paper: S.paper, ink: S.ink, env: S.env, seal: S.seal, emblem: S.emblem }; save();
      $('#sendBox').hidden = true; $('#sentBox').hidden = false;
      $('.nav-btns').hidden = true;
    } catch (e) { err.hidden = false; err.textContent = (e.message || 'Could not send.') + ' Your letter is still here, so you can try again.'; }
    btn.disabled = false; btn.textContent = 'Put it in her mailbox';
  });
  $('#copyBtn').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(lastLink); toast('Link copied'); }
    catch (_) { $('#linkOut').select(); document.execCommand('copy'); toast('Link copied'); }
  });
  $('#shareBtn').addEventListener('click', async () => {
    try { await navigator.share({ title: 'A letter for Zenter', text: `Zenter, you've got a letter ✉️`, url: lastLink }); } catch (_) {}
  });
  $('#newBtn').addEventListener('click', () => { loadIntoForm(); goStep(1); });

  function loadIntoForm() {
    bodyEl.value = S.body; $('#openAt').value = S.openAt || '';
    markOn(); syncPaper();
  }

  // ---------- reader ----------
  let timer = 0;
  const lostPost = (wrap, title, sub) => wrap.append(el('div', { class: 'err' }, el('h1', { class: 'read-title' }, title), el('p', { class: 'read-sub' }, sub),
    el('a', { class: 'btn btn-ghost', href: '#/' }, 'Back to the mailbox')));
  function showLetter(L, { id = '', back = false } = {}) {
    const wrap = $('#readWrap'); wrap.replaceChildren(); wrap.classList.remove('opening');
    document.title = 'A letter for Zenter';
    const title = el('h1', { class: 'read-title' }, `${L.to || TO}, you've got a letter`);
    const env = envelope(L, { to: `for ${L.to || TO}`, interactive: true });
    const note = el('p', { class: 'read-sub' }, 'Tap the seal to open');
    wrap.append(title, env, note);
    const backBtn = () => (back ? el('a', { class: 'btn btn-ghost', href: '#/' }, '← All letters') : null);

    if (L.openAt && L.openAt > Date.now()) {
      env.classList.add('locked'); env.removeAttribute('role'); env.removeAttribute('tabindex');
      const cd = el('p', { class: 'countdown' });
      note.textContent = 'Sealed until ' + new Date(L.openAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
      wrap.insertBefore(cd, note);
      if (back) wrap.append(el('div', { class: 'read-actions' }, backBtn()));
      const tick = () => {
        const ms = L.openAt - Date.now();
        if (ms <= 0) { clearInterval(timer); showLetter(L, { id, back }); return; }
        const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
        cd.textContent = `Opens in ${d ? d + 'd ' : ''}${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
      };
      tick(); clearInterval(timer); timer = setInterval(tick, 1000);
      return;
    }
    let opened = false;
    const open = () => {
      if (opened) return; opened = true;
      if (id) markRead(id);
      env.classList.add('open'); wrap.classList.add('opening'); note.textContent = '';
      setTimeout(() => {
        env.remove(); note.remove(); wrap.classList.remove('opening');
        wrap.append(letterView(L), el('div', { class: 'read-actions' }, backBtn(),
          el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => window.print() }, 'Print / save as PDF')));
      }, 1500);
    };
    env.addEventListener('click', open);
    env.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }
  async function showLinkLetter(data) {
    try { showLetter(fromWire(await unpack(data))); }
    catch (_) { const w = $('#readWrap'); w.replaceChildren(); lostPost(w, 'This letter got lost in the post', 'The link seems to be incomplete.'); }
  }
  async function showMailboxLetter(id) {
    const wrap = $('#readWrap'); wrap.replaceChildren(el('p', { class: 'read-sub' }, 'Fetching your letter…'));
    const key = await storedKey(sessionStorage);
    if (!key) { sessionStorage.setItem('zenter-after', id); location.hash = '#/'; return; }
    try {
      if (!/^[\w-]{1,60}$/.test(id)) throw 0;
      const box = await getJSON(`${DIR}/${id}.json`);
      if (!box) { wrap.replaceChildren(); return lostPost(wrap, 'This letter is still on its way', 'Give it a minute and refresh.'); }
      showLetter(fromWire(await unlock(key, box)), { id, back: true });
    } catch (_) { wrap.replaceChildren(); lostPost(wrap, "This letter couldn't be opened", 'Check your connection and try again.'); }
  }

  // ---------- her mailbox ----------
  async function showMailbox() {
    const wrap = $('#mailWrap'); wrap.replaceChildren(el('p', { class: 'read-sub' }, 'Opening your mailbox…'));
    let vault;
    try { vault = await getJSON(`${DIR}/vault.json`); }
    catch (_) { wrap.replaceChildren(el('h1', { class: 'mail-title' }, 'Letters for Zenter'), el('p', { class: 'read-sub' }, "Couldn't reach the mailbox. Check your connection and refresh.")); return; }
    if (!vault) { wrap.replaceChildren(el('h1', { class: 'mail-title' }, 'Letters for Zenter'), el('p', { class: 'read-sub' }, 'No letters yet. Something is on its way ♥')); return; }
    let key = await storedKey(sessionStorage);
    if (key && !(await keyFromVaultKey(key, vault))) { sessionStorage.removeItem(SESSION_KEY); key = null; }
    if (!key) return showUnlock(wrap, vault);
    const index = (await getJSON(`${DIR}/index.json`)) || { letters: [] };
    const read = readSet(), items = [];
    for (const x of index.letters || []) { try { items.push({ id: x.id, ...(await unlock(key, x.box)) }); } catch (_) {} }
    items.sort((a, b) => b.date - a.date);
    const after = sessionStorage.getItem('zenter-after'); if (after) { sessionStorage.removeItem('zenter-after'); location.hash = '#/m/' + after; return; }
    const unread = items.filter((x) => !read.has(x.id)).length;
    const head = el('div', { class: 'mail-head' }, el('h1', { class: 'mail-title' }, 'Letters for Zenter'),
      el('p', { class: 'read-sub' }, items.length ? `${items.length} letter${items.length > 1 ? 's' : ''}${unread ? ` · ${unread} unopened` : ''}` : 'No letters yet. Something is on its way ♥'));
    const grid = el('div', { class: 'mailbox' });
    for (const x of items) {
      const s = { env: ENVS[x.env] ? x.env : 'kraft', seal: SEALS[x.seal] ? x.seal : 'red', emblem: EMBLEMS.includes(x.emblem) ? x.emblem : 'heart' };
      const locked = x.openAt && x.openAt > Date.now();
      const card = el('a', { class: 'mail-card' + (locked ? ' is-locked' : ''), href: '#/m/' + x.id },
        envelope(s, { to: 'for Zenter' }),
        el('span', { class: 'mail-date' }, fmtDate(x.date)),
        locked ? el('span', { class: 'mail-lock' }, 'opens ' + fmtDate(x.openAt)) : null,
        !read.has(x.id) ? el('span', { class: 'mail-new' }, 'new') : null);
      grid.append(card);
    }
    wrap.replaceChildren(head, grid);
  }
  async function keyFromVaultKey(key, vault) { try { return (await unlock(key, vault.check)) === 'zenter'; } catch (_) { return false; } }
  function showUnlock(wrap, vault) {
    const boxes = [0, 1, 2, 3].map((i) => el('input', { class: 'digit', type: 'password', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '1', autocomplete: 'off', 'aria-label': `Digit ${i + 1}` }));
    const msg = el('p', { class: 'code-msg', role: 'status' }, '');
    const row = el('div', { class: 'digits' }, ...boxes);
    const page = el('div', { class: 'landing' },
      el('div', { class: 'landing-env' }, envelope({ env: 'kraft', seal: 'red', emblem: 'heart' }, { to: 'for Zenter' })),
      el('h1', { class: 'mail-title' }, 'Letters for Zenter'),
      el('p', { class: 'read-sub' }, 'Enter your code to open them'),
      row, msg);
    let busy = false;
    const code = () => boxes.map((b) => b.value).join('');
    const reset = (text) => { msg.textContent = text; row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); boxes.forEach((b) => (b.value = '')); boxes[0].focus(); };
    const tryCode = async () => {
      if (busy || !/^\d{4}$/.test(code())) return;
      busy = true; msg.textContent = 'Opening…'; boxes.forEach((b) => (b.disabled = true));
      const key = await keyFromSecret(code(), vault);
      boxes.forEach((b) => (b.disabled = false)); busy = false;
      if (!key) return reset("That's not it. Try again?");
      await keepKey(key, sessionStorage); page.classList.add('unlocked');
      setTimeout(showMailbox, 450);
    };
    boxes.forEach((b, i) => {
      b.addEventListener('input', () => {
        const d = b.value.replace(/\D/g, '');
        if (d.length > 1) { d.slice(0, 4 - i).split('').forEach((c, k) => (boxes[i + k].value = c)); }   // pasted code
        else b.value = d;
        const next = boxes.find((x) => !x.value); (next || boxes[3]).focus();
        tryCode();
      });
      b.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !b.value && i > 0) { boxes[i - 1].value = ''; boxes[i - 1].focus(); } });
    });
    wrap.replaceChildren(page); boxes[0].focus();
  }


  // ---------- routing ----------
  function route() {
    clearInterval(timer);
    const h = location.hash;
    const show = (id) => { $$('.view').forEach((v) => (v.hidden = v.id !== id)); $('#writeCta').hidden = id === 'view-write'; };
    if (h.startsWith('#/l/')) { show('view-read'); showLinkLetter(h.slice(4)); }
    else if (h.startsWith('#/m/')) { show('view-read'); showMailboxLetter(decodeURIComponent(h.slice(4))); }
    else if (h.startsWith('#/write')) { show('view-write'); document.title = 'Write a letter · for Zenter'; loadIntoForm(); goStep(1); }
    else { show('view-home'); document.title = 'Letters for Zenter'; showMailbox(); }
    window.scrollTo(0, 0);
  }

  buildOptions();
  window.addEventListener('hashchange', route);
  window.addEventListener('resize', () => { if (step === 1) autosize(); });
  document.fonts && document.fonts.ready.then(() => { if (!$('#view-write').hidden) autosize(); });
  route();
})();
