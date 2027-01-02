# Legacy of Kain: Soul Reaver

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Legacy of Kain: Soul Reaver](README.md) | `SLUS-00708.3773b4d3` (unit) | Textured 2D · single | pan/zoom, 2D rotate | player (heading+room) | items, objectives, POIs, auto-hide, wayfind, notes | counters; missions (main+collectibles) | ref (1), chips, wayfind UI |

**1.5 stars: 38%**

Map 9 of 30, Items 3 of 7, Missions 1 of 7, Manual 3 of 14, Chat 1 of 3

Not in this game: Rivals and other players (Nobody races you); Tap a stair to change floor (Levels have no floors to change); Equipment (His one weapon is a power); Level and experience (Raziel has no level); Optional bosses (Every boss belongs to the story)

<!-- mabel:game-support:end -->

`docs/specs/soul-reaver.md` has the criteria.

## Builds & Asset Extraction

| Disc | Build id | What was read here |
|---|---|---|
| US | `SLUS-00708.3773b4d3` | A copy whose image is sha1 `a7b4a52966db2576995c7b8236ca6d472dc33bcb` (from `mabel drive sha1`, and sha1sum of the one .bin, 683,030,208 bytes), as Redump's list has it; its `SLUS_007.08` is sha1 `f6843694a39d6cf357c3c466f22c5f1ed95b80dd`, the very program soul-re's table is for |

### Where it's from

| Source | Licence | What was taken |
|---|---|---|
| The player's own disc | | Its program was read for each address; its levels for the maps |
| [soul-re](https://github.com/fmil95/soul-re), commit `5083683fa10b` | MIT | Facts only, no code: where this release keeps its values, what they mean, and how the archive and a level are laid out. It is a decompilation, chiefly of a prototype, so its licence covers its authors' work and not the game's |
| Public guides: [Core Gamers](https://coregamers.com/walkthrough/legacy), [DLH](https://dlh.net), [PowerPyx](https://www.powerpyx.com/legacy-of-kain-soul-reaver-1-2-remastered-all-collectibles-locations/), GIGA | | Facts only: what players call the places, how many of each thing there is, where each is and what it takes, and the order of the story. The words are our own, and share no run of six with any of them |
| A shared save, from [MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs) | MIT | Only to check the reading of a save. It isn't in the repo |

### What is known, and how

Three runs have shown each group of these beside the game's own screen (Verification). What was not seen one by one is said there.

| What | Where it's from | How sure |
|---|---|---|
| Health, its coils, the upgrades found, what he can do, glyph energy, the side he is in | One block of the game's own, from `0x800d5670` | Read in this program: the routines that start his health, raise it and give its most use these places and the 100,000 a coil |
| Which level he is in, and his spot and turn | His own record, which the game's at `0x800d1010` points to | Read in this program: the routine that shifts him, and the one that answers for his place and turn, read them there |
| How far a level has been moved | The first tree of faces of the level, from the list of loaded levels at `0x800d1984` | From soul-re: the game moves that number with the level, and on the disc it is 0. Shown by the run: five levels, each moved by another amount |
| What he holds, by its kind (not read yet) | `0x800d5664` | 42 places in this program read it. What each kind is, a run must show |
| What he has found for good | One bit for each thing placed in the world, in the save the game keeps in memory: its blocks start where `0x800d5a28` points | This program's routine that sets a bit walks those blocks and stops at 832 bytes, as soul-re has it. The disc's upgrades each have a number of their own below that |
| Which warp gates are lit, and where he has been | Blocks of the same save, one for each thing that has happened in a level: five small numbers under a number of its own. In a level with a gate, the first number of event 1 is 1 once it is lit | From soul-re and from the disc's program. A shared endgame save bears it out: 9 of the 14 gates, in 16 of the 20 places |
| What he can do | One bit for each power and glyph in the word at `0x800d5680`: 0 bars, 1 climb, 2 force, 3 the Soul Reaver, 4 swim, 5 constrict, 15 the Fire Reaver, 18 to 23 the glyphs, 24 the shift | The disc says it for each: the room of each fight has an event that gives him that number, and each glyph's own room asks for its number (`learnt.disc.test.ts`). What the events' words mean is from soul-re |
| Whether a game is played | `0x800d1182`: 0 played, 4 a menu, 6 paused | From soul-re. The run: 0 as he walks and in the game's own scenes, 4 before a game starts, 6 beside the word “Paused” |

## Map

- **Places:** the whole world, 20 places of 369 levels. The disc has two more, `city10` and `city11`, which join only each other: no gate leads
  to them, so they aren't shown.
- **As the game draws it:** the level's own faces and pictures, under the light the game keeps for each corner. The pictures of a level are the
  block of picture memory its `.crm` file fills, 16 colours each.
- **Both sides:** the game keeps one set of faces and moves some corners when he shifts, and has a second list of lights for the spectral side.
  The Map has both, in their own colours, and shows the side he is in.
- **Over one another:** some levels lie up to 50 metres over others. What is over him is left out while he is under it.
- **To find:** 15 health upgrades, 5 glyph energy upgrades and 14 warp gates are placed on the disc, as many as the guides count
  ([PowerPyx](https://www.powerpyx.com/legacy-of-kain-soul-reaver-1-2-remastered-all-collectibles-locations/),
  [Dark Chronicle](https://dark-chronicle.co.uk/sr1/artefacts-health.php)). The Map marks them all, and ticks an upgrade by the game's own mark.
- **Missed for good:** none of these, as far as is known. PowerPyx says all can still be reached from a save before the last fight, but it is a
  guide to the 2024 remaster; Dark Chronicle and
  [Core Gamers](https://coregamers.com/walkthrough/legacy) (read in part), on the first release, say only when to come back. So the app claims nothing about it.
- **Water** is blue. In Outline it goes round the ground that stands over it. He can't stay in it on the material side until he has learnt to swim.
- **Names:** the game's files name no place, and it has no written text that does, only speech. The Underworld, the Lake of the Dead, the Necropolis, the Sanctuary of the Clans, the
  Silenced Cathedral, the Human Citadel and the Drowned Abbey are what the public guides call them; the others say what one sees. None is called after a person: a guide's name for one can come once a mark of the scene that says it is known.

## Vitals, Inventory, Missions & Reference

- **Missions** has seven chapters, one for each power and the way to Kain. A step is ticked by a power, a lit gate or a place he has been to.
- **Inventory** lists the powers, glyphs, upgrades and warp gates, each with where to look; the upgrades and gates open on the Map.
- **Said by the game's marks only:** that a place was visited is known once something has happened in it. One he only ran through ticks with the next.
- **The Tunnels, the Citadel and what else is off the story** are in the lists and not in the steps, for nobody needs them to finish.

## Caveats

What ships before a run has shown it happen. The reads themselves are held by the disc and by the shared save (Verification).
[Limitations](#limitations) has the rest.

- **An upgrade picked up** (untested): four were read as found from a shared save. None was seen going from the Map as he takes it.
- **A power or glyph learnt** (untested): the disc says which number each is. In a run only the shift, the Soul Reaver and the number of glyphs were seen on the screen; climbing, the bolt, swimming, constricting and the Fire Reaver weren't seen in use.
- **A fight won** (untested): its step waits for the power that the fight's own room gives.
- **A step ticked** (untested): the marks each step waits for are on the disc, and a saved game's are read right. In a run only the way out of the Underworld was passed.

## Limitations

- **Not tracked:** the last fight. It leaves no mark that is known, so its step can't be ticked.
- **Not shown:** ground that comes or goes with the story is as the game begins, and blocks, doors and moving floors aren't drawn.
- **Not shown:** ways out.
- **Can be wrong:** a gate just lit ticks once he leaves its room: the game writes it into its save then.
- **Can be wrong:** what ticks as you play: an upgrade, a power, a glyph, a fight, a step ([Caveats](#caveats)).
- **Can be wrong:** drawn too much are the tops of rocks and walls he can't climb, where they are flat and solid.
- **Can be wrong:** floors within one level. Only whole levels are left out over him. Where a level has a floor over another of its own, the upper one is drawn.
- **Can be wrong:** dark ground. The game leaves about 2% of its ground all but unlit. Render shows it as dark, so a short passage in the ruins past the canyon
  can look like a gap, and the last of the halls past the caves is mostly black. Outline shows both.
- **Can be wrong:** a beam of light or water is laid over what is behind, where the console adds the two.
- **Can be wrong:** 15 pairs of levels that lead into each other lie apart on the Map, in ten of the places. The game's own world doesn't close there.
- **Can be wrong:** where one place ends and the next begins is our choice, by the game's own names for its levels: the game itself has no such borders.
- **Not supported:** any other region's release.

## Verification

`places.disc.test.ts` reads the player's disc (`SR_DISC`).

**Run 1** (2026-12-31, the US disc in RetroArch's PCSX-ReARMed, silent and without a screen): a new game, then a walk through all four levels of the
Underworld and into the caves past it, steered by the values themselves.

- In all 15 moments kept, his spot is on the disc's own ground, within a hundredth of a metre, though the game had moved the five levels by five
  different amounts (`run.test.ts`, `SR_RUNS`).
- Over 44 straight walks he went the way his turn says. The first reading of it was mirrored; the run showed it.
- Before the new game started, at the credits, the game had nobody to read of. The app says that is the title.
- His health read 100 of 100,000 all along beside an empty spiral, and his glyph energy 0 of 0 beside "0/0". Neither changed, so neither is proved.
- By hand, in this run's own emulator only, he was given the power to shift. The game offered it but he stayed on the spectral side. Nothing above
  rests on that.

**Run 2** (2026-12-31, the same way): on from run 1's Underworld, through the caves, to the first soul.

- At "Hold Circle to feed" the spiral was empty and his health read 0 of 100. He fed, and it read 21 beside a spiral part filled. The game made that change.
- Once he had left the room of the Underworld's warp gate, the game's marks said that gate is lit, and the Underworld and the caves are visited. Before, neither.

**Run 3** (2026-12-31, the same way): a shared save, from [MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs) (from 2001; the card is sha1
`7622708b6017445b07cbaae7706045ac60ffcc2e`), loaded by the game's own menu, walked to the first warp gate, through it, and into the material realm and back.

- **Read as in the save:** every power, glyph, upgrade, gate and place read from the running game, and Next, are as they are in the card's own file, in all 19 moments.
- **Glyph energy** read 99 of 99 beside "99", where the new game read 0 of 0 beside "0/0". The game's own upgrades come to 52, so somebody had raised it.
- **Health** read 100 of 100 beside a full spiral of one coil, and on the material side 400 of 400 beside one of four. That looks raised too: the program gives a coil for every five upgrades, so four upgrades leave him with one.
- **Upgrades:** four are marked as found, his count says four, and the ring that the pause shows is four parts of five full.
- **Powers and glyphs:** he carries the Soul Reaver, and the ring of glyphs has the shift and six more, as many as are read. The new game's had the shift alone. The other powers weren't used.
- **Warp gates:** nine read as lit. The one that the first gate opened on is among them.
- **The other side:** the world went from green to grey and back as the reading said, and his spot is on the ground of that side.
- None of these values was written by us, in any run but at the end of run 1.

**Not seen in a run:** an upgrade, a glyph or a power being got, a fight won ([Caveats](#caveats)).
