# Log Pose

A fast card browser for the ONE PIECE CARD GAME, built in the style of [Tutor](https://github.com/delwynnlee/tutor).
It's a static site with no build step and no server: one HTML page, a theme, a small UI kit and a JSON snapshot of every English card.

## What it does

- **Search** by name, type or card number, with a Scryfall-style query language: `o:draw`, `t:"straw hat crew"`, `c<=rg`, `cost<=3`, `pow>=6k`, `is:blocker`, `r:sec`, `s:op05`, `-t:navy`, `(c:r or c:g)`. Open *Search syntax* on the home page for the full list.
- **Filters** that build the query for you: color (any of, all of, or everything a leader of those colors can play), category, cost, power, counter, type, keywords, attribute, rarity, set, and Standard (block icon 2 and later).
- **Images or a list**, sorted by set, name, cost, power, counter, rarity or color, with name and type suggestions as you type.
- **A card inspector** with a tilting card and optional foil, keyword boxes colored like the printed cards (each explained underneath), clickable `{Types}` and `[Card Names]`, every print and alternate art, and the cards that name this one.
- **Saved cards** in this browser, with a cost curve and color mix, copied out as `1xOP01-001` lines for deck builders.
- Random card, a shareable URL for every view, dark and light themes, keyboard shortcuts (press `?`), swipe between cards on a phone, and Back closes the open card.

## Run it

Browsers won't let a page opened as a file read its data, so serve the folder:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

It's published by `.github/workflows/deploy.yml` on every push to `main`. That needs Settings → Pages → Source set to **GitHub Actions**.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The whole app: markup, its styles, and the script |
| `theme.css` | Dark and light themes and the shared control styles |
| `ui.js` | Theme menu, keyboard shortcuts sheet, swipe, and Back-closes-overlay (adapted from Tutor's) |
| `data/cards.json` | Every card (3,004) with its prints (5,153), about 1 MB, 145 KB gzipped |
| `tools/build_data.py` | Rebuilds `data/cards.json` |
| `tools/fetch_images.py` | Downloads every card image to `img/cards/` as WebP (the deploy workflow runs it) |
| `.github/workflows/deploy.yml` | Fetches the images and publishes the site to GitHub Pages |
| `img/` | The log pose icon |

## Updating the cards

The card data comes from [Punk Records](https://github.com/buhbbl/punk-records), a JSON snapshot of the official English card list. To pick up a new set:

```sh
git clone --depth 1 https://github.com/buhbbl/punk-records /tmp/punk-records
python3 tools/build_data.py /tmp/punk-records/english
```

## Card images

The official card list site (`en.onepiece-cardgame.com`) won't show its images on other sites, so the deploy workflow downloads each one, shrinks it to a 600px WebP and publishes it with the page. The workflow keeps the images in its cache, so later runs only fetch new prints. The images aren't committed to the repository (`img/cards/` is ignored).

The page tries `img/cards/<id>.webp` first, then the official URL, and if both fail it shows a text version of the card. Locally, run `python3 tools/fetch_images.py` once to get the images.

## Notes

- Leaders keep their life in `life`; `cost` is empty for them.
- The *Standard* filter means a card has a print with block icon 2 or later, following the April 2026 rotation of block 1. Check the official rules for the current regulation and the banned list, which this app doesn't track.
- Game text comes from a card's newest print, so it includes errata.

Log Pose is an unofficial fan project, not produced by, endorsed by or affiliated with Bandai.
ONE PIECE ©Eiichiro Oda/Shueisha, Toei Animation. The ONE PIECE CARD GAME ©Bandai.
