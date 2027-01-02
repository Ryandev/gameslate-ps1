# Suikoden II (US)

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Suikoden II](README.md) | `SLUS-00958.9eaa9ae8` (shared saves) | Textured 2D · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, auto-hide, wayfind, notes | —; missions (main+side+collectibles) | ref (1), chips, wayfind UI |

**2 stars: 41%**

Map 11 of 26, Items 2 of 9, Missions 2 of 6, Manual 3 of 14, Chat 1 of 3

Not in this game: 3D tilt (Each place is drawn flat, seen from one side); Height shading (Each place is drawn flat, with its height painted in); Other floors shown faintly (No screen lies under another); Enemies (Nearly every enemy is met at random, and is not there to see before the fight); Enemy pictures (Nearly every enemy is met at random, and is not there to see before the fight); Rivals and other players (Nobody races you); Optional bosses (Every big fight belongs to the story); Timeline or best results (Nothing in the game happens at a set time, and we found no best results it keeps)

<!-- mabel:game-support:end -->

Every place and the World Map as the game draws them, the party, the story, the 108 Stars, who can join now and what can be missed for good, read live from the US
release. Runs from one shared save were compared with the game's screen (Verification). **No whole story has been played beside it.**
`docs/specs/suikoden-ii.md` has the criteria.

## Builds & Asset Extraction

| Disc | Build id | What was read here |
|---|---|---|
| US | `SLUS-00958.9eaa9ae8` | A copy whose `SLUS_009.58` is sha256 `7775119b84e9467a510a62f31543cc346b112a5b788943d535f28179b657f7d1` |

The copy read here is sha1 `5a1c6314fb79c2cdab90ccae72f1e7e6fcb89cc4` (`mabel drive sha1`, 2026-12-31).

The standard copy, the one Redump lists, is sha1 `123ad3a15b3f634afd2ba0144405f9d156417907` (`mabel drive sha1`, 2026-12-31, on the copy made as said next).

Ours is the standard one but for the optional checksum of its 57,203 video and sound sectors, which is zero on the standard copy and which the game never reads. With those cleared the two are the same.

The whole build, 172 parts, took 600 s in the app's sandbox on a busy laptop (2026-12-31) and is 60 MB.

### Where it's from

Decomp search (2026-12-31), by name and by serial: no decompilation of the game in C exists.

| Source | Licence | What was taken |
|---|---|---|
| The player's own disc | | The program was read for where it keeps things and for what it asks of the save; the scripts for doors, treasure and who joins |
| [opensuiko](https://github.com/juhuanan/opensuiko), commit `283abf3014db` | MIT | How the first game's places, ground, pictures and World Map are laid out, which the second's follow in part |
| [retro-save-docs](https://github.com/RodrigoFNascimento/retro-save-docs), commit `b8d35e12fa9c` | CC0-1.0 | The saved game's layout, which it tested by loading saves it had changed; the scripts' orders; names of people and places |
| [suikoden-ii-recomp](https://github.com/alexbeavs-ps1-ports/suikoden-ii-recomp), commit `1f84b845e918` | PolyForm Noncommercial | Facts only: some addresses, each looked for again in the program |
| [gs2-bugfixes](https://github.com/pyriell/gs2-bugfixes), commit `e657ecafebda` | None given | Facts only: where the program does some things, the same way |
| A finished save in [MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs) | MIT | The runs began from it; nothing of it is here |

What is read, where, and how each is known is in the spec's table.

## Map

- **Places:** 76 places and the ten parts of the World Map. A place's screens are its floors. Each is the game's own ground, a pixel for a pixel. People aren't drawn,
  nor what only a scene puts there.
- **Names:** a place has the game's name. Known rooms are named, and the others numbered. The same place at another time of the story is "(later)", and says no more.
- **Outline:** the ground one can come to, by the game's own rule for what is in the way.
- **Pins:** ways out, by where they lead when one first comes; treasure, ticked by the mark that takes it away. What people give isn't pinned.
- **World Map:** its water shows a light the game draws behind it, white at the top of the TV and dark at its foot. Here it is one middle grey.

## Vitals, Inventory, Missions & Reference

- **Party:** a block for each of the six places: who, level, HP and the weapon's level.
- **Stars of Destiny:** the 108, ticked once they have joined. Nobody is named before the player has had them along, or has heard their name where they can be asked.
- **Missions, who can join:** 64 of the Stars, those who join only when asked, by where they are and never who. What they want is behind Show how, and is what the disc's own
  scripts ask. While the story keeps somebody from it, the row says so, and that nothing is lost.
- **Missions, "Don't miss":** nine things that are over for good at some turn of the story, each shown only while it can still be had, the hunt a place at a time. An answer that loses somebody is told beside that person. No row says why.
- **The story:** Main Quests has it in 195 steps, and Next the one to do now: the place, and the one thing that isn't plain there. An answer in Tinto opens one of two roads,
  and only that one's steps are shown. Each step ends by a mark of its own, the one the scripts set as it is done, and by nothing later, so a mark that came early moves
  nothing. 26 steps are asked for by nothing later in the scripts, so somebody could pass them by: those end too by the mark that shuts them, or by the next step that is asked for. A step is told once all before it are over. It names nobody the player hasn't heard of, and never the Hero's two friends. `story.disc.test.ts` holds each to the disc:
  its mark, its place, its turn, who and where it names, the way on the World Map.
- **Reference:** How to Play.

## Caveats

What ships before a screen has shown it, a line each. [Limitations](#limitations) has the detail.

- **The story’s steps (untested):** all but two of the 195. Those two were seen to tick as their scenes ended, on a card put back to before them (Verification). The others' ends
  are the marks the disc's own scripts set, and a finished save shared online has every one of them on one of the two roads, but for those after the last fight.
- **The other road in Tinto (untested):** the finished save took the first. This one is held to the scripts alone.
- **Joining (untested):** all but one of those who can join. One was seen to come in, and the count of Stars went up as they did. The others are read the same way, from finished saves.
- **War battles (untested):** no run has met one, so neither what Mabel shows during it nor who is lost by it has been seen.
- **Duels (untested):** no run has met one.
- **Cook-offs (untested):** no run has met one.

## Limitations

- **Not tracked:** whether a menu is open.
- **Not tracked:** whether the chests in the Highland camp, the Muse-Highland Checkpoint, Rockaxe Castle and L’Renouille can be come back for. The disc's scripts don't say it plainly,
  so "Don't miss" has no row for them: open them as you pass.
- **Not shown:** what is in the bag and what anybody wears, nor what magic is left.
- **Can be wrong:** three of those who can join show under "Waits for something" even when they would come, and their rows say to go and ask, for what they wait for no screen of the game says: how well
  somebody likes the Hero (Banner's inn), how often the party ran from fights (Radat), and who counts as a woman (Kuskus).
- **Can be wrong:** the story's advice: what to bring and how to win.
- **Can be wrong:** a Star who is lost later keeps their tick, for they did join. The game's stone shows them darkened.
- **Can be wrong:** what no run has met: somebody who walks behind, and what Caveats names.
- **Can be wrong:** the shops and furniture on the headquarters' maps. They are drawn from the start, and some come only as the people who keep them join.
- **Not supported:** a copy of the disc with neither of the two sums above, and any other region's.

## Verification

- **2026-12-31, live on the PC** (RetroArch, headless; the disc above), from a finished save shared online (`SLUS-00958-1.mcd` of MemCard-Pro-Packs on GitHub,
  sha1 `c9c8b02a98687749c4c3ea10372e301293b6ec37`), with the party put elsewhere on the card. Beside the screen: Forest Village and a lakeside town walked in; the World Map
  in two parts; a fight, with the health in it; the potch, the levels and health of all six, the play time.
- **The same day, for what is held and who has joined** (the card changed: two Stars and one town taken off it, the headquarters at level 3, one chest shut again, one bird
  out of its nest):

| What the game showed | What Mabel read |
|---|---|
| The stone tablet: 30 names on two of its pages, 28 lit and 2 darkened | The 30 as joined, the two marked apart in the memory too |
| The Unicorn Woods: a chest opened, "You got Gauntlet". The one beside it stayed shut | That chest's mark went on as it opened, the other's stayed off |
| Luc by the tablet says that his job is done, which he says at one turn of the story alone | That turn's mark is on |
| The menu's first ten things, with their counts | The same ten in the same order, and the Gauntlet come in |
| A bird on the ground | The mark that puts it back in its nest is off. Putting it back wasn't seen |
| Viki's list of places to go: its first ten towns | The ten as come to. The page with the one taken off wasn't opened |
| The headquarters grew as the party came into its hall, and a guard stands in the passage below who comes only at level 4 | Level 3, then level 4 as they came in |

- **The same day, for the story,** in the emulator's PlayStation core by itself on the dev machine, with no window and no sound. The card is the same finished save, put back: every
  mark that can't be set before a step was taken off it, by the disc's own scripts, and the party stood beside where that step's scene begins. The scenes then ran by themselves:

| What the game showed | What Mabel read |
|---|---|
| The fort after its battle, the talk there to its end | Next went from the battle to the step after it |
| The guards at the gate in Two River let the party by | Next went from the letter to the step after it |
| Max in South Window says he comes along | The Stars went from 107 to 108 once he had, and not while he still talked |
| Coronet's item shop: Medicine for 100 bought out of 5000 potch | 5000, then 4900 |
| A fight on the World Map, six in the party | The six names and healths of its list. Nobody was hurt in it |

`places.disc.test.ts`, `recruits.disc.test.ts` and `story.disc.test.ts` read the player's disc (`SUIKODEN_II_ROM`), and the last a memory card too (`SUIKODEN_II_SAVE`).
