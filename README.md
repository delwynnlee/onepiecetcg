# Log Pose · The Grand Voyage

**[Play The Grand Voyage](https://delwynnlee.github.io/onepiecetcg/arena/#voyage)** · [Learn to play](https://delwynnlee.github.io/onepiecetcg/tutorial.html) · [Cards](https://delwynnlee.github.io/onepiecetcg/#cards) · [Workshop](https://delwynnlee.github.io/onepiecetcg/#workshop)

Log Pose is a solo deckbuilding adventure and practice table for the ONE PIECE CARD GAME. It runs in your browser with no account or build step. The Arena and card browser grew out of [Tutor](https://github.com/delwynnlee/tutor).

Use the header to switch between Voyage, Arena, Cards, Learn and Captain’s Log. The appearance menu remembers Dark (default), Light or Match this device across sections.

## Your first voyage

1. Choose one of three Leaders. Draft ten packs of five cards each. Check the deck's cost curve, Counter options and attack effects as you go.
2. Scout two routes before each crossing. Pick a rival and a port reward. At a port, trade cards, solve a tactics challenge for an upgrade, or keep your crew.
3. Defeat a rival and a boss in each of three seas. The target for a full six-battle voyage is 45–60 minutes. Every battle uses the Arena rules. Equipment is cosmetic.
4. A loss ends the voyage. Open the **Captain’s Log** to see discoveries, favorite attack pairs, Leader mastery and unlocks. Replay a battle and use **What if?** to try another decision without changing the result. Draft a new crew for the next voyage.

The [daily voyage](arena/#daily) uses a shared UTC date seed. Daily, regular and practice saves are separate. Progress lives in browser storage on this device, including the last 50 voyage reports and 24 voyage battles. Clearing site data removes those saves.

## Cards and practice

- **[Workshop](https://delwynnlee.github.io/onepiecetcg/#workshop)** saves named practice decks, remembers preferred card prints, deals test hands and sends valid decks to Arena. Filter the catalog for playable or discovered cards. Use a playable card's trial to explore a staged position.
- **[Arena](arena/)** adapts [Tutor’s Arena](https://github.com/delwynnlee/tutor/tree/main/arena) for One Piece. Play against the AI, watch two AI decks battle, or simulate 100 games and replay individual matches.
- **[Rulebook](tutorial.html#guide)** covers setup, turns, DON!! and battles with interactive examples and a quiz. It follows Bandai's [Play Guide](https://en.onepiece-cardgame.com/play-guide/) and [official rules](https://en.onepiece-cardgame.com/rules/).
- **Search** by name, type or card number, with a Scryfall-style query language: `o:draw`, `t:"straw hat crew"`, `c<=rg`, `cost<=3`, `pow>=6k`, `is:blocker`, `r:sec`, `s:op05`, `-t:navy`, `(c:r or c:g)`. Open *Search syntax* on the home page for the full list.
- **Filters** that build the query for you: color (any of, all of, or everything a leader of those colors can play), category, cost, power, counter, type, keywords, attribute, rarity, set, and Standard (block icon 2 and later).
- **Images or a list**, sorted by set, name, cost, power, counter, rarity or color, with name and type suggestions as you type.
- **A card inspector** with a tilting card and optional foil, keyword boxes colored like the printed cards (each explained underneath), clickable `{Types}` and `[Card Names]`, every print and alternate art, and the cards that name this one.
- **Saved cards** in this browser, with a cost curve and color mix, copied out as `1xOP01-001` lines for deck builders.
- Random card, a shareable URL for every view, dark and light themes, keyboard shortcuts (press `?`), swipe between cards on a phone, and Back closes the open card.

## Arena

**[Play the coached match](tutorial.html#tutorial)**, **[try a one-turn challenge](tutorial.html#challenge)** or **[start with card anatomy](tutorial.html#basics)**. Explore a Character and a Leader, try spending and attaching DON!!, then play a guided match. Open **Game terms** during play for definitions. Undo backs up one decision, including the opponent’s reply. The tutorial leaves saved matches and match history intact.

Choose **Your deck** or **Opponent**, then pick a deck. Open **Deck list** to adjust the counts for that seat. The playable pool has 40 Leaders and 574 main-deck cards. Across the pool, 56 cards have When Attacking effects. Decks use 50 cards in their Leader's colors and a four-copy limit. The lists mix sets and don't enforce Standard rotation or restrictions.

- **Play vs AI** randomly chooses a starting player. Keep your opening hand or take one mulligan. Select highlighted cards to see legal actions and targets. The DON!! display shows active and total DON!! on the field. A lightning bolt marks **When Attacking** effects. Choose targets before the defender can block or counter. See [Rulebook](tutorial.html#guide) for the rules.
- **Watch AI vs AI** lets you pause, step through decisions, scrub the timeline, change speed and inspect either hand. Normal and Hard use different heuristics. Hard plans for extra attacks and holds back resources for defense.
- **Simulate 100 games** gives each deck 50 starts. Review the win split, download a CSV or watch any game. These results reflect the AI's decisions and the practice lists.
- **Game log** exports text or JSON up to the current action. **Match history** keeps the last 50 completed games against the AI. The lobby also offers to resume one unfinished game. These features use browser storage.

The engine implements effects for the playable pool only. It automates some optional draws and DON!! effects, applies Counters to the battle target and returns DON!! in rested, attached, then active order. It skips empty defense steps. New recordings store deck snapshots, the seed and action choices. Legacy recordings depend on legal move order. Keep the compatibility checks in `tests/replay.test.mjs` when changing the engine.

## Run it

Browsers won't let a page opened as a file read its data, so serve the folder:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
# then open http://localhost:8000
```

It's published by `.github/workflows/deploy.yml` on every push to `main`. That needs Settings → Pages → Source set to **GitHub Actions**.

Run the Arena checks with Node.js 20 or later. They require no packages.

```sh
node --test tests/*.test.mjs
```

## Private playtest chat

The private server adds a chat button and an inbox to every game page. GitHub Pages ships the regular game without these tools. Use the owner-only Cloud preview to share reports with the coding session in that workspace. The preview has its own browser saves.

1. Press **F1** or tap the lower-left chat button. The game pauses while you write. Check the screenshot or uncheck **Include screenshot**. A browser-rendered image can differ from the live frame.
2. Press **Enter** or **Send report**. Shift+Enter adds a line. Escape or Close cancels an unsent draft. Reports include the current page, viewport, theme and available game details such as the voyage seed, decks, turn and up to 300 actions.
3. **Delivered** means the workspace saved the report. **Queued** means it remains in this browser until reconnect, reload or **Inbox → Retry pending**. If saving also fails, keep the page open and retry. Check **Inbox** for results.
4. Tell Codex “Fix my playtest reports” in the original chat. Sending a report does not send a chat message or start work automatically.

For a separate local inbox, run these commands and open http://127.0.0.1:3000 on the same computer.

```sh
npm ci --prefix tools/playtest --ignore-scripts
node tools/playtest/server.mjs
```

Keep the server on loopback or behind the owner-authenticated Cloud gateway. Never publish the repository directory as a public file server. Reports live in the Git-ignored `.playtest-inbox/<id>/` directory on the running server. They last only as long as that workspace.

To review, run `node tools/playtest/inbox.mjs list` and `node tools/playtest/inbox.mjs show <id>`. Inspect the note and optional `screen.png`, reproduce the issue and retest the same scene. Record the verified outcome with `node tools/playtest/inbox.mjs resolve <id> "result"`. Open Inbox again to see the update.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | Card browser, styles and script |
| `workshop.mjs`, `workshop.css` | Deck editing, print preferences and test hands |
| `arena/voyage.mjs`, `arena/logbook.mjs` | Seeded draft and route logic, save slots, achievements and history |
| `arena/expedition.mjs`, `arena/navigation.mjs`, `arena/trials.mjs` | Chart, voyage controls and playable challenges |
| `arena/` | Lobby, practice decks, rules engine, AI, tabletop, sound and replays |
| `tests/` | Deck, tutorial, battle and attack effect checks plus seeded simulations across all deck pairs |
| `tutorial.html` | Learn page with interactive card anatomy, coached match, challenges, rulebook and quiz |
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
