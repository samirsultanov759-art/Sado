const KEY = 'sado_daw_v1';
const $ = (id) => document.getElementById(id);
const on = (id, ev, fn) => $(id).addEventListener(ev, fn);
const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fmtM = (n) => `${Math.round(n).toLocaleString('uz-UZ')} so‘m`;

const SEED = [
  ['t1', 'Lavanda Tunlari', 'Sado Collective', 'Lo-Fi', 204, 29000, [261.6, 329.6, 392.0, 493.9]],
  ['t2', 'Binafsha Yomg‘ir', 'Nilufar Waves', 'Akustika', 192, 34000, [293.7, 349.2, 440.0, 523.3]],
  ['t3', 'Tungi Sintez 04', 'Koinot Lab', 'Elektron', 228, 39000, [220.0, 261.6, 329.6, 440.0]],
  ['t4', 'Samarkand Chimes', 'Ruhsor & Co', 'Sinematografik', 246, 45000, [246.9, 311.1, 370.0, 493.9]],
  ['t5', 'Oqshom Fokusi', 'Deep Velvet', 'Lo-Fi', 180, 29000, [261.6, 311.1, 392.0, 466.2]],
  ['t6', 'Kuzgi Torlar', 'Otabek Trio', 'Akustika', 215, 36000, [196.0, 246.9, 293.7, 392.0]],
  ['t7', 'Sub-Bass Impuls', 'Modula UZ', 'Elektron', 208, 42000, [174.6, 220.0, 261.6, 349.2]],
  ['t8', 'Shafaq Simfoniyasi', 'Lola Ensemble', 'Sinematografik', 260, 49000, [220.0, 277.2, 329.6, 440.0]]
].map(([id, title, artist, genre, dur, price, notes]) => ({ id, title, artist, genre, dur, price, notes }));

const PACKS = { b1: { title: 'Lavanda Kolleksiyasi (FLAC)', price: 185000 }, b2: { title: 'Cheklangan Lavanda Vinil 180g', price: 420000 } };

let state = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null') || {
      playlists: [{ id: 'pl1', name: 'Kechki Lavanda', ids: ['t1', 't2', 't5', 't6'] }, { id: 'pl2', name: 'Fokus va Kod', ids: ['t3', 't5', 't7'] }, { id: 'pl3', name: 'Akustik Oqshom', ids: ['t2', 't4', 't6', 't8'] }],
      activePl: 'all', favs: [], cart: [], promo: false, del: 'Raqamli', eq: 'Asl', user: null
    };
  } catch { return { playlists: [{ id: 'pl1', name: 'Kechki Lavanda', ids: ['t1', 't2'] }], activePl: 'all', favs: [], cart: [], promo: false, del: 'Raqamli', eq: 'Asl', user: null }; }
})();

let tracks = [...SEED], upCount = 0, curId = 't1', playing = false, pos = 0, shuffle = false, repeat = false, genre = 'Barchasi', sort = 'default', q = '', authMode = 'login';
let ac, gain, filter, synthTick, tickTimer, toastTimer;
const audioEl = new Audio();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
const notify = (m) => { const el = $('toastMsg'); el.textContent = m; el.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.add('hidden'), 3200); };

const applyEq = (mode, silent) => {
  state.eq = mode; $('statEqMode').textContent = mode;
  $('eqPresets').querySelectorAll('.eq-btn').forEach((b) => b.classList.toggle('active', b.dataset.eq === mode));
  if (filter) {
    const map = { Asl: ['allpass', 1000, 1], Bas: ['lowshelf', 260, 7], Vokal: ['bandpass', 1400, 0.8], Lofi: ['lowpass', 820, 1.4] }[mode];
    filter.type = map[0]; filter.frequency.value = map[1]; filter.gain.value = map[2]; filter.Q.value = map[2];
  }
  if (!silent) { save(); notify(`Ekvalayzer rejimi: ${mode}`); }
};

const initAudioCtx = () => {
  if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); filter = ac.createBiquadFilter(); gain = ac.createGain(); filter.connect(gain); gain.connect(ac.destination); gain.gain.value = ($('volSlider').value / 100) * 0.18; applyEq(state.eq, true); }
  if (ac.state === 'suspended') ac.resume();
};

const stopSound = () => { clearInterval(synthTick); clearInterval(tickTimer); audioEl.pause(); playing = false; };

const playNote = (freq) => {
  if (!ac || !playing) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = state.eq === 'Lofi' ? 'triangle' : 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.32, ac.currentTime + 0.08); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.65);
  o.connect(g); g.connect(filter); o.start(); o.stop(ac.currentTime + 0.7);
};

const updateSeekUI = (tr) => { $('timeCur').textContent = fmtT(pos); $('timeDur').textContent = fmtT(tr.dur); $('seekBar').value = tr.dur ? Math.min(100, Math.round((pos / tr.dur) * 100)) : 0; };

const getVisibleTracks = () => {
  const pl = state.playlists.find((p) => p.id === state.activePl);
  let list = state.activePl === 'all' ? [...tracks] : (pl ? pl.ids.map((id) => tracks.find((t) => t.id === id)).filter(Boolean) : [...tracks]);
  if (genre !== 'Barchasi') list = list.filter((t) => t.genre === genre);
  if (q) list = list.filter((t) => `${t.title} ${t.artist} ${t.genre}`.toLowerCase().includes(q));
  if (sort === 'name') list.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === 'dur') list.sort((a, b) => b.dur - a.dur);
  return list;
};

const startTrack = (id, seekSec = 0) => {
  const tr = tracks.find((t) => t.id === id) || tracks[0]; if (!tr) return;
  stopSound(); curId = tr.id; pos = seekSec; playing = true;
  if (tr.url) { audioEl.src = tr.url; audioEl.currentTime = seekSec; audioEl.volume = $('volSlider').value / 100; audioEl.play().catch(() => {}); }
  else { initAudioCtx(); let step = 0; playNote(tr.notes[0]); synthTick = setInterval(() => { step = (step + 1) % tr.notes.length; playNote(tr.notes[step]); }, 520); }
  tickTimer = setInterval(() => { if (!playing) return; pos = tr.url ? audioEl.currentTime : pos + 0.5; if (pos >= tr.dur) return repeat ? startTrack(curId, 0) : stepTrack(1); updateSeekUI(tr); }, 500);
  renderPlayer(); renderTracks();
};

const stepTrack = (dir) => { const list = getVisibleTracks(); if (!list.length) return; const i = list.findIndex((t) => t.id === curId); startTrack((shuffle ? list[Math.floor(Math.random() * list.length)] : list[(i + dir + list.length) % list.length]).id, 0); };
const togglePlay = () => playing ? (stopSound(), renderPlayer(), renderTracks()) : startTrack(curId, pos);

const renderPlayer = () => {
  const tr = tracks.find((t) => t.id === curId) || tracks[0];
  $('deckCard').classList.toggle('is-playing', playing);
  $('nowTitle').textContent = tr.title; $('nowArtist').textContent = tr.artist;
  $('dockTitle').textContent = tr.title; $('dockArtist').textContent = tr.artist;
  $('nowGenre').textContent = `${tr.genre} · ${tr.url ? 'Yuklangan fayl' : '24-bit Studiya'}`;
  $('playIcon').innerHTML = playing ? '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>' : '<path d="M8 5v14l11-7z"/>';
  $('nowFavBtn').classList.toggle('active', state.favs.includes(tr.id));
  $('shuffleBtn').classList.toggle('active', shuffle); $('repeatBtn').classList.toggle('active', repeat);
  $('statTracks').textContent = String(tracks.length); $('statPlaylists').textContent = String(state.playlists.length); $('statUploaded').textContent = String(upCount);
  updateSeekUI(tr);
};

const renderPlaylists = () => {
  const all = `<div class="pl-card ${state.activePl === 'all' ? 'active' : ''}" data-pl="all"><div class="pl-info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg><div><span class="pl-name">Barcha qo‘shiqlar</span><span class="pl-count font-mono">${tracks.length} trek</span></div></div></div>`;
  const cards = state.playlists.map((p) => `<div class="pl-card ${state.activePl === p.id ? 'active' : ''}" data-pl="${p.id}"><div class="pl-info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h12M3 12h12M3 18h8M17 14v8m-4-4h8"/></svg><div><span class="pl-name">${p.name}</span><span class="pl-count font-mono">${p.ids.length} trek</span></div></div><button type="button" class="pl-del-btn" data-del-pl="${p.id}" title="O‘chirish"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg></button></div>`).join('');
  $('playlistGrid').innerHTML = all + cards;
};

const renderTracks = () => {
  $('genreTabs').innerHTML = ['Barchasi', ...new Set(tracks.map((t) => t.genre))].map((g) => `<button type="button" class="tab-btn ${genre === g ? 'active' : ''}" data-genre="${g}">${g}</button>`).join('');
  const pl = state.playlists.find((p) => p.id === state.activePl);
  $('libSubtitle').textContent = pl ? `Faol pleylist: ${pl.name} (${pl.ids.length} trek)` : 'Barcha qo‘shiqlar — ijro etish, tartiblash va pleylistlarga biriktirish.';
  const list = getVisibleTracks(), plOpts = state.playlists.map((p) => `<option value="${p.id}">+ ${p.name}</option>`).join('');
  $('queueList').innerHTML = list.slice(0, 6).map((t) => `<button type="button" class="q-item ${t.id === curId ? 'active' : ''}" data-play="${t.id}"><div><strong>${t.title}</strong><span>${t.artist}</span></div><span class="font-mono">${fmtT(t.dur)}</span></button>`).join('');
  $('trackList').innerHTML = list.length ? list.map((t) => {
    const isP = playing && curId === t.id, isF = state.favs.includes(t.id);
    return `<div class="track-row ${isP ? 'playing' : ''}"><button type="button" class="track-play" data-play="${t.id}" aria-label="Ijro"><svg viewBox="0 0 24 24" fill="currentColor">${isP ? '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>' : '<path d="M8 5v14l11-7z"/>'}</svg></button><div class="track-main"><strong>${t.title}</strong><span>${t.artist} · ${t.genre}</span></div><div class="track-meta font-mono">${fmtT(t.dur)} · ${fmtM(t.price)}</div><select class="ws-select" data-assign="${t.id}" aria-label="Pleylistga"><option value="">Pleylistga...</option>${plOpts}</select><div class="track-actions">${pl ? `<button type="button" class="icon-btn" data-move="${t.id}:-1" title="Yuqoriga"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 15l-6-6-6 6"/></svg></button><button type="button" class="icon-btn" data-move="${t.id}:1" title="Pastga"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg></button>` : ''}<button type="button" class="icon-btn ${isF ? 'active' : ''}" data-fav="${t.id}" title="Sevimli"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-4.5-9-9a5.5 5.5 0 0 1 9-6 5.5 5.5 0 0 1 9 6c-2 4.5-9 9-9 9z"/></svg></button><button type="button" class="btn-solid small-btn" data-add="${t.id}:FLAC">+ Savat</button><button type="button" class="icon-btn" data-del-tr="${t.id}" title="O‘chirish"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2m-9 0l1 14h8l1-14"/></svg></button></div></div>`;
  }).join('') : '<div class="cart-empty">Ushbu pleylistda trek yo‘q. Audio fayl yuklang yoki qo‘shiq biriktiring.</div>';
};

const renderCart = () => {
  $('cartBadge').textContent = String(state.cart.reduce((s, x) => s + x.qty, 0));
  $('deliveryTabs').querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.del === state.del));
  const infoOf = (id) => PACKS[id] || tracks.find((t) => t.id === id);
  const sub = state.cart.reduce((s, x) => { const p = infoOf(x.key.split(':')[0]); return s + (p ? p.price * x.qty : 0); }, 0);
  const disc = state.promo ? Math.round(sub * 0.1) : 0;
  $('subTotal').textContent = fmtM(sub); $('discTotal').textContent = disc ? `-${fmtM(disc)}` : '0 so‘m'; $('grandTotal').textContent = fmtM(sub - disc);
  $('cartItems').innerHTML = state.cart.length ? state.cart.map((c) => {
    const [id, tag] = c.key.split(':'), p = infoOf(id);
    return p ? `<div class="cart-item"><div><div><strong>${p.title}</strong></div><div class="font-mono" style="font-size:12px;color:#6C44D9">${tag} · ${fmtM(p.price * c.qty)}</div></div><div class="qty-ctrl"><button type="button" class="qty-btn" data-qty="${c.key}:-1">-</button><span class="font-mono">${c.qty}</span><button type="button" class="qty-btn" data-qty="${c.key}:1">+</button></div></div>` : '';
  }).join('') : '<div class="cart-empty">Savat hozircha bo‘sh. Kutubxonadan audio trek yoki paket qo‘shing.</div>';
};

const handleFiles = (files) => {
  [...files].filter((f) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac)$/i.test(f.name)).forEach((f, idx) => {
    const url = URL.createObjectURL(f), id = `u${Date.now()}${idx}`, probe = new Audio(url);
    const tr = { id, title: f.name.replace(/\.[^/.]+$/, ''), artist: 'Yuklangan Audio', genre: 'Shaxsiy', dur: 180, price: 32000, url, notes: [261.6, 329.6, 392.0, 493.9] };
    probe.addEventListener('loadedmetadata', () => { tr.dur = Math.max(10, Math.round(probe.duration)); renderTracks(); renderPlayer(); });
    tracks.unshift(tr); upCount += 1;
    if (state.activePl !== 'all') state.playlists.find((p) => p.id === state.activePl)?.ids.unshift(id);
    startTrack(id, 0);
  });
  save(); renderPlaylists(); renderTracks(); renderPlayer(); notify('Audio fayllar muvaffaqiyatli yuklandi!');
};

const syncAuth = () => {
  $('authGate').classList.toggle('hidden', Boolean(state.user));
  $('userDisplayName').textContent = state.user ? state.user.name : 'Mehmon';
  $('authTabs').querySelectorAll('[data-auth-mode]').forEach((b) => b.classList.toggle('active', b.dataset.authMode === authMode));
  $('authNameRow').classList.toggle('hidden', authMode !== 'register');
  $('authName').required = authMode === 'register';
  $('authSubmitBtn').textContent = authMode === 'register' ? 'Hisob yaratish' : 'Studioga kirish';
};

document.addEventListener('click', (e) => {
  const pl = e.target.closest('[data-pl]'), dpl = e.target.closest('[data-del-pl]'), py = e.target.closest('[data-play]'), fv = e.target.closest('[data-fav]');
  const mv = e.target.closest('[data-move]'), dtr = e.target.closest('[data-del-tr]'), ad = e.target.closest('[data-add]'), qb = e.target.closest('[data-qty]');
  const gr = e.target.closest('[data-genre]'), eq = e.target.closest('[data-eq]'), dl = e.target.closest('[data-del]'), fq = e.target.closest('[data-faq]'), am = e.target.closest('[data-auth-mode]');
  if (am) { authMode = am.dataset.authMode; syncAuth(); }
  if (dpl) { e.stopPropagation(); state.playlists = state.playlists.filter((p) => p.id !== dpl.dataset.delPl); if (state.activePl === dpl.dataset.delPl) state.activePl = 'all'; save(); renderPlaylists(); renderTracks(); return; }
  if (pl) { state.activePl = pl.dataset.pl; $('leftSidebar').classList.remove('open'); save(); renderPlaylists(); renderTracks(); }
  if (py) curId === py.dataset.play ? togglePlay() : startTrack(py.dataset.play, 0);
  if (fv) { const id = fv.dataset.fav; state.favs = state.favs.includes(id) ? state.favs.filter((x) => x !== id) : [...state.favs, id]; save(); renderTracks(); renderPlayer(); }
  if (mv) { const [id, d] = mv.dataset.move.split(':'), p = state.playlists.find((x) => x.id === state.activePl), i = p ? p.ids.indexOf(id) : -1, n = i + Number(d); if (p && n >= 0 && n < p.ids.length) { [p.ids[i], p.ids[n]] = [p.ids[n], p.ids[i]]; save(); renderTracks(); } }
  if (dtr) { const id = dtr.dataset.delTr, p = state.playlists.find((x) => x.id === state.activePl); if (p) p.ids = p.ids.filter((x) => x !== id); else tracks = tracks.filter((x) => x.id !== id); save(); renderPlaylists(); renderTracks(); renderPlayer(); }
  if (ad) { const it = state.cart.find((c) => c.key === ad.dataset.add); it ? it.qty++ : state.cart.push({ key: ad.dataset.add, qty: 1 }); save(); renderCart(); notify('Audio to‘plam savatga qo‘shildi.'); }
  if (qb) { const ps = qb.dataset.qty.split(':'), d = Number(ps.pop()), k = ps.join(':'), it = state.cart.find((c) => c.key === k); if (it) it.qty += d; state.cart = state.cart.filter((c) => c.qty > 0); save(); renderCart(); }
  if (gr) { genre = gr.dataset.genre; renderTracks(); }
  if (eq) applyEq(eq.dataset.eq);
  if (dl) { state.del = dl.dataset.del; save(); renderCart(); }
  if (fq) fq.parentElement.classList.toggle('open');
});

document.addEventListener('change', (e) => { const a = e.target.closest('[data-assign]'); if (a && a.value) { const p = state.playlists.find((x) => x.id === a.value); if (p && !p.ids.includes(a.dataset.assign)) p.ids.push(a.dataset.assign); a.value = ''; save(); renderPlaylists(); notify('Qo‘shiq pleylistga biriktirildi!'); } });
on('togglePassBtn', 'click', () => { const i = $('authPass'); i.type = i.type === 'password' ? 'text' : 'password'; });
on('authForm', 'submit', (e) => { e.preventDefault(); const em = $('authEmail').value.trim(), nm = authMode === 'register' ? $('authName').value.trim() : em.split('@')[0]; if (!em || !nm) return; state.user = { name: nm, email: em }; e.target.reset(); save(); syncAuth(); notify(`Xush kelibsiz, ${nm}!`); });
on('guestLoginBtn', 'click', () => { state.user = { name: 'Mehmon', email: 'mehmon@sado.uz' }; save(); syncAuth(); notify('Mehmon sifatida studiyaga kirdingiz.'); });
on('logoutBtn', 'click', () => { state.user = null; save(); syncAuth(); notify('Hisobdan chiqdingiz.'); });
on('playBtn', 'click', togglePlay); on('heroPlayBtn', 'click', togglePlay); on('prevBtn', 'click', () => stepTrack(-1)); on('nextBtn', 'click', () => stepTrack(1));
on('shuffleBtn', 'click', () => { shuffle = !shuffle; renderPlayer(); }); on('repeatBtn', 'click', () => { repeat = !repeat; renderPlayer(); });
on('nowFavBtn', 'click', () => { state.favs = state.favs.includes(curId) ? state.favs.filter((x) => x !== curId) : [...state.favs, curId]; save(); renderTracks(); renderPlayer(); });
on('seekBar', 'input', (e) => { const tr = tracks.find((t) => t.id === curId); if (!tr) return; pos = (e.target.value / 100) * tr.dur; if (tr.url) audioEl.currentTime = pos; updateSeekUI(tr); });
on('volSlider', 'input', (e) => { const v = e.target.value / 100; audioEl.volume = v; if (gain) gain.gain.value = v * 0.18; });
on('audioUploadInput', 'change', (e) => handleFiles(e.target.files)); on('dropUploadInput', 'change', (e) => handleFiles(e.target.files));
on('dropZone', 'dragover', (e) => { e.preventDefault(); $('dropZone').classList.add('is-drag'); });
on('dropZone', 'dragleave', () => $('dropZone').classList.remove('is-drag'));
on('dropZone', 'drop', (e) => { e.preventDefault(); $('dropZone').classList.remove('is-drag'); handleFiles(e.dataTransfer.files); });
on('searchInput', 'input', (e) => { q = e.target.value.trim().toLowerCase(); renderTracks(); });
on('sortSelect', 'change', (e) => { sort = e.target.value; renderTracks(); });
on('newPlForm', 'submit', (e) => { e.preventDefault(); const nm = $('newPlName').value.trim(); if (!nm) return; const id = `pl${Date.now()}`; state.playlists.push({ id, name: nm, ids: [curId] }); state.activePl = id; e.target.reset(); save(); renderPlaylists(); renderTracks(); notify(`"${nm}" pleylisti yaratildi!`); });
on('menuBtn', 'click', () => $('leftSidebar').classList.add('open')); on('closeSideBtn', 'click', () => $('leftSidebar').classList.remove('open'));
on('openCartBtn', 'click', () => { $('cartDrawer').classList.remove('hidden'); $('cartDrawer').setAttribute('aria-hidden', 'false'); });
on('closeCartBtn', 'click', () => { $('cartDrawer').classList.add('hidden'); $('cartDrawer').setAttribute('aria-hidden', 'true'); });
on('cartDrawer', 'click', (e) => { if (e.target === $('cartDrawer')) $('closeCartBtn').click(); });
on('applyPromoBtn', 'click', () => { state.promo = $('promoInput').value.trim().toUpperCase() === 'LAVANDA10'; notify(state.promo ? 'LAVANDA10 (-10%) chegirma faollashdi!' : 'Promo kod noto‘g‘ri. LAVANDA10 ni sinang.'); save(); renderCart(); });
on('subForm', 'submit', (e) => { e.preventDefault(); notify(`${$('subEmail').value.trim()} manzili obunaga qo‘shildi!`); e.target.reset(); });
on('orderForm', 'submit', (e) => { e.preventDefault(); if (!state.cart.length) return notify('Savat bo‘sh.'); state.cart = []; state.promo = false; e.target.reset(); $('promoInput').value = ''; save(); renderCart(); $('closeCartBtn').click(); notify(`#SD-${Math.floor(1100 + Math.random() * 8800)} buyurtma tasdiqlandi!`); });

renderPlaylists(); renderTracks(); renderPlayer(); renderCart(); applyEq(state.eq, true); syncAuth();
