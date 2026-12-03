[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/imnotripper/word-rush/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/imnotripper/word-rush/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

# WORD RUSH — chain words, beat the clock

A 90-second arcade word game with one fresh twist: **the CHAIN**. After your
first word, every next word must start with the last letter of the previous
word — chain words earn ×1.5. Submit again within 8 seconds to grow a
**COMBO** multiplier (×2, ×3…). One grid a day: the daily seed is the
calendar date, so everyone plays the same board.

🎮 **[Play it live (GitHub Pages)](https://imnotripper.github.io/word-rush/game/)**

Built for the make.fun bounty
[Build a Word Game People Want to Play](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01).

## How to play

1. **Drag** across touching letters (mouse or finger) to spell a word of 3+
   letters, then release — or press SUBMIT.
2. **CHAIN:** after the first word, each word must begin with the last letter
   of the previous word. Chain words earn ×1.5.
3. **COMBO:** submit within 8 seconds of the last word to raise the
   multiplier. The streak bar shows your window.
4. Longer words pay more (3 letters = 30, 7 letters = 170, before
   multipliers). SHUFFLE re-rolls the letters but resets your combo.

Keyboard: arrows move · Space select · Enter submit · S shuffle · Esc cancel
· H help · M mute.

## The game

- 5×5 letter grid from a **daily seed** (same board for everyone, every day),
  with 4 dictionary words planted on the board so good words are always there.
- 2,016-word hand-written dictionary, checked offline — no network, no
  libraries, no build step. Open `game/index.html` in any desktop browser.
- Found-words panel, best word, top combo, device best score (localStorage),
  game-over recap, replay with a fresh random grid or the daily seed.
- WebAudio blips for select / submit / error (mutable, no sound files).

## Run it

```sh
# any static server, or:
node serve.ts            # serves game/ on http://localhost:8080
```

Screenshots in `screenshots/` are real renders of the game
(`?shot=start|play|end` states). `main.ts` hands the entry in: it copies
`game/` + `screenshots/` to `/output` and writes `dossier.json`
(`MAKEFUN_OUTPUT_DIR=out node main.ts` to try it locally).
