/* Shared lookup layer (used by the site AND admin.html). Browser-side, keyless.
   Movies : JustWatch (best effort) → iTunes → Wikipedia      Series: JustWatch → TVmaze → iTunes → Wikipedia
   Songs  : iTunes (cover + 30s preview) + YouTube id (Piped)   Books : Open Library                          */
(() => {
  const enc = encodeURIComponent;
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = u => { try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.href : ""; } catch (_) { return ""; } };
  const ALIAS = { "Se7en": "Seven", "Narcos (Marcos?)": "Narcos", "(500) Days of Summer": "500 Days of Summer" };
  const clean = t => ALIAS[t] || t.replace(/\s*\([^)]*[a-zA-Z?][^)]*\)/g, "").replace(/[:：]/g, " ").trim();
  const norm = s => (s || "").toLowerCase().replace(/&/g, "and").replace(/[’']/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\b(the|a|an)\b/g, " ").replace(/\s+/g, " ").trim();
  const eq = (want, got) => { const g = norm((got || "").replace(/\s*\((?:\d{4}\s*)?(?:film|movie|tv series|television series)\)/i, "")); return g === norm(want) || g === norm(clean(want)); };
  const pick = (list, want, name, ok = () => true) => { const L = list.filter(ok); return L.find(x => eq(want, name(x))) || L.find(x => { const a = norm(clean(want)), b = norm(name(x)); return b.startsWith(a + " ") && !/^\d/.test(b.slice(a.length + 1)); }); };
  const short = (s, n = 170) => { s = (s || "").replace(/\s+/g, " ").trim(); if (s.length <= n) return s; const cut = s.slice(0, n), i = cut.lastIndexOf(". "); return i > 60 ? cut.slice(0, i + 1) : cut.replace(/\s+\S*$/, "") + "…"; };
  const PREFERRED = ["netflix", "prime video", "amazon", "hotstar", "jio", "disney", "sony", "zee5", "apple tv", "lionsgate", "mx player", "youtube", "discovery", "hbo"];

  function jsonp(url, ms = 9000) {
    return new Promise(res => {
      const cb = "__j" + Math.random().toString(36).slice(2), s = document.createElement("script");
      const done = v => { delete window[cb]; s.remove(); res(v); };
      window[cb] = r => done(r); s.onerror = () => done(null); setTimeout(() => window[cb] && done(null), ms);
      s.src = url + (url.includes("?") ? "&" : "?") + "callback=" + cb; document.head.append(s);
    });
  }
  const getJSON = async (url, ms = 9000, opt) => { const c = new AbortController(), id = setTimeout(() => c.abort(), ms); try { return await (await fetch(url, { ...opt, signal: c.signal })).json(); } finally { clearTimeout(id); } };
  const art = u => (u || "").replace(/\/\d+x\d+(bb)?\./, "/400x600bb.");

  const SRC = {
    async tvmaze(t) {
      const r = await getJSON("https://api.tvmaze.com/search/shows?q=" + enc(clean(t)));
      const s = pick(r, t, x => x.show.name, x => x.show.image)?.show || pick(r, t, x => x.show.name)?.show; if (!s) return {};
      return { poster: s.image && (s.image.original || s.image.medium).replace("http:", "https:"), year: (s.premiered || "").slice(0, 4), overview: (s.summary || "").replace(/<[^>]+>/g, ""), network: s.webChannel?.name || s.network?.name };
    },
    async itunesVideo(t, kind) {
      const media = kind === "series" ? "tvShow&entity=tvSeason" : "movie&entity=movie";
      const r = await jsonp(`https://itunes.apple.com/search?country=US&limit=10&media=${media}&term=${enc(clean(t))}`);
      const h = pick(r?.results || [], t, x => x.trackName || x.artistName || x.collectionName || "", x => x.artworkUrl100); if (!h) return {};
      return { poster: art(h.artworkUrl100), year: (h.releaseDate || "").slice(0, 4), overview: h.longDescription || h.shortDescription || "" };
    },
    async wiki(t, kind) {
      const hint = kind === "series" ? "television series" : "film";
      const r = await getJSON("https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=5&prop=pageimages|extracts&piprop=thumbnail&pithumbsize=500&exintro=1&explaintext=1&exsentences=3&exlimit=5&gsrsearch=" + enc(clean(t) + " " + hint));
      const p = pick(Object.values(r.query?.pages || {}).sort((a, b) => a.index - b.index), t, x => x.title); if (!p) return {};
      const portrait = p.thumbnail && p.thumbnail.height >= p.thumbnail.width * 1.2;
      return { poster: portrait ? p.thumbnail.source : undefined, overview: p.extract || "" };
    },
    async justwatch(t, kind) { // best effort — only works if JustWatch allows the visitor's origin; silently skipped otherwise
      const query = "query S($f: TitleFilter!, $c: Country!, $l: Language!) { popularTitles(country: $c, filter: $f, first: 6, sortBy: POPULAR, sortRandomSeed: 0) { edges { node { objectType content(country: $c, language: $l) { title fullPath posterUrl originalReleaseYear } offers(country: $c, platform: WEB) { monetizationType standardWebURL package { clearName } } } } } }";
      const r = await getJSON("https://apis.justwatch.com/graphql", 7000, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables: { f: { searchQuery: clean(t) }, c: "IN", l: "en" } }) });
      const want = kind === "series" ? "SHOW" : "MOVIE";
      const n = pick((r.data?.popularTitles?.edges || []).map(e => e.node), t, x => x.content.title, x => x.objectType === want); if (!n) return {};
      const out = { year: n.content.originalReleaseYear };
      if (n.content.posterUrl) out.poster = "https://images.justwatch.com" + n.content.posterUrl.replace("{profile}", "s592").replace("{format}", "jpg");
      const tier = m => /^FLATRATE/.test(m) ? 0 : /FREE|ADS/.test(m) ? 1 : 2, rank = nm => { const i = PREFERRED.findIndex(k => nm.toLowerCase().includes(k)); return i < 0 ? 50 : i; }, seen = new Set(), plats = [];
      for (const o of (n.offers || []).filter(o => o.standardWebURL).sort((a, b) => tier(a.monetizationType) - tier(b.monetizationType) || rank(a.package.clearName) - rank(b.package.clearName))) { if (seen.has(o.package.clearName)) continue; seen.add(o.package.clearName); plats.push({ n: o.package.clearName, u: o.standardWebURL, t: ["sub", "free", "rent"][tier(o.monetizationType)] }); }
      if (plats.length) { out.platforms = plats.slice(0, 6); const l = plats[0]; out.platform = l.t === "sub" ? l.n : (l.t === "free" ? "Free on " : "Rent/Buy on ") + l.n; out.watch = l.u; } else out.watch = "https://www.justwatch.com" + n.content.fullPath;
      return out;
    },
    async song(t, artist) {
      const r = await jsonp(`https://itunes.apple.com/search?media=music&entity=song&limit=5&country=IN&term=${enc((clean(t) + " " + (artist || "")).trim())}`);
      const x = pick(r?.results || [], t, y => y.trackName || "") || (r?.results || [])[0]; return x ? { preview: x.previewUrl, cover: (x.artworkUrl100 || "").replace("100x100", "400x400"), artist: x.artistName, year: (x.releaseDate || "").slice(0, 4), overview: [x.collectionName, x.primaryGenreName].filter(Boolean).join(" · ") } : {};
    },
    async yt(t, artist) { // community Piped mirrors; may be down → the YouTube button then falls back to a search link
      for (const host of ["https://pipedapi.kavin.rocks", "https://pipedapi.adminforge.de"]) {
        try { const r = await getJSON(`${host}/search?filter=videos&q=${enc(t + " " + (artist || "") + " official audio")}`, 5000); const v = r.items?.find(i => i.url); if (v) return { ytId: v.url.split("v=")[1] }; } catch (_) {}
      } return {};
    },
    async book(t, author) {
      const r = await getJSON(`https://openlibrary.org/search.json?limit=5&fields=key,title,author_name,cover_i,first_publish_year&q=${enc(clean(t) + (author ? " " + author : ""))}`);
      const b = pick(r.docs || [], t, x => x.title) || (r.docs || [])[0]; if (!b) return {};
      let overview = ""; try { const w = await getJSON("https://openlibrary.org" + b.key + ".json"); overview = typeof w.description === "string" ? w.description : w.description?.value || ""; } catch (_) {}
      return { poster: b.cover_i ? `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg` : undefined, year: b.first_publish_year, artist: (b.author_name || [])[0], overview: overview.split("\n")[0], watch: "https://openlibrary.org" + b.key, platform: "Open Library" };
    }
  };
  const settle = p => p.catch(() => ({}));
  const merge = (...rs) => Object.assign({}, ...rs.reverse().map(r => Object.fromEntries(Object.entries(r || {}).filter(([, v]) => v && (!Array.isArray(v) || v.length)))));

  async function lookup(t, kind, sub) {
    if (kind === "songs") { const [a, b] = await Promise.all([settle(SRC.song(t, sub)), settle(SRC.yt(t, sub))]); return merge(a, b); }
    if (kind === "reads") return merge(await settle(SRC.book(t, sub)));
    const jw = settle(SRC.justwatch(t, kind));
    const chain = kind === "series" ? [SRC.tvmaze, SRC.itunesVideo, SRC.wiki] : [SRC.itunesVideo, SRC.wiki];
    let acc = {}; for (const f of chain) { acc = merge(acc, await settle(f(t, kind))); if (acc.poster && acc.overview) break; }
    const j = await jw; return merge(j, acc, { poster: j.poster || acc.poster, year: j.year || acc.year });
  }

  // ---- title suggestions while typing (so people pick the exact film/show/song/book) ----
  async function suggest(kind, text) {
    text = (text || "").trim(); if (text.length < 2) return [];
    try {
      if (kind === "series") { const r = await getJSON("https://api.tvmaze.com/search/shows?q=" + enc(text)); return r.slice(0, 6).map(x => ({ title: x.show.name, year: (x.show.premiered || "").slice(0, 4), sub: x.show.network?.name || x.show.webChannel?.name || "", poster: x.show.image && x.show.image.medium.replace("http:", "https:") })); }
      if (kind === "movies") { const r = await jsonp(`https://itunes.apple.com/search?country=US&limit=6&media=movie&entity=movie&term=${enc(text)}`); return (r?.results || []).map(x => ({ title: x.trackName, year: (x.releaseDate || "").slice(0, 4), sub: x.artistName || "", poster: art(x.artworkUrl100) })); }
      if (kind === "songs") { const r = await jsonp(`https://itunes.apple.com/search?country=IN&limit=6&media=music&entity=song&term=${enc(text)}`); return (r?.results || []).map(x => ({ title: x.trackName, year: (x.releaseDate || "").slice(0, 4), sub: x.artistName, poster: (x.artworkUrl100 || "").replace("100x100", "200x200") })); }
      if (kind === "reads") { const r = await getJSON(`https://openlibrary.org/search.json?limit=6&fields=title,author_name,cover_i,first_publish_year&q=${enc(text)}`); return (r.docs || []).map(x => ({ title: x.title, year: x.first_publish_year, sub: (x.author_name || [])[0] || "", poster: x.cover_i ? `https://covers.openlibrary.org/b/id/${x.cover_i}-M.jpg` : "" })); }
    } catch (_) {} return [];
  }

  window.SL = { enc, slug, esc, safeUrl, clean, norm, eq, pick, short, lookup, suggest, SRC, merge, PREFERRED };
})();
