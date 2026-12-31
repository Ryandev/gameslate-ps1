# Legacy of Kain: Soul Reaver

Not in the plugin's lists yet: the first maps come from the disc and the reader is written, but no run on the game has shown a live
value (Limitations). `docs/specs/soul-reaver.md` has the criteria.

## Builds & Asset Extraction

| Disc | Build id | What was read here |
|---|---|---|
| US | `SLUS-00708.3773b4d3` | A copy whose image is sha1 `a7b4a52966db2576995c7b8236ca6d472dc33bcb` (sha1sum of the one .bin, 683,030,208 bytes), as Redump's list has it; its `SLUS_007.08` is sha1 `f6843694a39d6cf357c3c466f22c5f1ed95b80dd`, the very program soul-re's table is for |

### Where it's from

| Source | Licence | What was taken |
|---|---|---|
| The player's own disc | | Its program was read for each address; its levels for the maps |
| [soul-re](https://github.com/fmil95/soul-re), commit `5083683fa10b` | MIT | Facts only, no code: where this release keeps its values, what they mean, and how the archive and a level are laid out. It is a decompilation, chiefly of a prototype, so its licence covers its authors' work and not the game's |
| Public guides | | What players call the first places, and how many of each thing there is to find |

### What is known, and how

No run has shown any of it yet.

| What | Where it's from | How sure |
|---|---|---|
| Health, its coils, the upgrades found, what he can do, glyph energy, the side he is in | One block of the game's own, from `0x800d5670` | Read in this program: the routines that start his health, raise it and give its most use these places and the 100,000 a coil |
| Which level he is in, and his spot and turn | His own record, which the game's at `0x800d1010` points to | Read in this program: the routine that shifts him, and the one that answers for his place and turn, read them there |
| How far a level has been moved | The first tree of faces of the level, from the list of loaded levels at `0x800d1984` | From soul-re: the game moves that number with the level, and on the disc it is 0. A run must show it |
| What he holds, by its kind (not read yet) | `0x800d5664` | 42 places in this program read it. What each kind is, a run must show |
| What he has found for good (not read yet) | One bit for each thing placed in the world, in the save the game keeps in memory: its blocks start where `0x800d5a28` points | This program's routine that sets a bit walks those blocks and stops at 832 bytes, as soul-re has it. The disc's upgrades each have a number of their own below that |
| Whether a game is played | `0x800d1182`: 0 played, 4 a menu, 6 paused | From soul-re. What it says on the title isn't known |

## Map

- **Places:** the first six: the Underworld, the Lake of the Dead, Raziel's Stronghold, the Necropolis, Melchiah's Lair and his Fortress, 62 of the disc's
  371 levels. All 371 join through their gates into one world, but for one piece of two.
- **Both sides:** the game keeps one set of faces and moves some corners when he shifts. The Map has both, and shows the side he is in.
- **Water** is blue. He can't stay in it on the material side until he has learnt to swim.
- **Names:** the game's files name no place, so these are what the public guides call them. Which of the files called `skinnr` are the lair and which
  the fortress is taken from their gates: they are two pieces that don't meet. A run must show it.

## Limitations

- **Untested in play:** every live value. The game gives no state until a run has shown them (SR-01).
- **Drawn too much:** the tops of rocks and walls he can't climb, where they are flat and solid.
- **Drawn as the game begins:** ground that comes or goes with the story is as it is then, and blocks, doors and moving floors aren't drawn.
- **One seam:** two caves of the Necropolis that lead into each other lie apart on the Map. The game's own world doesn't close there.
- **Not shown yet:** the rest of the world, ways out, what can be found, the story, what he has learnt, and the pictures of the ground.
- **Not supported:** any other region's release.

## Verification

None on a running game yet. `places.disc.test.ts` reads the player's disc (`SR_DISC`).
