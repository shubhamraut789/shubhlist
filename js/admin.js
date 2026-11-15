(() => {
  const $ = (s, r = document) => r.querySelector(s), { esc, safeUrl, lookup, slug } = SL; let status = "pending";
  const toast = m => { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 3000); };
  const KIND = { movies: "Movie", series: "Series", songs: "Song", reads: "Book" };
  const show = id => ["login", "nocfg", "dash"].forEach(x => $("#" + x).hidden = x !== id);

  async function start() {
    if (!Cloud.enabled) return show("nocfg");
    if (await Cloud.token()) { show("dash"); $("#logout").hidden = false; load(); } else { show("login"); $("#logout").hidden = true; }
  }
  $("#doLogin").onclick = async () => { $("#lerr").textContent = ""; try { await Cloud.login($("#email").value.trim(), $("#pw").value); start(); } catch (e) { $("#lerr").textContent = e.message; } };
  $("#pw").addEventListener("keydown", e => { if (e.key === "Enter") $("#doLogin").click(); });
  $("#logout").onclick = () => { Cloud.logout(); start(); };
  $("#tabs").onclick = e => { const b = e.target.closest("button"); if (!b) return; status = b.dataset.s; document.querySelectorAll("#tabs button").forEach(x => x.classList.toggle("on", x === b)); load(); };

  async function load() {
    const box = $("#list"); box.innerHTML = `<p class="empty">Loading…</p>`;
    let rows = []; try { rows = await Cloud.adminList(status); } catch (e) { box.innerHTML = `<p class="empty">Couldn't load (${esc(e.message).slice(0, 120)}). Log in again?</p>`; return; }
    if (status === "pending") $("#cPending").textContent = rows.length;
    if (!rows.length) { box.innerHTML = `<p class="empty">${status === "pending" ? "🎉 Nothing waiting for approval." : "Nothing here."}</p>`; return; }
    box.innerHTML = ""; rows.forEach(r => box.append(card(r)));
  }

  function card(r) {
    const el = document.createElement("div"), m = r.meta || {}; el.className = "req";
    el.innerHTML = `<div class="pc">${m.poster || m.cover ? `<img src="${esc(safeUrl(m.poster || m.cover))}" alt="">` : "🔎 looking up…"}</div>
    <div><h3>${esc(r.title)}</h3><div class="meta"><span class="tag">${KIND[r.kind]}</span>${esc(r.category)} ${r.submitted_by ? "· suggested by " + esc(r.submitted_by) : ""} · ${new Date(r.created_at).toLocaleDateString()}</div>
    ${r.note ? `<p class="sum">“${esc(r.note)}”</p>` : ""}<p class="sum" data-sum>${esc((m.overview || "").slice(0, 220))}</p>
    <div class="row-edit">
      <label>Title<input data-f="title" value="${esc(r.title)}"></label><label>Genre / list<input data-f="category" value="${esc(r.category)}"></label>
      <label>Poster URL<input data-f="poster" value="${esc(m.poster || m.cover || "")}"></label><label>Platform name<input data-f="platform" value="${esc(m.platform || "")}" placeholder="Netflix"></label>
      <label class="full">Watch / listen link<input data-f="watch" value="${esc(m.watch || "")}" placeholder="https://…"></label>
      ${r.kind === "songs" ? `<label class="full">YouTube video id<input data-f="ytId" value="${esc(m.ytId || "")}" placeholder="dQw4w9WgXcQ"></label>` : ""}
    </div>
    <div class="acts">${status !== "approved" ? `<button class="btn ok" data-a="ok">✓ Approve & publish</button>` : ""}<button class="btn" data-a="look">↻ Re-fetch</button>${status !== "rejected" ? `<button class="btn no" data-a="no">Reject</button>` : ""}<button class="btn no" data-a="del">Delete</button></div></div>`;
    const f = k => $(`[data-f="${k}"]`, el);
    let found = { ...m };
    const fill = e => { found = { ...found, ...e }; if (e.poster || e.cover) { $(".pc", el).innerHTML = `<img src="${esc(safeUrl(e.poster || e.cover))}" alt="">`; if (!f("poster").value) f("poster").value = e.poster || e.cover; } else if (!found.poster) $(".pc", el).textContent = "No poster found — paste a URL"; if (e.overview) $("[data-sum]", el).textContent = e.overview.slice(0, 220); if (e.platform && !f("platform").value) f("platform").value = e.platform; if (e.watch && !f("watch").value) f("watch").value = e.watch; if (e.ytId && f("ytId") && !f("ytId").value) f("ytId").value = e.ytId; };
    const doLookup = async () => { $(".pc", el).textContent = "🔎 looking up…"; fill(await lookup(f("title").value, r.kind, r.sub || "").catch(() => ({}))); };
    if (status === "pending" && !(m.poster || m.cover)) doLookup();
    el.onclick = async ev => {
      const b = ev.target.closest("[data-a]"); if (!b) return; const a = b.dataset.a;
      try {
        if (a === "look") { ["poster", "platform", "watch"].forEach(k => f(k).value = ""); found = {}; return doLookup(); }
        if (a === "ok") {
          const meta = { ...found, poster: safeUrl(f("poster").value), platform: f("platform").value.trim(), watch: safeUrl(f("watch").value) }; if (f("ytId")) meta.ytId = f("ytId").value.trim();
          if (meta.poster && r.kind === "songs") meta.cover = meta.poster;
          await Cloud.adminUpdate(r.id, { status: "approved", title: f("title").value.trim(), category: f("category").value.trim(), meta }); toast("Approved — it's live ✔");
        }
        if (a === "no") { await Cloud.adminUpdate(r.id, { status: "rejected" }); toast("Rejected"); }
        if (a === "del") { if (!confirm("Delete permanently?")) return; await Cloud.adminDelete(r.id); toast("Deleted"); }
        el.remove(); const n = document.querySelectorAll(".req").length; if (status === "pending") $("#cPending").textContent = n; if (!n) load();
      } catch (e) { toast("Failed: " + String(e.message).slice(0, 90)); }
    };
    return el;
  }
  start();
})();
