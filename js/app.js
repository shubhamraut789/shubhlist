(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const D = window.DATA, BAKED = window.ENRICH || {}, CFG = window.SHUBHLIST_CONFIG || {};
  const { slug, esc, safeUrl, clean, norm, short, lookup, suggest, pick, eq } = window.SL, Cloud = window.Cloud;
  const KINDS = { movies: "Movie", series: "Series", songs: "Song", reads: "Book" }, ICON = { movies: "🎬", series: "📺", songs: "🎧", reads: "📖" };
  const hue = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
  const grad = s => `--c1:hsl(${hue(s)} 70% 38%);--c2:hsl(${(hue(s) + 60) % 360} 70% 16%)`;
  const enc = encodeURIComponent, app = $("#app"); let tab = "movies", q = "";
  const toast = (m, ms = 3600) => { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), ms); };
  const BRAND = [[/netflix/i, "#e50914"], [/prime|amazon/i, "#00a8e1"], [/hotstar|jio/i, "#a855f7"], [/disney/i, "#3b82f6"], [/sony/i, "#f97316"], [/zee/i, "#8b5cf6"], [/apple/i, "#e5e7eb"], [/youtube/i, "#ff2d2d"], [/lionsgate/i, "#f59e0b"], [/mx/i, "#22c55e"], [/open library/i, "#fbbf24"]];
  const brand = p => (BRAND.find(([r]) => r.test(p)) || [0, "#94a3b8"])[1];
  const thumb = u => safeUrl(u).replace("/s592/", "/s332/");   // smaller image for cards = faster load

  /* ================= dynamic items: approved (cloud) + local ================= */
  const ACCENTS = ["#f472b6", "#34d399", "#fb923c", "#60a5fa", "#a78bfa", "#facc15", "#f87171", "#2dd4bf"];
  const cloudMeta = {}; let custom = []; const LK = "shubhlist.custom.v1";
  try { custom = JSON.parse(localStorage.getItem(LK) || "[]"); } catch (_) {}
  const saveLocal = () => { try { localStorage.setItem(LK, JSON.stringify(custom)); } catch (_) {} };
  function addItem(c, flag) {
    let cat = D[c.kind].find(x => x.name.toLowerCase() === c.cat.trim().toLowerCase());
    if (!cat) { cat = { id: slug(c.cat), name: c.cat.trim(), emoji: c.emoji || "✨", accent: ACCENTS[D[c.kind].length % ACCENTS.length], items: [], custom: true }; D[c.kind].push(cat); }
    if (!cat.items.some(i => norm(i[0]) === norm(c.title))) cat.items.push([c.title, c.desc || "", c.sub || "", flag]);
  }
  function stripDynamic(which) { for (const k in KINDS) { D[k].forEach(cat => cat.items = cat.items.filter(i => !i[3]?.[which])); D[k] = D[k].filter(c => !c.custom || c.items.length); } }
  function applyCloud(rows) { stripDynamic("cloud"); rows.forEach(r => { addItem({ kind: r.kind, cat: r.category, emoji: r.emoji, title: r.title, sub: r.sub, desc: r.note }, { cloud: 1, id: r.id, by: r.submitted_by }); cloudMeta[slug(r.title)] = r.meta || {}; }); }
  if (Cloud.enabled) applyCloud(Cloud.cachedApproved()); else custom.forEach(c => addItem(c, { custom: 1 }));

  /* ================= metadata: baked (instant) → approved meta → cache → live lookup ================= */
  const KEY = "shubhlist.v5"; let cache = {}; try { cache = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (_) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch (_) {} };
  const ck = (t, kind) => kind + ":" + slug(t);
  const info = (t, kind) => Object.assign({}, cache[ck(t, kind)], cloudMeta[slug(t)], BAKED[slug(t)]);
  const subs = {}, queue = []; let running = 0;
  const pump = () => { while (running < 4 && queue.length) { running++; queue.shift()().finally(() => { running--; pump(); }); } };
  function hydrate(t, kind, sub, cb) {
    const k = ck(t, kind), i = info(t, kind);
    if (cache[k]?.done || i.poster || i.cover) return cb(i);      // baked data ⇒ zero network work for visitors
    (subs[k] = subs[k] || []).push(cb); if (subs[k].length > 1) return;
    queue.push(async () => { const d = await lookup(t, kind, sub).catch(() => ({})); cache[k] = { ...d, done: true }; save(); subs[k].splice(0).forEach(f => f(info(t, kind))); }); pump();
  }

  /* ================= links ================= */
  const watch = (t, e, kind) => {
    const u = safeUrl(e.watch);
    if (kind === "reads") return u ? { url: u, label: "📖 Open book page", ok: true } : { url: `https://openlibrary.org/search?q=${enc(t)}`, label: "📖 Find this book", ok: false };
    return u ? { url: u, label: "▶ " + (/^(Free on|Rent\/Buy on) /.test(e.platform||"") ? (e.platform.startsWith("Free") ? "Watch free on " : "Rent/buy on ") + e.platform.replace(/^(Free on|Rent\/Buy on) /, "") : "Watch on " + (e.platform || "streaming")), ok: true } : { url: `https://www.justwatch.com/in/search?q=${enc(clean(t))}`, label: "▶ Find where to watch", ok: false };
  };
  const ytWatch = (t, a, e) => e.ytId ? `https://www.youtube.com/watch?v=${esc(e.ytId)}` : `https://www.youtube.com/results?search_query=${enc(t + " " + (a || "") + " official")}`;

  /* ================= bg / scroll ================= */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -4% 0px" });
  const cv = $("#bg"), cx = cv.getContext("2d"); let P = [];
  function resize() { cv.width = innerWidth; cv.height = innerHeight; P = Array.from({ length: Math.min(70, innerWidth / 18) }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, r: Math.random() * 1.6 + .4, v: Math.random() * .35 + .1, h: Math.random() * 60 + 300 })); }
  addEventListener("resize", resize); resize();
  (function loop() { cx.clearRect(0, 0, cv.width, cv.height); P.forEach(p => { p.y -= p.v; if (p.y < -5) { p.y = cv.height + 5; p.x = Math.random() * cv.width; } cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fillStyle = `hsla(${p.h},90%,65%,.5)`; cx.fill(); }); requestAnimationFrame(loop); })();
  addEventListener("pointermove", e => { const s = document.documentElement.style; s.setProperty("--mx", e.clientX + "px"); s.setProperty("--my", e.clientY + "px"); });
  addEventListener("scroll", () => { $("#progress").style.width = (scrollY / Math.max(1, document.body.scrollHeight - innerHeight)) * 100 + "%"; $("#nav").classList.toggle("solid", scrollY > 60); }, { passive: true });
  function confetti() {
    const c = $("#confetti"), x = c.getContext("2d"); c.width = innerWidth; c.height = innerHeight;
    const ps = Array.from({ length: 140 }, () => ({ x: innerWidth / 2, y: innerHeight * .55, vx: (Math.random() - .5) * 16, vy: -Math.random() * 15 - 4, s: Math.random() * 7 + 3, r: Math.random() * 6, h: Math.random() * 360, life: 0 }));
    (function f() { x.clearRect(0, 0, c.width, c.height); let alive = 0; ps.forEach(p => { p.vy += .38; p.x += p.vx; p.y += p.vy; p.r += .2; p.life++; if (p.y < c.height + 20 && p.life < 160) { alive++; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = `hsl(${p.h},90%,62%)`; x.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); x.restore(); } }); if (alive) requestAnimationFrame(f); else x.clearRect(0, 0, c.width, c.height); })();
  }

  /* ================= cards ================= */
  const posterHTML = (t, e) => (e.poster ? `<img src="${esc(safeUrl(e.poster))}" alt="${esc(t)}" referrerpolicy="no-referrer" decoding="async">` : "") + `<div class="ph" data-i="${esc(t[0])}"><b>${esc(t)}</b></div>`;
  function bindPoster(el) { const img = $("img", el); if (!img) return; const ph = $(".ph", el); img.onload = () => ph && (ph.style.opacity = 0); img.onerror = () => img.remove(); }
  const descOf = (it, e) => it[1] || short(e.overview);
  const bdg = p => `<span class="bdg" style="--b:${brand(p)}">${esc(p.replace(/^Free on /, "Free · ").replace(/^Rent\/Buy on /, "Rent · "))}</span>`;

  function item(it, cat, i, kind) {
    const [t] = it, fl = it[3] || {}, wrap = document.createElement("div"); wrap.className = "item"; wrap.dataset.title = t;
    wrap.innerHTML = `<div class="card skeleton" tabindex="0" role="button" aria-label="${esc(t)}" style="--ac:${cat.accent};transition-delay:${(i % 8) * 50}ms;${grad(t)}"><div class="ph" data-i="${esc(t[0])}"><b>${esc(t)}</b></div><div class="ov"><strong>${esc(t)}</strong><p></p><em>Where to watch ›</em></div>${fl.custom || fl.cloud ? `<span class="new">${fl.cloud ? "COMMUNITY" : "MINE"}</span>` : ""}${fl.custom || (fl.cloud && Cloud.isAdmin()) ? `<button class="del" title="Remove" aria-label="Remove">✕</button>` : ""}</div><div class="cap"><b>${esc(t)}</b><small></small></div>`;
    const el = $(".card", wrap), cap = $(".cap small", wrap), ovp = $(".ov p", wrap); ovp.textContent = descOf(it, {}); io.observe(el);
    const paint = e => {
      el.classList.remove("skeleton"); ovp.textContent = descOf(it, e);
      if (e.poster && !$("img", el)) { el.insertAdjacentHTML("afterbegin", `<img src="${esc(thumb(e.poster))}" alt="${esc(t)}" referrerpolicy="no-referrer" decoding="async" loading="lazy">`); bindPoster(el); }
      if (e.platform && kind !== "reads" && !$(".bdg", el)) el.insertAdjacentHTML("beforeend", bdg(e.platform));
      cap.textContent = [e.year, kind === "reads" ? e.artist : ""].filter(Boolean).join(" · ");
    };
    hydrate(t, kind, it[2] || "", paint);
    el.onmousemove = ev => { const r = el.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width - .5, y = (ev.clientY - r.top) / r.height - .5; el.style.transform = `perspective(700px) rotateY(${x * 12}deg) rotateX(${-y * 12}deg) scale(1.05)`; };
    el.onmouseleave = () => el.style.transform = "";
    el.onclick = ev => { if (ev.target.closest(".del")) return removeItem(it, kind); openModal(it, kind); };
    el.onkeydown = ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); openModal(it, kind); } };
    return wrap;
  }

  function openModal(it, kind) {
    const t = it[0], fl = it[3] || {};
    const draw = e => {
      const w = watch(t, e, kind), d = it[1], ov = e.overview || "", more = (e.platforms || []).slice(1).filter(p => safeUrl(p.u));
      $("#modalBody").innerHTML = `<div class="mb"><div class="poster card in" style="cursor:default;border-radius:0;${grad(t)}">${posterHTML(t, e)}</div>
      <div class="info"><h3>${esc(t)}</h3><div class="meta">${esc([KINDS[kind], e.year, e.platform || (e.network ? "Originally on " + e.network : ""), e.artist].filter(Boolean).join(" · "))}</div>
      ${d ? `<p>${esc(d)}</p>` : ""}${ov.length > 40 && ov !== d ? `<p class="wp">${esc(ov.slice(0, 420))}${ov.length > 420 ? "…" : ""}</p>` : ""}
      ${fl.by ? `<span class="by">✨ Suggested by ${esc(fl.by)}</span>` : ""}
      <div class="btns"><a class="btn main" target="_blank" rel="noopener" href="${esc(w.url)}">${esc(w.label)}</a>${kind !== "reads" ? `<a class="txt" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${enc(clean(t) + " official trailer")}">Watch trailer</a>` : ""}</div>
      ${more.length ? `<div class="also"><small>Also available on</small><div>${more.map(p => `<a target="_blank" rel="noopener" href="${esc(safeUrl(p.u))}">${esc(p.n)}${p.t === "rent" ? " · rent" : p.t === "free" ? " · free" : ""}</a>`).join("")}</div></div>` : ""}
      ${w.ok ? "" : `<small class="mut">Exact link not available yet — it appears after the next data refresh.</small>`}</div></div>`;
      bindPoster($(".poster"));
    };
    draw(info(t, kind)); $("#modal").hidden = false; hydrate(t, kind, it[2] || "", draw);
  }
  const closeModal = () => $("#modal").hidden = true;
  $("#closeModal").onclick = closeModal; $("#modal").onclick = ev => { if (ev.target.id === "modal") closeModal(); };
  addEventListener("keydown", ev => { if (ev.key === "Escape") { closeModal(); closeAdd(); } });

  /* ================= songs & player ================= */
  const audio = $("#audio"), yt = $("#ytbox");
  function playSong(t, a) {
    const e = info(t, "songs"); $("#player").hidden = false; $("#pTitle").textContent = t; $("#pArtist").textContent = e.artist || a || "";
    document.querySelectorAll(".song").forEach(s => s.classList.toggle("playing", s.dataset.t === t));
    audio.pause(); yt.innerHTML = ""; yt.classList.remove("on"); audio.classList.remove("off");
    const useYT = () => { if (e.ytId && /^[\w-]{6,15}$/.test(e.ytId)) { audio.classList.add("off"); yt.classList.add("on"); yt.innerHTML = `<iframe src="https://www.youtube.com/embed/${e.ytId}?autoplay=1&rel=0" allow="autoplay; encrypted-media" allowfullscreen></iframe>`; return true; } return false; };
    const usePreview = () => { if (safeUrl(e.preview)) { audio.src = safeUrl(e.preview); audio.play().catch(() => {}); $("#pArtist").textContent = (e.artist || a || "") + " · 30s preview"; } else { audio.classList.add("off"); toast("No audio found — use the YouTube button on the song"); } };
    if (useYT()) return;
    audio.onerror = () => { audio.onerror = null; usePreview(); };
    audio.src = `assets/audio/${slug(t)}.mp3`; audio.play().catch(() => {}); // your own mp3 wins if present
  }
  $("#pClose").onclick = () => { audio.pause(); yt.innerHTML = ""; $("#player").hidden = true; };

  function songRow(it, cat, i) {
    const [t, a] = it, fl = it[3] || {}, el = document.createElement("div"); el.className = "song"; el.dataset.t = t; el.style.transitionDelay = (i % 10) * 40 + "ms";
    el.innerHTML = `<div class="cover" style="${grad(t)}">♪</div><div class="t"><b>${esc(t)}</b><small>${esc(a || "—")}</small></div><span class="links"><a target="_blank" rel="noopener" data-yt>YouTube</a><a target="_blank" rel="noopener" data-mp3 hidden>30s MP3</a></span>${fl.custom || (fl.cloud && Cloud.isAdmin()) ? `<button class="del static" title="Remove">✕</button>` : ""}<button class="play" aria-label="Play ${esc(t)}">▶</button>`;
    const link = $("[data-yt]", el); link.href = ytWatch(t, a, info(t, "songs"));
    hydrate(t, "songs", a, e => { const cv = safeUrl(e.cover || e.poster); if (cv) $(".cover", el).innerHTML = `<img src="${esc(cv)}" alt="" loading="lazy">`; if (e.artist) $("small", el).textContent = e.artist; link.href = ytWatch(t, e.artist || a, e); if (safeUrl(e.preview)) { const m = $("[data-mp3]", el); m.hidden = false; m.href = safeUrl(e.preview); } });
    el.onclick = ev => { if (ev.target.closest(".del")) return removeItem(it, "songs"); if (!ev.target.closest(".links")) playSong(t, a); };
    io.observe(el); return el;
  }

  /* ================= render ================= */
  function renderJump() {
    const secs = [...document.querySelectorAll(".section")]; $("#jump").hidden = secs.length < 2;
    $("#jump").innerHTML = secs.map(s => `<button data-c="${esc(s.dataset.cat)}">${esc(s.dataset.emoji)} ${esc(s.dataset.cat)}</button>`).join("");
    $("#jump").onclick = ev => { const b = ev.target.closest("button"); if (!b) return; [...document.querySelectorAll(".section")].find(s => s.dataset.cat === b.dataset.c)?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  }
  function render() {
    app.innerHTML = ""; app.style.animation = "none"; void app.offsetWidth; app.style.animation = ""; const Q = q.toLowerCase(); let shown = 0;
    D[tab].forEach(cat => {
      const items = cat.items.filter(it => (it[0] + " " + (it[2] || "")).toLowerCase().includes(Q)); if (!items.length) return; shown++;
      const sec = document.createElement("div"); sec.className = "section"; sec.dataset.cat = cat.name; sec.dataset.emoji = cat.emoji; sec.style.setProperty("--ac", cat.accent);
      if (tab === "songs") {
        sec.innerHTML = `<div class="sec-h"><h2>${esc(cat.emoji)} ${esc(cat.name)}</h2><span>${items.length} tracks · press play for the full song</span></div><div class="songs"></div>`;
        items.forEach((it, i) => $(".songs", sec).append(songRow(it, cat, i)));
      } else {
        sec.innerHTML = `<div class="sec-h"><h2>${esc(cat.emoji)} ${esc(cat.name)}</h2><span>${items.length} ${tab === "reads" ? "books" : "titles"}</span></div><button class="arr l" aria-label="Scroll left">‹</button><button class="arr r" aria-label="Scroll right">›</button><div class="row"></div>`;
        const row = $(".row", sec); items.forEach((it, i) => row.append(item(it, cat, i, tab)));
        $(".arr.l", sec).onclick = () => row.scrollBy({ left: -row.clientWidth * .8, behavior: "smooth" });
        $(".arr.r", sec).onclick = () => row.scrollBy({ left: row.clientWidth * .8, behavior: "smooth" });
      }
      app.append(sec);
    });
    if (!shown) app.innerHTML = `<div class="empty"><h2>Nothing here yet</h2><p>${q ? "No match for “" + esc(q) + "”." : "Use ＋ Add to put something here."}</p></div>`;
    renderJump(); stats();
  }
  document.querySelectorAll(".tab").forEach(b => b.onclick = () => { document.querySelectorAll(".tab").forEach(x => x.classList.toggle("active", x === b)); tab = b.dataset.tab; render(); });
  $("#search").oninput = ev => { q = ev.target.value; render(); };
  function removeItem(it, kind) {
    const t = it[0], fl = it[3] || {}; if (!confirm(`Remove "${t}" from the list?`)) return;
    if (fl.cloud && !fl.id) return toast("Reload the page once, then you can remove it");
    if (fl.cloud) Cloud.adminDelete(fl.id).then(() => { toast("Removed"); }).catch(e => toast("Couldn't remove: " + String(e.message).slice(0, 80)));
    else { custom = custom.filter(c => !(c.kind === kind && norm(c.title) === norm(t))); saveLocal(); }
    D[kind].forEach(cat => cat.items = cat.items.filter(i => i !== it)); D[kind] = D[kind].filter(c => !c.custom || c.items.length); render();
  }

  /* ================= SMART ADD (suggest → preview → approval) ================= */
  const addM = document.createElement("div"); addM.className = "modal"; addM.id = "addModal"; addM.hidden = true; document.body.append(addM);
  const A = id => $("#" + id); const NEWC = "__new__";
  let aKind = "movies", aFound = null, aCat = null, aSeq = 0, aTimer, aSug = [], aSugI = -1, aPicked = null;
  const mode = () => Cloud.enabled ? (Cloud.isAdmin() ? "admin" : "friend") : "local";
  const closeAdd = () => { addM.hidden = true; };
  function buildAdd() {
    const m = mode();
    addM.innerHTML = `<div class="modal-card add"><button class="close" id="addClose" aria-label="Close">✕</button><div class="in" id="addBody">
      <h3>＋ Add to ShubhList</h3>
      <p class="lead">${m === "friend" ? "Suggest something for Shubham's list — he'll review it before it goes live." : m === "admin" ? "You're logged in as owner — additions publish instantly for everyone." : "Approval isn't set up yet, so additions are saved on this device only."}</p>
      <div class="tiles" id="aKind">${Object.entries(KINDS).map(([k, v]) => `<button data-k="${k}" class="${k === aKind ? "on" : ""}"><span>${ICON[k]}</span>${v}</button>`).join("")}</div>
      <label class="f">Title<input class="f" id="aTitle" placeholder="Start typing a title…" autocomplete="off" maxlength="120"><div class="sug" id="aSug" hidden></div></label>
      <label class="f" id="aSubL">Artist (optional)<input class="f" id="aSub" maxlength="120"></label>
      <div id="aPrev"></div>
      <label class="f">Genre / list</label><div class="gchips" id="aCats"></div>
      <div class="newg" id="aNewG" hidden><input class="f" id="aNew" placeholder="New genre name" maxlength="60"><input class="f" id="aEmoji" value="✨" maxlength="2" style="text-align:center"></div>
      <label class="f">Why you love it (optional)<input class="f" id="aNote" maxlength="300" placeholder="one line"></label>
      ${m === "friend" ? `<label class="f">Your name (optional)<input class="f" id="aBy" maxlength="60" placeholder="so Shubham knows who suggested it"></label>` : ""}
      <input class="hp" id="aHp" tabindex="-1" autocomplete="off" aria-hidden="true">
      <button class="btn main go" id="aSave" disabled>${m === "friend" ? "Send for approval →" : m === "admin" ? "Publish now ✓" : "Add to my list"}</button>
      <div class="tiny"><span>${m === "local" ? `<a id="aExport">Export</a> · <label>Import<input type="file" id="aImport" accept=".json" hidden></label>` : "&nbsp;"}</span><span>Posters, summary &amp; links are found automatically</span></div>
    </div></div>`;
    A("addClose").onclick = closeAdd; A("aKind").onclick = ev => { const b = ev.target.closest("button"); if (!b) return; aKind = b.dataset.k; aPicked = null; aFound = null; aCat = null; A("aTitle").value = ""; A("aSub").value = ""; A("aPrev").innerHTML = ""; A("aSave").disabled = true; document.querySelectorAll("#aKind button").forEach(x => x.classList.toggle("on", x === b)); fillCats(); hideSug(); };
    A("aTitle").oninput = () => { aPicked = null; A("aSave").disabled = !A("aTitle").value.trim(); clearTimeout(aTimer); aTimer = setTimeout(showSug, 280); };
    A("aTitle").onkeydown = ev => { const L = [...document.querySelectorAll("#aSug button[data-i]")]; if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); aSugI = (aSugI + (ev.key === "ArrowDown" ? 1 : -1) + L.length) % (L.length || 1); L.forEach((b, i) => b.classList.toggle("on", i === aSugI)); } else if (ev.key === "Enter") { ev.preventDefault(); if (aSugI >= 0 && L[aSugI]) L[aSugI].click(); else { hideSug(); preview(); } } };
    A("aTitle").onblur = () => setTimeout(() => { if (!A("aTitle")) return; hideSug(); if (!aFound && A("aTitle").value.trim()) preview(); }, 180);
    A("aSub").oninput = () => { clearTimeout(aTimer); aTimer = setTimeout(preview, 600); };
    A("aSave").onclick = submit;
    if (m === "local") { A("aExport").onclick = exportLocal; A("aImport").onchange = importLocal; }
    fillCats();
  }
  function fillCats() {
    A("aSubL").hidden = !(aKind === "songs" || aKind === "reads"); A("aSubL").firstChild.textContent = aKind === "reads" ? "Author (optional)" : "Artist (optional)";
    const cats = D[aKind].map(c => c.name); if (!aCat || (aCat !== NEWC && !cats.includes(aCat))) aCat = (tab === aKind && document.querySelector(".section")?.dataset.cat) || cats[0];
    A("aCats").innerHTML = cats.map(c => `<button data-c="${esc(c)}" class="${c === aCat ? "on" : ""}">${esc(c)}</button>`).join("") + `<button data-c="${NEWC}" class="${aCat === NEWC ? "on" : ""}">＋ New genre</button>`;
    A("aNewG").hidden = aCat !== NEWC;
    A("aCats").onclick = ev => { const b = ev.target.closest("button"); if (!b) return; aCat = b.dataset.c; document.querySelectorAll("#aCats button").forEach(x => x.classList.toggle("on", x === b)); A("aNewG").hidden = aCat !== NEWC; if (aCat === NEWC) A("aNew").focus(); };
  }
  const hideSug = () => { const b = A("aSug"); if (b) b.hidden = true; aSugI = -1; };
  async function showSug() {
    const text = A("aTitle").value.trim(), kind = aKind; if (text.length < 2) return hideSug();
    const box = A("aSug"); box.hidden = false; box.innerHTML = `<div class="none">🔎 Searching…</div>`;
    const r = await suggest(kind, text); if (!A("aTitle") || kind !== aKind || A("aTitle").value.trim() !== text) return; aSug = r;
    box.innerHTML = r.length ? r.map((x, i) => `<button type="button" data-i="${i}">${x.poster ? `<img src="${esc(safeUrl(x.poster))}" alt="" loading="lazy">` : "<i></i>"}<span>${esc(x.title)}<small>${esc([x.year, x.sub].filter(Boolean).join(" · "))}</small></span></button>`).join("") : `<div class="none">No suggestions — you can still add “${esc(text)}” as typed.</div>`;
    box.onmousedown = ev => ev.preventDefault();
    box.onclick = ev => { const b = ev.target.closest("button[data-i]"); if (!b) return; const x = aSug[+b.dataset.i]; A("aTitle").value = x.title; if (x.sub && (aKind === "songs" || aKind === "reads")) A("aSub").value = x.sub; aPicked = x; hideSug(); A("aSave").disabled = false; preview(); };
  }
  async function preview() {
    const t = A("aTitle").value.trim(), seq = ++aSeq; aFound = null; if (!t) return A("aPrev").innerHTML = "";
    A("aPrev").innerHTML = `<div class="pv"><div class="pi">🔎</div><div><h4>${esc(t)}</h4><p>Finding poster, summary &amp; where to watch…</p></div></div>`;
    const e = await lookup(t, aKind, A("aSub").value.trim()).catch(() => ({})); if (seq !== aSeq || !A("aPrev")) return;
    if (aPicked && !e.poster && aPicked.poster) e.poster = aPicked.poster; aFound = e;
    const img = safeUrl(e.poster || e.cover), w = watch(t, e, aKind);
    A("aPrev").innerHTML = (img || e.overview) ? `<div class="pv">${img ? `<img class="pi" src="${esc(img)}" alt="">` : `<div class="pi">no poster</div>`}<div><h4>${esc(t)}</h4><div class="tg">${[e.year, e.artist, e.platform].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join("")}${e.watch ? `<span class="ok">✓ link found</span>` : ""}</div><p>${esc(short(e.overview, 200)) || "No summary found — Shubham can add one."}</p></div></div>` : `<div class="pv"><div class="pi">?</div><div><h4>${esc(t)}</h4><p>Couldn't find this online right now. You can still add it — a placeholder and search link will be used.</p></div></div>`;
  }
  function openAdd() { buildAdd(); addM.hidden = false; setTimeout(() => A("aTitle")?.focus(), 50); }
  $("#addBtn").onclick = openAdd; $("#fab").onclick = openAdd; addM.onclick = ev => { if (ev.target === addM) closeAdd(); };

  async function submit() {
    const title = A("aTitle").value.trim(); if (!title) return; const m = mode();
    let cat = aCat, emoji = "✨"; if (cat === NEWC) { cat = A("aNew").value.trim(); emoji = A("aEmoji").value || "✨"; if (!cat) return toast("Give the new genre a name"); }
    if (D[aKind].some(c => c.items.some(i => norm(i[0]) === norm(title)))) return toast(`“${title}” is already on the list 👍`);
    if (A("aHp").value) return done("pending");                                   // honeypot: bots fill hidden fields
    const hist = (() => { try { return JSON.parse(localStorage.getItem("shubhlist.subs") || "[]").filter(x => Date.now() - x < 3600e3); } catch (_) { return []; } })();
    if (m === "friend" && hist.length >= 5) return toast("That's a lot of suggestions — please try again in an hour 🙂");
    const p = { kind: aKind, category: cat, emoji, title, sub: (A("aSub").value || "").trim(), note: A("aNote").value.trim() };
    const btn = A("aSave"); btn.disabled = true; btn.textContent = "Sending…";
    try {
      if (m === "friend") { await Cloud.submit({ ...p, submitted_by: (A("aBy")?.value || "").trim() || null }); try { localStorage.setItem("shubhlist.subs", JSON.stringify([...hist, Date.now()])); } catch (_) {} done("pending"); }
      else if (m === "admin") {
        const meta = {}; for (const k of ["poster", "cover", "year", "overview", "platform", "watch", "platforms", "ytId", "preview", "artist", "network"]) if (aFound?.[k]) meta[k] = aFound[k];
        const rows = await Cloud.adminAdd({ ...p, status: "approved", meta }); cloudMeta[slug(title)] = meta; addItem({ kind: aKind, cat, emoji, title, sub: p.sub, desc: p.note }, { cloud: 1, id: rows && rows[0] && rows[0].id, by: null }); done("published");
      } else {
        const c = { kind: aKind, cat, emoji, title, sub: p.sub, desc: p.note }; custom.push(c); saveLocal(); addItem(c, { custom: 1 }); if (aFound) { cache[ck(title, aKind)] = { ...aFound, done: true }; save(); } done("local");
      }
    } catch (e) { btn.disabled = false; btn.textContent = "Try again"; toast("Couldn't send: " + String(e.message || e).slice(0, 100)); }
  }
  function done(kind) {
    const title = A("aTitle").value.trim(), msg = { pending: `“${esc(title)}” was sent to Shubham for approval. Once he approves it, it'll appear on the list for everyone.`, published: `“${esc(title)}” is live for everyone right now.`, local: `“${esc(title)}” was added on this device.` }[kind];
    A("addBody").innerHTML = `<div class="done"><div class="chk">✓</div><h3>${kind === "pending" ? "Sent for approval!" : "Added!"}</h3><p>${msg}</p><div class="btns"><button class="btn main" id="again">Add another</button><button class="btn" id="dClose">Close</button></div></div>`;
    A("again").onclick = () => { aFound = null; aPicked = null; buildAdd(); A("aTitle").focus(); }; A("dClose").onclick = closeAdd; confetti();
    if (kind !== "pending") { tab = aKind; document.querySelectorAll(".tab").forEach(x => x.classList.toggle("active", x.dataset.tab === tab)); q = ""; $("#search").value = ""; render(); }
  }
  function exportLocal() { const b = new Blob([JSON.stringify({ custom }, null, 2)], { type: "application/json" }), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "shubhlist-custom.json"; a.click(); }
  async function importLocal(ev) { try { const j = JSON.parse(await ev.target.files[0].text()); (j.custom || []).forEach(c => { if (!custom.some(x => x.kind === c.kind && norm(x.title) === norm(c.title))) { custom.push(c); addItem(c, { custom: 1 }); } }); saveLocal(); render(); closeAdd(); toast("Imported"); } catch (_) { toast("That file isn't a valid export"); } }

  /* ================= share ================= */
  $("#shareBtn").onclick = async () => { const data = { title: "ShubhList", text: "Shubham's must-watch films, series & songs", url: location.href.split("#")[0] }; try { if (navigator.share) return await navigator.share(data); await navigator.clipboard.writeText(data.url); toast("Link copied — send it to your friends 🎉"); } catch (_) {} };

  /* ================= featured spotlight ================= */
  const FEAT = [["Inception", "movies"], ["Breaking Bad", "series"], ["Parasite", "movies"], ["Dark", "series"], ["Interstellar", "movies"], ["Peaky Blinders", "series"], ["The Shawshank Redemption", "movies"], ["Shutter Island", "movies"]];
  const findItem = (t, kind) => { for (const c of D[kind]) for (const i of c.items) if (i[0] === t) return i; return [t, ""]; };
  let fi = 0, timer; $("#dots").innerHTML = FEAT.map((_, i) => `<i data-i="${i}"></i>`).join("");
  function feature(i) {
    fi = i; const [t, kind] = FEAT[i], it = findItem(t, kind), el = $("#fPoster");
    $("#fTitle").textContent = t; $("#fDesc").textContent = it[1]; $("#fInfo").onclick = () => openModal(it, kind);
    document.querySelectorAll("#dots i").forEach((x, j) => x.classList.toggle("on", j === i));
    const ft = $(".ftext"); ft.style.animation = "none"; void ft.offsetWidth; ft.style.animation = "";
    const paint = e => { if (FEAT[fi][0] !== t) return; el.style.cssText = grad(t); el.innerHTML = posterHTML(t, e); bindPoster(el); if (safeUrl(e.poster)) $("#fbg").style.backgroundImage = `url("${safeUrl(e.poster)}")`; const w = watch(t, e, kind); $("#fWatch").href = w.url; $("#fWatch").textContent = w.label; $("#fMeta").innerHTML = [KINDS[kind], e.year, e.platform].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join(""); };
    paint(info(t, kind)); hydrate(t, kind, "", paint);
  }
  document.querySelectorAll("#dots i").forEach(x => x.onclick = () => { feature(+x.dataset.i); clearInterval(timer); timer = setInterval(() => feature((fi + 1) % FEAT.length), 7000); });
  feature(0); timer = setInterval(() => feature((fi + 1) % FEAT.length), 7000);

  /* ================= stats ================= */
  let counted = false;
  function stats() {
    const n = k => D[k].reduce((a, c) => a + c.items.length, 0), vals = [["movies", "Movies"], ["series", "Series"], ["songs", "Songs"], ["reads", "Reads"]];
    if (counted) { document.querySelectorAll("[data-n]").forEach((el, i) => { el.textContent = n(vals[i][0]); }); return; } counted = true;
    $("#stats").innerHTML = vals.map(([k, l]) => `<div class="stat"><b data-n="${n(k)}">0</b><small>${l}</small></div>`).join("");
    document.querySelectorAll("[data-n]").forEach(el => { const T = +el.dataset.n; let c = 0; if (!T) return; const id = setInterval(() => { el.textContent = ++c; if (c >= T) clearInterval(id); }, 900 / T); });
  }
  $("#yr").textContent = new Date().getFullYear();
  window.__shubhlist = { D, info, lookup, pick, eq };
  render();

  /* ================= approved items from the cloud (refresh in background) ================= */
  if (Cloud.enabled) { const before = JSON.stringify(Cloud.cachedApproved()); Cloud.fetchApproved().then(rows => { if (JSON.stringify(rows) !== before) { applyCloud(rows); render(); } }).catch(() => {}); }
})();
