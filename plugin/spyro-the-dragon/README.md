# Spyro the Dragon

Not in the plugin's lists yet: every level's map comes from the disc and the reader is written, but no run of the game has shown a
live value (Limitations). `docs/specs/spyro-the-dragon.md` has the criteria.

## Builds & Asset Extraction

| Disc | Build id | What was read here |
|---|---|---|
| US | `SCUS-94228.c56eb4ee` | A copy whose `SCUS_942.28` is sha1 `84e3728ab94720d0873e2514adf4aade4935e0c5` and `WAD.WAD` `ab68001377ea93fb309a5c2a35e772c9d1f57e0b`, both as open-spyro names them |

The copy's image is sha1 `1e08ae8df01acf7ee5d9cb6931b5f8c1bc905fcb` (sha1sum of the image); Redump's record of the disc is
`cf3ce6bedeb89dfbc40990336180f3b9b0f40d9f` (Redump, disc page), for an image of the same size. The files in it are the same, so the difference lies
outside them. Which sums a build is known by is settled when the game is listed.

The whole build, 35 parts, took 32 s in the app's sandbox on a shared laptop (2026-12-31) and is 30 MB.

### Where it's from

Decomp search (2026-12-31), by name and by serial:

| Source | Licence | What was taken |
|---|---|---|
| [open-spyro](https://github.com/theMagicalKarp/open-spyro) | CC0-1.0 | Rebuilds this very program byte for byte. Where the game keeps things and what their values mean, the kinds of things by number, and how a level's file is laid out |
| [spyro1-reverse-engineering](https://github.com/C0mposer/spyro1-reverse-engineering), [Spyro-Level-Viewer](https://github.com/FunCrafter1234/Spyro-Level-Viewer) | None given | Nothing |
| [Spyro-Scope](https://github.com/FranklyGD/Spyro-Scope) | GPL-3.0 | Nothing here; for the later games it is facts only |
| [spyro2-decomp](https://github.com/marcovoc/spyro2-decomp) | CC0 | Nothing yet: the European release of the second game |

Everything on the Map is read from the player's disc as the maps are built. Written here are the names of levels, the game's numbers for
them and for kinds of things, and what a balloonist asks for.

### What is known, and how

Each address is found again on the player's own disc, in the routine of the program that uses it for that thing (`disc.test.ts`).

| What | How the game keeps it |
|---|---|
| What the game is doing | One number: play, a load, a pause, its lists, a dragon talking, a flight's end, the balloonist, the title, a scene. While the title plays by itself another number says so |
| The level | Tens for the world and ones for the level, and its place in every list |
| Spyro | His spot, 16 units to a step of the ground, and which way he faces, 4,096 to a circle from the east, against the clock |
| Lives, Sparx | Sparx is the health: three hits, gold, blue, green and gone |
| Treasure, dragons, eggs | One count of each for the whole game and one for each level, with what there is in each level in the program itself |
| Each thing taken | A bit for every thing of every level, by its number in the level's own list; it is part of the save. A gem's is set as its worth is counted, an enemy's as its gem is, not as he falls |
| The key | One number, for the level he is in: none, held, used. It is lost as a level loads |
| Which levels he has been in | A mark for each |

A level is one part of the disc's big file, all 35 alike: the picture memory, the world in pieces (a rough shape for the distance and a fine
one), the ground as triangles, the portals, and a record of 88 bytes for each thing that stands in it. The sky is a dome round the level and isn't drawn.

## Map

Render is the level itself from above, north up: the fine shape with its own pictures and the light the game lays over them, up to
where the console stops at white. Ceilings, and the undersides of anything, are left out, as the game doesn't draw them from there either. Outline is the ground
the game would let him stand on, in its own straight edges.

What lies over ground he can walk on opens while he is under it: a cave, a tunnel, the rooms of a castle.

Pins are gems with their worth, chests and rocks with what is in them, treasure that something carries, dragons, egg thieves, extra lives, the key,
portals, ways back, whirlwinds, balloonists with what they ask, and a flight level's targets. All but the last five are ticked by the game's own marks.
In every level the pins add up to what the game says is there: 14,000 treasure in all, 1,500 of it paid by the flights, 80 dragons and 12 eggs.

## Vitals, Inventory, Missions & Reference

The strip along the top has the level and what is found of what there is in it. Items has the whole game's counts, lives and Sparx, and a list by
level of treasure, dragons and eggs, of the levels he has been in. Missions and Reference are for round two.

### Round two

1. **A run on the PC first** (below), then the lists.
2. **Missions:** the way from world to world, with what each balloonist asks as its count (10 dragons, 1,200 treasure, 5 eggs, 50 dragons, 6,000 treasure);
   the last home's gates (Gnorc Cove left and a dragon freed there, Twilight Harbor left, and for the last level every gem, dragon and egg before it);
   and each level's treasure, dragons and eggs as things to finish. The game's own mark for a level that was left is found (`g_abLevelExited`).
3. **Items:** one row a level with all three counts, so that a short one stands out, and the home it belongs to.
4. **Reference:** the moves, what each colour of gem and of Sparx means, chests and what opens them, each kind of enemy by flame or charge, the fights and the flights.
5. **Flight targets that tick:** the game counts eight of each of four kinds and marks no single one in the save. Whether the live marks tell them apart is to be read in the program.
6. **The second and third game** start from `plugin/spyro/`, which has nothing in it of the first alone; how far their files differ is not looked at.

### One short run on the PC

With a shared save of the middle of the game, silent, pictures beside what is read:

- the disc's id; the title and what it plays by itself; a load; a pause; the lists; the balloonist; a dragon talking;
- in a home: his spot against a landmark, facing north, east, south and west; the save's counts against the game's own lists, level by level;
- one gem of each kind, one chest and one enemy's gem taken: each pin ticked, the counts up by its worth;
- one hit taken and one butterfly eaten: Sparx down and up; a life lost;
- a level with a key: the key taken, its chest opened;
- a tunnel in Stone Hill: the hill opens over him and closes behind him;
- a flight: his spot, and that the strip doesn't jump.

## Limitations

- **Not tracked:** which targets of a flight are done. The game counts them by kind and marks no single one.
- **Not shown:** the enemies, fairies, Sparx's butterflies, and what stands about for show. Only the levels themselves are drawn.
- **Not shown:** the sky, water that moves, and the few pieces of a level that move, change shape or change colour. They are as the level starts.
- **Can be wrong:** treasure that is carried, and egg thieves. Their pins are where they start.
- **Can be wrong:** a gem that something else has to give up first. Its pin is there from the start, and says so.
- **Can be wrong:** a hill or a roof opens by how high he is, all of that height at once, not only the part over him.
- **Can be wrong:** Outline shows as ground what a glide reaches only from somewhere else in the level, or leaves out a ledge with nothing on it.
- **Can be wrong:** the key's tick while the game is on its way from one level to another.
- **Not supported:** the European and Japanese releases, and the remake.

## Verification

- **The program** (2026-12-31): every address in the routine that uses it, on the disc (`disc.test.ts`).
- **Every level** (2026-12-31): treasure, dragons and eggs on the Map against the game's own numbers, all 35 equal; the gems, dragons, keys and locked
  chests on ground that is drawn, but for one gem over a pit; he starts on a drawn face in every level he walks in.
- **No run of the game.** Nothing live has been seen: not a value, not his spot on the Map, not a tick.
