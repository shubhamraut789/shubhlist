#!/usr/bin/env python3
"""
ShubhList data baker — NO API keys, standard library only.

Collects for every title:
  * poster, year           (JustWatch, then iTunes / TVmaze as fallback)
  * the ONE best streaming platform in India + direct link (JustWatch, country IN)
  * song: YouTube video id (full song), 30-sec official preview + cover (iTunes)
  * books: cover, author, summary, page (Open Library)
  * also reads custom.json (exported from the site's ＋ Add → Export) if present

Run:   python scripts/bake.py        (Python 3.8+)
Out:   js/enriched.js  → loaded automatically by index.html
Re-run any time (e.g. after editing js/data.js). Takes ~3-5 minutes.
"""
import json, os, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

for _st in (sys.stdout, sys.stderr):          # Windows consoles default to cp1252; keep ✓ ♪ 📖 printable
    try: _st.reconfigure(encoding="utf-8", errors="replace")
    except Exception: pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36", "Accept-Language": "en-IN,en;q=0.9"}
COUNTRY = "IN"

def slug(s): return re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", s.lower()))
def norm(s): return re.sub(r"\s+", " ", re.sub(r"\b(the|a|an)\b", " ", re.sub(r"[^a-z0-9 ]", " ", s.lower().replace("&", "and")))).strip()
ALIAS = {"Se7en": "Seven", "Narcos (Marcos?)": "Narcos", "(500) Days of Summer": "500 Days of Summer"}
def clean(t): return ALIAS.get(t) or re.sub(r"\s*\([^)]*[a-zA-Z?][^)]*\)", "", t).replace(":", " ").strip()
def eq(want, got):
    g = norm(re.sub(r"\s*\((?:\d{4}\s*)?(?:film|movie|tv series|television series)\)", "", got, flags=re.I)); return g in (norm(want), norm(clean(want)))
def pick(items, want, name, ok=lambda x: True):
    L = [x for x in items if ok(x)]
    for x in L:
        if eq(want, name(x)): return x
    a = norm(clean(want))
    for x in L:
        b = norm(name(x))
        if b.startswith(a + " ") and not b[len(a) + 1:][:1].isdigit(): return x
    return None

try:                                   # certifi ships an up-to-date CA list (fixes old Windows/Python cert stores)
    import certifi, ssl
    CTX = ssl.create_default_context(cafile=certifi.where())
except Exception:
    import ssl
    CTX = ssl.create_default_context()
DEAD = set()
class HostDown(Exception): pass

def http(url, data=None, headers=None, timeout=20):
    host = urllib.parse.urlparse(url).netloc
    if host in DEAD: raise HostDown(host)
    req = urllib.request.Request(url, data=data, headers={**UA, **(headers or {})})
    try:
        return urllib.request.urlopen(req, timeout=timeout, context=CTX).read().decode("utf-8", "ignore")
    except urllib.error.URLError as ex:
        if isinstance(getattr(ex, "reason", None), ssl.SSLError) or "CERTIFICATE" in str(ex).upper():
            DEAD.add(host)
            print(f"  ⚠ {host}: certificate problem on this computer — skipping this source for the rest of the run.\n"
                  f"    Fix (optional): pip install --upgrade certifi   |   also check your PC's date & time.", flush=True)
            raise HostDown(host)
        raise

def load_data():
    js = open(os.path.join(ROOT, "js/data.js"), encoding="utf-8").read().replace("window.DATA", "var DATA")
    out = subprocess.run(["node", "-e", js + ";console.log(JSON.stringify(DATA))"], capture_output=True, text=True, encoding="utf-8", check=True)
    D = json.loads(out.stdout)
    cj = os.path.join(ROOT, "custom.json")            # exported from the website's "Export my additions"
    if os.path.exists(cj):
        for c in json.load(open(cj, encoding="utf-8-sig")).get("custom", []):
            cat = next((x for x in D[c["kind"]] if x["name"].lower() == c["cat"].lower()), None)
            if not cat: cat = {"name": c["cat"], "items": []}; D[c["kind"]].append(cat)
            cat["items"].append([c["title"], c.get("desc", ""), c.get("sub", "")])
    # items approved by the owner on the live site (so they get server-side baked, too)
    try:
        cfg = open(os.path.join(ROOT, "js/config.js"), encoding="utf-8").read()
        url = re.search(r'supabaseUrl:\s*"([^"]+)"', cfg); key = re.search(r'supabaseKey:\s*"([^"]+)"', cfg)
        if url and key:
            rows = json.loads(http(url.group(1).rstrip("/") + "/rest/v1/items?status=eq.approved&select=kind,category,title,sub,note", headers={"apikey": key.group(1), "Authorization": "Bearer " + key.group(1)}))
            for c in rows:
                cat = next((x for x in D[c["kind"]] if x["name"].lower() == c["category"].lower()), None)
                if not cat: cat = {"name": c["category"], "items": []}; D[c["kind"]].append(cat)
                if not any(norm(i[0]) == norm(c["title"]) for i in cat["items"]): cat["items"].append([c["title"], c.get("note") or "", c.get("sub") or ""])
            print(f"  + {len(rows)} approved item(s) from the live site")
    except Exception as ex: print("  (approved items not loaded:", ex, ")")
    return D

# ---------- JustWatch (India) ----------
PREFERRED = ["netflix", "prime video", "amazon", "hotstar", "jio", "disney", "sony", "zee5", "apple tv", "lionsgate", "mx player", "youtube", "discovery", "hbo"]
JW_QUERY = """query S($f: TitleFilter!, $country: Country!, $language: Language!, $first: Int!) {
  popularTitles(country: $country, filter: $f, first: $first, sortBy: POPULAR, sortRandomSeed: 0) {
    edges { node { objectType content(country: $country, language: $language) { title fullPath originalReleaseYear posterUrl }
      offers(country: $country, platform: WEB) { monetizationType standardWebURL package { clearName } } } } } }"""

def justwatch(title, kind):
    body = json.dumps({"query": JW_QUERY, "variables": {"f": {"searchQuery": clean(title)}, "country": COUNTRY, "language": "en", "first": 6}}).encode()
    r = json.loads(http("https://apis.justwatch.com/graphql", body, {"Content-Type": "application/json"}))
    want = "SHOW" if kind == "series" else "MOVIE"
    nodes = [e["node"] for e in r["data"]["popularTitles"]["edges"]]
    n = pick(nodes, title, lambda x: x["content"]["title"], lambda x: x["objectType"] == want)
    if not n: return {}
    c = n["content"]; out = {"year": c.get("originalReleaseYear")}
    if c.get("posterUrl"): out["poster"] = "https://images.justwatch.com" + c["posterUrl"].replace("{profile}", "s592").replace("{format}", "jpg")
    # Rank EVERY India offer: subscription first, then free/ad-supported, then rent/buy; inside a tier, big
    # platforms first and lesser-known ones after. Index 0 is the best link; the rest become "Also on…".
    tier = lambda m: 0 if m.startswith("FLATRATE") else 1 if m in ("FREE", "ADS") else 2
    rank = lambda nm: next((i for i, k in enumerate(PREFERRED) if k in nm.lower()), 50)
    seen, plats = set(), []
    for o in sorted((o for o in (n.get("offers") or []) if o.get("standardWebURL")), key=lambda o: (tier(o["monetizationType"]), rank(o["package"]["clearName"]))):
        nm = o["package"]["clearName"]
        if nm in seen: continue
        seen.add(nm); plats.append({"n": nm, "u": o["standardWebURL"], "t": ["sub", "free", "rent"][tier(o["monetizationType"])]})
    if plats:
        out["platforms"] = plats[:6]
        lead = plats[0]; out["platform"] = lead["n"] if lead["t"] == "sub" else ("Free on " if lead["t"] == "free" else "Rent/Buy on ") + lead["n"]; out["watch"] = lead["u"]
    if "watch" not in out and c.get("fullPath"): out["watch"] = "https://www.justwatch.com" + c["fullPath"]
    return out

# ---------- poster fallbacks ----------
def tvmaze(title):
    r = json.loads(http("https://api.tvmaze.com/search/shows?q=" + urllib.parse.quote(clean(title))))
    x = pick(r, title, lambda x: x["show"]["name"], lambda x: x["show"].get("image"))
    if not x: return {}
    s = x["show"]
    return {"poster": (s["image"].get("original") or s["image"]["medium"]).replace("http:", "https:"), "year": (s.get("premiered") or "")[:4], "overview": re.sub(r"<[^>]+>", "", s.get("summary") or "")}

def itunes_video(title, kind):
    media = "tvShow&entity=tvSeason" if kind == "series" else "movie&entity=movie"
    r = json.loads(http(f"https://itunes.apple.com/search?country=US&limit=8&media={media}&term=" + urllib.parse.quote(clean(title))))
    x = pick(r.get("results", []), title, lambda x: x.get("trackName") or x.get("artistName") or "", lambda x: x.get("artworkUrl100"))
    if not x: return {}
    return {"poster": re.sub(r"/\d+x\d+(bb)?\.", "/400x600bb.", x["artworkUrl100"]), "year": (x.get("releaseDate") or "")[:4], "overview": x.get("longDescription") or x.get("shortDescription") or ""}

def openlibrary(title, author):
    r = json.loads(http("https://openlibrary.org/search.json?limit=5&fields=key,title,author_name,cover_i,first_publish_year&q=" + urllib.parse.quote(f"{clean(title)} {author}".strip())))
    b = pick(r.get("docs", []), title, lambda x: x["title"]) or (r.get("docs") or [None])[0]
    if not b: return {}
    ov = ""
    try:
        w = json.loads(http("https://openlibrary.org" + b["key"] + ".json")).get("description", "")
        ov = (w if isinstance(w, str) else w.get("value", "")).split("\n")[0]
    except Exception: pass
    out = {"year": b.get("first_publish_year"), "artist": (b.get("author_name") or [""])[0], "overview": ov, "platform": "Open Library", "watch": "https://openlibrary.org" + b["key"]}
    if b.get("cover_i"): out["poster"] = f"https://covers.openlibrary.org/b/id/{b['cover_i']}-L.jpg"
    return out

# ---------- songs ----------
def itunes_song(title, artist):
    r = json.loads(http("https://itunes.apple.com/search?media=music&entity=song&limit=1&country=IN&term=" + urllib.parse.quote(f"{clean(title)} {artist}".strip())))
    x = pick(r.get("results", []), title, lambda x: x.get("trackName", "")) or (r.get("results") or [None])[0]
    return {"preview": x.get("previewUrl"), "cover": (x.get("artworkUrl100") or "").replace("100x100", "400x400"), "artist": x.get("artistName")} if x else {}

def youtube_id(title, artist):
    html = http("https://www.youtube.com/results?search_query=" + urllib.parse.quote(f"{title} {artist} official audio"), headers={"Cookie": "CONSENT=YES+1"})
    m = re.search(r'"videoId":"([\w-]{11})"', html); return m.group(1) if m else None

def attempt(fn, *a):
    for i in range(2):
        try: return fn(*a)
        except HostDown: return {}
        except Exception as ex: err = ex; time.sleep(1)
    print("   ! failed:", fn.__name__, err); return {}

def main():
    D = load_data(); E = {}; miss = []
    print("Searching India platforms (big ones first, lesser-known as fallback)…")
    for kind in ("movies", "series"):
        k = "series" if kind == "series" else "movie"
        for cat in D[kind]:
            for it in cat["items"]:
                t = it[0]
                if slug(t) in E: continue
                d = attempt(justwatch, t, k)
                if not d.get("poster") or not d.get("overview"):
                    for fn, args in ((tvmaze, (t,)) if k == "series" else (None, ()), (itunes_video, (t, k))):
                        if not fn: continue
                        for a, b in attempt(fn, *args).items():
                            if b and not d.get(a): d[a] = b
                        if d.get("poster") and d.get("overview"): break
                E[slug(t)] = d
                if not d.get("poster") or not d.get("watch"): miss.append(t)
                print("✓" if d.get("poster") and d.get("watch") else "·", t, "→", d.get("platform", "no platform"), flush=True); time.sleep(0.3)
    for cat in D["songs"]:
        for it in cat["items"]:
            t, a = it[0], (it[1] if len(it) > 1 else "")
            d = attempt(itunes_song, t, a); aa = d.get("artist") or a
            yid = attempt(youtube_id, t, aa) or None
            if yid: d["ytId"] = yid
            E[slug(t)] = d; print("♪", t, "→", yid, flush=True); time.sleep(0.6)
            if not yid: miss.append(t + " (no YouTube id)")
    for cat in D["reads"]:
        for it in cat["items"]:
            t, a = it[0], (it[1] if len(it) > 1 else "")
            d = attempt(openlibrary, t, a); E[slug(t)] = d; print("📖", t, "→", d.get("watch")); time.sleep(0.4)
            if not d.get("poster"): miss.append(t + " (no cover)")
    try:                                   # keep anything we knew before if this run couldn't find it again
        old = open(os.path.join(ROOT, "js/enriched.js"), encoding="utf-8").read()
        OLD = json.loads(old[old.index("{"):old.rindex("}") + 1])
        for k, v in E.items():
            for a, b in (OLD.get(k) or {}).items():
                if not v.get(a): v[a] = b
    except Exception: pass
    with open(os.path.join(ROOT, "js/enriched.js"), "w", encoding="utf-8") as f:
        f.write("// generated by scripts/bake.py\nwindow.ENRICH = " + json.dumps(E, indent=1, ensure_ascii=False) + ";\n")
    print(f"\nDone. Wrote js/enriched.js. Items missing a poster/link: {len(miss)}")
    for m in miss: print("  -", m)

if __name__ == "__main__": main()
