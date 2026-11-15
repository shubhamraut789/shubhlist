<div align="center">

# ShubhList

### Shubham's personal **watch · hear · read** lists, in one cinematic site.

*Every title comes with a poster, a short summary and one best place to watch or listen. Friends can suggest more, and nothing goes live until Shubham approves it.*

[** Open the live site**](https://YOUR-USERNAME.github.io/shubhlist/)

![HTML](https://img.shields.io/badge/HTML-CSS-JS-ff3d71?style=flat-square) ![No build](https://img.shields.io/badge/build-none-22c55e?style=flat-square) ![Hosting](https://img.shields.io/badge/hosting-GitHub%20Pages-c026d3?style=flat-square) ![Cost](https://img.shields.io/badge/cost-%240-3b82f6?style=flat-square)

</div>

---

## What's inside

| | |
|---|---|
| **Movies** | Psychological thrillers, rom-coms, police & special forces, classics, and the full American Pie collection |
| **Series** | Top series, short series, police & special forces |
| **Songs** | Click and play: full song in the player, with a 30-second preview as backup |
| **Reads** | Books worth your time |

## Highlights

- **Instant load.** Posters, summaries and links are baked into the site ahead of time, so visitors wait on no lookups.
- **Best platform first.** Subscription platforms (Netflix, Prime Video, Hotstar...) come first, then free ones, then rent/buy. Lesser-known platforms are the fallback. Other options appear under *Also available on*.
- **Cinematic design.** Animated hero spotlight, 3D card tilt, scroll reveals, genre chips, platform badges and a smooth detail view.
- **Smart add.** Type just a title and the poster, summary, year and where-to-watch are fetched for you, with genre chips or a brand-new genre.
- **Approval flow.** A friend's suggestion goes into a private *pending* queue. Shubham reviews it at `admin.html` and approves or rejects it. Only approved items are public.
- **Safe by design.** Visitors can only submit pending items and read approved ones. Submissions are rate-limited, spam-trapped, HTML-escaped and link-checked. The only key in the code is Supabase's public key, which is built to be shared.

## How it works

```
 js/data.js  ──►  scripts/bake.py  ──►  js/enriched.js  ──►  site (instant)
  (your lists)    JustWatch · iTunes     posters, links,
                  YouTube · Open Library  summaries
                         ▲
        approved friend suggestions (Supabase)
```

A weekly GitHub Action re-runs the bake and commits fresh data, so links stay current and newly approved items get their posters.

##  Run it locally

```bash
# 1. (once) fetch posters, links, summaries
pip install --upgrade certifi
python scripts/bake.py

# 2. serve the site
python -m http.server 8000
# open http://localhost:8000
```

Python 3.8+ is needed. `bake.py` prints any titles it couldn't match, so fix the spelling in `js/data.js` and run it again.

##  Edit the lists

`js/data.js` holds everything:

- Movies and series: `[title, description]`
- Songs: `[title, artist]`
- Reads: `[title, author]`

Items added through the site can be exported as `shubhlist-custom.json`. Save that file as `custom.json` next to `index.html` and `bake.py` will include them.

## About songs

Playback order: your own `assets/audio/<slug>.mp3` (only files you own) → full song via the YouTube player → 30-second official preview.

## Structure

```
index.html        main site
admin.html        owner-only approval page
css/              styles
js/               app, data, lookup library, cloud sync, config
scripts/bake.py   data builder
supabase/         database schema and security rules
.github/          weekly auto-refresh
```

---

<div align="center">Made with ❤️ by <b>Shubham Raut</b></div>