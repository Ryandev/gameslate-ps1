# Silent Hill

**Not offered yet.** Everything here was written before a disc was read, so the game isn't in the plugin's
manifest, its sources or its packs, and nothing below has been seen on a running game (SH1-01). Next, under Verification,
says what the disc settles, in order.

## Builds & Asset Extraction

| Disc | Build id | Data track's sha1 |
|---|---|---|
| US, version 1.1, `SLUS-00707` | none pinned | none read |

- **Which release:** the decompilation the addresses come from is of the US retail disc, version 1.1, dated 10 February 1999. A
  review build and a beta carry the same serial, so the serial alone proves nothing. The CRC-32 of the first 4096 bytes of the
  boot program tells them apart: `CF9CD8E5` is the retail disc's.
- **Extraction:** none yet. The game's paper maps, its marks on them and its item names are on the disc.

### What is known, and how

The source is [shdecompilations/silent-hill-decomp](https://github.com/shdecompilations/silent-hill-decomp) at `ae9ba34f3`, licensed GPL-3.0.
Facts only were taken: names, offsets, formats and flag numbers. None of its code, tables of text or comments is here.
`decomp-addresses.ts` is generated from its symbol list and a compiled probe of its headers (`tools/silent-hill-addresses.json`), and
`addresses.test.ts` makes it again and compares when `SH_DECOMP` and `CLANG_INCLUDE` are set.

| What | Where it's from | How sure |
|---|---|---|
| Save block, items, weapon in hand, light and radio, paper maps held, time, times finished | The decomp's names and probe; each struct's size is the one its header states | Good, not seen |
| Difficulty | The top four bits of a word, in the save's header. A bit field, so the probe can't name it | Good, not seen |
| Harry's place, facing and health; everyone else's kind, place and health | The decomp's names and probe. The save has copies of his place and health that are written only at a save or a change of map: not read | Good, not seen |
| Rounds in the gun | What the game keeps of the weapon in hand. The gun's own slot in the inventory is behind it | Good; which of the two the game's screen shows is to be seen |
| What the game is doing | Two numbers with names for every value. Options opened from the title are told from options in play by the state before | Good, not seen |
| Which map is which place | The people, things and doors in each map's own folder of the decomp | Good for most; four maps no door leads to are only "Silent Hill" |
| Story marks | The decomp's names. Hundreds have none, and none of those is read | Good for the named ones |
| North | The paper maps draw +z upwards | Good, not seen |
| Item and place names, the walkthrough, the puzzles, the fights | Two guides that agree on each fact, in our own words | Good. The disc has the items' names: hold ours to them |

## Map

None yet. The plan is the game's own paper map of where he is, with the marks the game has drawn on it so far, once he has picked
it up; until then the page says there is no map yet, as the game does.

## Vitals, Inventory, Missions & Reference

- **Vitals:** health out of 100, the weapon in hand, the rounds in it and to spare, how many living creatures are about, time played, difficulty.
- **Inventory:** weapons, supplies, keys, other things and paper maps, each drawn only while held.
- **Missions:** the walkthrough's twelve chapters. A chapter appears when the player gets there. Most steps tick by the mark the save keeps of
  a thing picked up; the rest by a key held or by the place (`steps.ts`).
- **Ref:** how to play, eight puzzles with a nudge before each answer, the five fights that have to be won, and what choices change, which
  stays shut until the player's own Reveal.

## Limitations

- **Not tracked:** the last fight: the save keeps nothing of it.
- **Not tracked:** whether each choice that decides the ending is made, beyond the steps that tick. The decomp names no mark for one of the two.
- **Not shown:** the Map, the marks on the paper maps, save points, pictures of items, ordinary creatures in the Manual, and a creature's full health, which the game doesn't keep.
- **Can be wrong:** while "take it?" is on screen the game has set the thing's mark already, so its step ticks, and unticks on No.
- **Can be wrong:** a few steps are shown over only by the place they lead to. If the player walks back from there before the next mark, Next goes back to that
  step until they return: over the drawbridge and back, or out of the Town Center without the rifle.
- **Can be wrong:** a key the decomp names no mark for ticks its step only while it is held or once the story is past it.
- **Not supported:** the European and Japanese releases, the review build, the beta and the demo. Their memory is laid out otherwise.

## Verification

Nothing has been seen in the game. On made-up memory: each read blocked in turn gives no state; the save's copies and the live values differ, so a test
knows which was read; and the whole walkthrough is walked step by step, once in full and once leaving out all that can be missed.

### Next

1. **The release.** The boot program's first 4096 bytes have the CRC-32 `CF9CD8E5`. If not, stop: the addresses are for another build.
2. **The build id** and the data track's sha1 (`gameslate drive sha1 <disc.cue>`), pinned in `SH_BUILDS`. In the same change: the
   manifest, `live.ts`, a registry manifest with the places' names, the game's row in `how-to-pads.test.ts`, and `support.json`.
3. **Place and phase** on the game's own demo and on shared saves, then each group of `evidence.ts` against the game's screens.
4. **Item names** against the disc's.
5. **The paper maps** and their marks, by someone who hasn't read the decomp's drawing code.
6. **The arrow** on the school's ground floor, from three shared saves, against the game's own map screen.
7. **The walkthrough's ticks** on shared saves, above all the steps shown by a place, and whether a second game clears the story's marks.

### Untracked

`evidence.ts` lists these groups. Until one is on, the state leaves its values out.

| Group | What | What would lift it |
|---|---|---|
| `place` | Which map, and what the game is doing | A door, a menu, a scene and the title, each read as what the screen shows |
| `position` | Harry's spot and facing | Walks in four directions |
| `health` | Health | A hit, and a drink |
| `weapon` | The weapon in hand and its rounds | A shot, a reload, and the inventory's own numbers |
| `items` | What is held, and how many | The inventory's list, name for name |
| `sheets` | The paper maps held | The map screen before and after one is picked up |
| `light` | The light and the radio | Each switched off and on |
| `story` | The story's marks | Shared saves along the story, each with its scene, keys and next step in agreement |
| `enemies` | How many living creatures are about | One met, and beaten |
| `playtime` | Time played | The save screen's clock |
| `difficulty` | Difficulty | Two saves on different ones |
| `gameOver` | Game Over | One death |
