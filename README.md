# Log Pose

A fast card browser for the ONE PIECE CARD GAME, built in the style of [Tutor](https://github.com/delwynnlee/tutor).
It's a static site with no build step. The card browser, Arena and tutorial share a theme and a small UI kit.

## What it does

- **[Arena](arena/)** adapts [Tutor’s Arena](https://github.com/delwynnlee/tutor/tree/main/arena) for One Piece. Play against the AI, watch two AI decks battle, or simulate 100 games and replay individual matches.
- **[How to play](tutorial.html)** covers setup, turns, DON!! and battles with interactive examples and a quiz. It follows Bandai's [Play Guide](https://en.onepiece-cardgame.com/play-guide/) and [official rules](https://en.onepiece-cardgame.com/rules/).
- **Search** by name, type or card number, with a Scryfall-style query language: `o:draw`, `t:"straw hat crew"`, `c<=rg`, `cost<=3`, `pow>=6k`, `is:blocker`, `r:sec`, `s:op05`, `-t:navy`, `(c:r or c:g)`. Open *Search syntax* on the home page for the full list.
- **Filters** that build the query for you: color (any of, all of, or everything a leader of those colors can play), category, cost, power, counter, type, keywords, attribute, rarity, set, and Standard (block icon 2 and later).
- **Images or a list**, sorted by set, name, cost, power, counter, rarity or color, with name and type suggestions as you type.
- **A card inspector** with a tilting card and optional foil, keyword boxes colored like the printed cards (each explained underneath), clickable `{Types}` and `[Card Names]`, every print and alternate art, and the cards that name this one.
- **Saved cards** in this browser, with a cost curve and color mix, copied out as `1xOP01-001` lines for deck builders.
- Random card, a shareable URL for every view, dark and light themes, keyboard shortcuts (press `?`), swipe between cards on a phone, and Back closes the open card.

## Arena

**[Play the tutorial](arena/#tutorial)** to explore a Character and a Leader, try spending and attaching DON!!, then play a guided match. Choose Zoro’s Rush or Brook’s DON!! combo and see how Nami’s attack can double her power. Open **Game terms** during play for definitions. Undo backs up one decision, including the opponent’s reply. Reloading keeps your place. The tutorial leaves saved matches and match history intact.

Choose **Your deck** or **Opponent**, then pick a deck. Open **Deck list** to adjust the counts for that seat. Each of the six practice lists has a Leader and 50 cards from a supported pool of 18 cards per color. The lists mix sets and don't enforce Standard rotation or restrictions.

- **Play vs AI** randomly chooses a starting player. Keep your opening hand or take one mulligan. Select highlighted cards to see legal actions and targets. The DON!! display shows active and total DON!! on the field. A lightning bolt marks **When Attacking** effects. Choose targets before the defender can block or counter. See [How to play](tutorial.html) for the rules.
- **Watch AI vs AI** lets you pause, step through decisions, scrub the timeline, change speed and inspect either hand. Normal and Hard use different heuristics. Hard plans for extra attacks and holds back resources for defense.
- **Simulate 100 games** gives each deck 50 starts. Review the win split, download a CSV or watch any game. These results reflect the AI's decisions and the practice lists.
- **Game log** exports text or JSON up to the current action. **Match history** keeps the last 50 completed games against the AI. The lobby also offers to resume one unfinished game. These features use browser storage.

The engine implements effects for the included cards only. It automates some optional effects (such as Apoo resting an opposing DON!! and Zoro-Juurou gaining DON!!), applies Counters to the battle target and returns DON!! in rested, attached, then active order. It skips empty defense steps. Recordings depend on the deck snapshots, seed and legal move order. Bump the storage version in `arena/app.mjs` if changing that order.

## Run it

Browsers won't let a page opened as a file read its data, so serve the folder:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

It's published by `.github/workflows/deploy.yml` on every push to `main`. That needs Settings → Pages → Source set to **GitHub Actions**.

Run the Arena checks with Node.js 20 or later. They require no packages.

```sh
node --test tests/*.test.mjs
```

## Files

| Path | What it is |
| --- | --- |
| `index.html` | Card browser, styles and script |
| `arena/` | Lobby, practice decks, rules engine, AI, match controls and replays |
| `tests/` | Deck, tutorial, battle and attack effect checks plus seeded simulations across all deck pairs |
| `tutorial.html` | Beginner guide, battle example and quiz |
| `theme.css` | Dark and light themes and the shared control styles |
| `ui.js` | Theme menu, keyboard shortcuts sheet, swipe, and Back-closes-overlay (adapted from Tutor's) |
| `data/cards.json` | Every card (3,004) with its prints (5,153), about 1 MB, 145 KB gzipped |
| `tools/build_data.py` | Rebuilds `data/cards.json` |
| `.github/workflows/deploy.yml` | Publishes the static site to GitHub Pages |
| `img/` | The log pose icon |

## Updating the cards

The card data comes from [Punk Records](https://github.com/buhbbl/punk-records), a JSON snapshot of the official English card list. To pick up a new set:

```sh
git clone --depth 1 https://github.com/buhbbl/punk-records /tmp/punk-records
python3 tools/build_data.py /tmp/punk-records/english
```

## Card images

The browser loads each print directly from [DotGG](https://onepiece.gg/) at `https://static.dotgg.gg/onepiece/card/<print-id>.webp`. Grid images and print thumbnails load as they approach the viewport. List previews load on hover, and opening a card loads the selected print immediately.

If an image is unavailable, the grid and inspector show the text version of the card. Development and deployment require no image download step.

## Notes

- Leaders keep their life in `life`; `cost` is empty for them.
- The *Standard* filter means a card has a print with block icon 2 or later, following the April 2026 rotation of block 1. Check the official rules for the current regulation and the banned list, which this app doesn't track.
- Game text comes from a card's newest print, so it includes errata.

Log Pose is an unofficial fan project, not produced by, endorsed by or affiliated with Bandai.
ONE PIECE ©Eiichiro Oda/Shueisha, Toei Animation. The ONE PIECE CARD GAME ©Bandai.
