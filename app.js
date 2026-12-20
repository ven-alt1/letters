/* Inkwell: write a letter, seal it, send it as a link.
   The whole letter (text, style, photos) is compressed into the URL hash, so it is never sent to or stored on a server. */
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
  const EMBLEMS = ['heart', 'star', 'flower', 'moon', 'leaf', 'initial'];
  const TEMPLATES = {
    'Blank': '',
    'Love': "I've been trying to work out when exactly it happened, the moment you stopped being someone I knew and became someone I couldn't imagine not knowing. I don't think there was one moment. I think it was a hundred small ones.\n\nThank you for every one of them.",
    'Thank you': "I don't say this enough, so I'm writing it down where it can't get lost: thank you.\n\nFor showing up, for listening, for the things you did that you probably don't even remember. I remember them.",
    'Sorry': "I've started this letter more times than I can count, so I'll just say it plainly. I'm sorry.\n\nI was wrong, and you deserved better from me. I'm not asking you to forget it. I just wanted you to know I see it, and I'm trying.",
    'Birthday': "Happy birthday!\n\nAnother year of you being exactly the kind of person the world needs more of. I hope today is loud and warm and full of cake, and that this year is kind to you.",
    'Miss you': "It's quiet here without you. I keep saving up little things to tell you, and the list is getting long.\n\nCome back soon, or at least write back.",
    'Just because': "No reason. No occasion. I was just thinking about you and wanted you to have something real to hold onto.",
  };
  const MAX_PHOTOS = 3, PHOTO_PX = 440, LONG_LINK = 12000;

  // ---------- state ----------
  const blank = () => ({ to: '', from: '', body: '', font: 'caveat', paper: 'ruled', ink: 'navy', env: 'kraft', seal: 'red', emblem: 'heart', openAt: '', photos: [] });
  let S = blank();
  try { const d = JSON.parse(localStorage.getItem('inkwell-draft') || 'null'); if (d && typeof d === 'object') S = { ...S, ...d }; } catch (_) {}
  const save = () => { try { localStorage.setItem('inkwell-draft', JSON.stringify(S)); } catch (_) { /* photos may exceed quota: keep text */ try { localStorage.setItem('inkwell-draft', JSON.stringify({ ...S, photos: [] })); } catch (_) {} } };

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

  // ---------- link encoding: JSON -> deflate -> base64url ----------
  const b64url = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64url = (str) => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  async function pack(obj) {
    const raw = new TextEncoder().encode(JSON.stringify(obj));
    if (!('CompressionStream' in window)) return 'u' + b64url(raw);
    const z = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
    return 'z' + b64url(new Uint8Array(z));
  }
  async function unpack(str) {
    const kind = str[0], bytes = unb64url(str.slice(1));
    const raw = kind === 'z' ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer() : bytes;
    return JSON.parse(new TextDecoder().decode(raw));
  }
  // short keys keep links shorter
  const toWire = (s) => ({ v: 1, t: s.to, f: s.from, b: s.body, fo: s.font, p: s.paper, i: s.ink, e: s.env, s: s.seal, m: s.emblem, o: s.openAt ? new Date(s.openAt).getTime() : 0, ph: s.photos });
  const fromWire = (w) => {
    const pick = (v, set, d) => (Object.prototype.hasOwnProperty.call(set, v) ? v : d);
    const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
    return {
      to: str(w.t, 60), from: str(w.f, 60), body: str(w.b, 4000),
      font: pick(w.fo, FONTS, 'caveat'), paper: pick(w.p, PAPERS, 'ruled'), ink: pick(w.i, INKS, 'navy'),
      env: pick(w.e, ENVS, 'kraft'), seal: pick(w.s, SEALS, 'red'), emblem: EMBLEMS.includes(w.m) ? w.m : 'heart',
      openAt: Number.isFinite(w.o) ? w.o : 0,
      photos: Array.isArray(w.ph) ? w.ph.filter((p) => typeof p === 'string' && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(p)).slice(0, MAX_PHOTOS) : [],
    };
  };
  const baseUrl = () => location.href.split('#')[0];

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
    p.append(el('p', { class: 'sign' }, s.from ? `With love,\n${s.from}` : ''));
    return p;
  }

  // ---------- composer ----------
  let step = 1;
  const bodyEl = $('#body'), paperEl = $('#paper');

  function buildOptions() {
    const tpl = $('#templates');
    Object.keys(TEMPLATES).forEach((name) => tpl.append(el('button', { type: 'button', onclick: () => {
      if (S.body.trim() && !confirm('Replace what you have written with this template?')) return;
      S.body = TEMPLATES[name]; bodyEl.value = S.body; syncPaper(); save(); bodyEl.focus();
    } }, name)));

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
    const ib = $('#emblems [data-v="initial"]'); if (ib) ib.textContent = (S.from.trim().charAt(0) || 'A').toUpperCase();
  }
  function set(key, val) { S[key] = val; markOn(); syncPaper(); if (step === 3) showEnvelopeStage(); save(); }

  function autosize() { bodyEl.style.height = 'auto'; bodyEl.style.height = bodyEl.scrollHeight + 'px'; }
  function syncPaper() {
    applyPaper(paperEl, S);
    $('#salut').textContent = S.to.trim() ? `Dear ${S.to.trim()},` : 'Dear …,';
    $('#sign').textContent = S.from.trim() ? `With love,\n${S.from.trim()}` : '';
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
    let url = c.toDataURL('image/webp', .5);
    if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/jpeg', .6);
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
  $('#to').addEventListener('input', (e) => { S.to = e.target.value; syncPaper(); save(); });
  $('#from').addEventListener('input', (e) => { S.from = e.target.value; markOn(); syncPaper(); save(); });
  $('#openAt').addEventListener('change', (e) => { S.openAt = e.target.value; save(); });

  function showEnvelopeStage() {
    const st = $('#envStage'); st.replaceChildren(envelope(S, { to: S.to.trim() ? `for ${S.to.trim()}` : '' }));
  }
  async function goStep(n) {
    if (n > 1 && !S.body.trim()) { toast('Write something first ✍️'); bodyEl.focus(); n = 1; }
    step = n; $('.studio').dataset.step = n;
    $$('.steps button').forEach((b) => { const k = +b.dataset.step; b.classList.toggle('on', k === n); b.classList.toggle('done', k < n); });
    $$('.panel').forEach((p) => (p.hidden = +p.dataset.panel !== n));
    const envMode = n >= 3;
    paperEl.hidden = envMode; $('#envStage').hidden = !envMode;
    bodyEl.readOnly = n !== 1;
    if (envMode) showEnvelopeStage();
    $('#backBtn').style.visibility = n === 1 ? 'hidden' : 'visible';
    $('#nextBtn').hidden = n === 4;
    $('#nextBtn').textContent = n === 3 ? 'Seal it' : 'Next';
    if (n === 4) await makeLink();
    if (n === 1) autosize();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $$('.steps button').forEach((b) => b.addEventListener('click', () => goStep(+b.dataset.step)));
  $('#nextBtn').addEventListener('click', () => goStep(Math.min(4, step + 1)));
  $('#backBtn').addEventListener('click', () => goStep(Math.max(1, step - 1)));

  let lastLink = '';
  async function makeLink() {
    const data = await pack(toWire(S));
    lastLink = `${baseUrl()}#/l/${data}`;
    $('#linkOut').value = lastLink;
    const who = S.from.trim() || 'Someone';
    const text = `${who} sent you a letter ✉️ Tap to open it:`;
    $('#waBtn').href = 'https://wa.me/?text=' + encodeURIComponent(`${text} ${lastLink}`);
    $('#mailBtn').href = `mailto:?subject=${encodeURIComponent('A letter for you')}&body=${encodeURIComponent(`${text}\n\n${lastLink}`)}`;
    $('#previewBtn').href = lastLink;
    $('#shareBtn').hidden = !navigator.share;
    const w = $('#linkWarn');
    if (lastLink.length > LONG_LINK) { w.hidden = false; w.textContent = `This link is long (${(lastLink.length / 1000).toFixed(0)}k characters) because of the photos. It works in browsers and WhatsApp, but some apps and email clients cut long links. Use fewer photos if it doesn't open.`; }
    else w.hidden = true;
  }
  $('#copyBtn').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(lastLink); toast('Link copied. Paste it anywhere.'); }
    catch (_) { $('#linkOut').select(); document.execCommand('copy'); toast('Link copied'); }
  });
  $('#shareBtn').addEventListener('click', async () => {
    try { await navigator.share({ title: 'A letter for you', text: `${S.from.trim() || 'Someone'} sent you a letter ✉️`, url: lastLink }); } catch (_) {}
  });
  $('#newBtn').addEventListener('click', () => {
    if (!confirm('Start a new, blank letter? This one stays in your sent link.')) return;
    S = blank(); loadIntoForm(); save(); goStep(1);
  });

  function loadIntoForm() {
    bodyEl.value = S.body; $('#to').value = S.to; $('#from').value = S.from; $('#openAt').value = S.openAt || '';
    markOn(); syncPaper();
  }

  // ---------- reader ----------
  let timer = 0;
  async function showLetter(data) {
    const wrap = $('#readWrap'); wrap.replaceChildren(); wrap.classList.remove('opening');
    let L;
    try { L = fromWire(await unpack(data)); }
    catch (_) {
      wrap.append(el('div', { class: 'err' }, el('h1', { class: 'read-title' }, 'This letter got lost in the post'),
        el('p', { class: 'read-sub' }, 'The link seems to be incomplete. Ask the sender to copy it again: some apps cut long links.'),
        el('a', { class: 'btn btn-ink', href: '#/write' }, 'Write your own letter')));
      return;
    }
    document.title = L.to ? `A letter for ${L.to} · Inkwell` : 'A letter for you · Inkwell';
    const title = el('h1', { class: 'read-title' }, L.to ? `${L.to}, you've got a letter` : "You've got a letter");
    const sub = el('p', { class: 'read-sub' }, L.from ? `from ${L.from}` : 'Someone wrote you a letter');
    const env = envelope(L, { to: L.to ? `for ${L.to}` : '', interactive: true });
    const note = el('p', { class: 'read-sub' }, 'Tap the seal to open');
    wrap.append(title, sub, env, note);

    const locked = L.openAt && L.openAt > Date.now();
    if (locked) {
      env.classList.add('locked'); env.removeAttribute('role'); env.removeAttribute('tabindex');
      const cd = el('p', { class: 'countdown' });
      note.textContent = 'Sealed until ' + new Date(L.openAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
      wrap.insertBefore(cd, note);
      const tick = () => {
        const ms = L.openAt - Date.now();
        if (ms <= 0) { clearInterval(timer); showLetter(data); return; }
        const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
        cd.textContent = `Opens in ${d ? d + 'd ' : ''}${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
      };
      tick(); clearInterval(timer); timer = setInterval(tick, 1000);
      return;
    }
    let opened = false;
    const open = () => {
      if (opened) return; opened = true;
      env.classList.add('open'); wrap.classList.add('opening'); note.textContent = '';
      setTimeout(() => {
        env.remove(); note.remove(); wrap.classList.remove('opening');
        const actions = el('div', { class: 'read-actions' },
          el('a', { class: 'btn btn-ink', href: '#/write', onclick: () => { S = { ...blank(), to: L.from, from: L.to }; save(); } }, L.from ? `Write back to ${L.from}` : 'Write back'),
          el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => window.print() }, 'Print / save as PDF'));
        wrap.append(letterView(L), actions);
      }, 1500);
    };
    env.addEventListener('click', open);
    env.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }

  // ---------- sample ----------
  $('#sampleBtn').addEventListener('click', async () => {
    const sample = { ...blank(), to: 'Maya', from: 'Leo', font: 'caveat', paper: 'ruled', ink: 'navy', env: 'blush', seal: 'red', emblem: 'heart',
      body: "Do you remember the night the power went out and we played cards by candlelight until the sun came up? I think about it more than you'd guess.\n\nI'm terrible at saying things out loud, so I'm writing them down instead: you make ordinary days feel like that night. Thank you for being you." };
    location.hash = '#/l/' + await pack(toWire(sample));
  });

  // ---------- routing ----------
  function route() {
    clearInterval(timer);
    const h = location.hash;
    const show = (id) => $$('.view').forEach((v) => (v.hidden = v.id !== id));
    $('#barWrite').hidden = h.startsWith('#/write');
    if (h.startsWith('#/l/')) { show('view-read'); showLetter(h.slice(4)); }
    else if (h.startsWith('#/write')) { show('view-write'); document.title = 'Write a letter · Inkwell'; loadIntoForm(); goStep(1); }
    else { show('view-home'); document.title = 'Inkwell · Write a letter, send it in a link'; }
    window.scrollTo(0, 0);
  }

  buildOptions();
  window.addEventListener('hashchange', route);
  window.addEventListener('resize', () => { if (step === 1) autosize(); });
  document.fonts && document.fonts.ready.then(() => { if (!$('#view-write').hidden) autosize(); });
  route();
})();
