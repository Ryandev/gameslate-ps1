# Spyro the Dragon

Not in the plugin's lists yet: every level's map comes from the disc and the reader is written, but no run of the game has shown a
live value (Limitations). `docs/specs/spyro-the-dragon.md` has the criteria.

## Builds & Asset Extraction

| Disc | Build id | What was read here |
|---|---|---|
| US | `SCUS-94228.c56eb4ee` | A copy whose `SCUS_942.28` is sha1 `84e3728ab94720d0873e2514adf4aade4935e0c5` and `WAD.WAD` `ab68001377ea93fb309a5c2a35e772c9d1f57e0b`, both as open-spyro names them |

The copy's image is sha1 `1e08ae8df01acf7ee5d9cb6931b5f8c1bc905fcb` (sha1sum of the image); Redump's record of the disc is
`cf3ce6bedeb89dfbc40990336180f3b9b0f40d9f` (Redump, disc page), for an image of the same size. The files in it are the
same. In this copy the optional checksum of every video and sound sector (187,705 of the 281,270 sectors) is filled in. Suikoden's copy became the listed one
with those cleared; this one doesn't (it gives `c2f1858207c1ed8393390ac149b3736678d312f9`, by a script of our own), nor in any of 262,144 mixes of clearing them
by file, or of the empty sectors at the end in another form. So the listed sum is not known to be of this program, and only this copy's is to be pinned.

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
| Which levels he came home from | A mark for each, set by the whirlwind home alone: not by leaving from the pause menu, nor after a flight |
| Which bosses are beaten | The mark on what each one carried |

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
level of treasure, dragons and eggs, of the levels he has been in.

Missions goes from world to world: each level in the game's order, the flight, the boss, then the balloonist with what he wants. A step is crossed off by
the game's own marks: he came home from the level by its whirlwind or has all of it, the flight has paid once, the boss is beaten. A world is told once
he has been in it, and in the last one each level once its gate opens. What only a full count opens stands on its own at the end.

Side Quests counts what is left in each level he has been in, with the way to its portal, and what the balloonist still wants.

Reference has How to Play, who is in a level by what beats them (once he has been there), and the bosses, each behind a nudge. Which hit works on whom, how many
a boss takes and where he takes them are from the game's code; what they look like, and the ways through the levels, are in our own words from open-spyro, the disc's
own list of what stands where, and darkspyro.net's walkthrough, read for facts.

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

- **Shared saves of finished games** (2026-12-31): 3,396 marks of three games with every dragon, egg and gem found, against the pins. All are set but for
  10 of extra lives, which nobody has to take.
- **The program** (2026-12-31): every address in the routine that uses it, on the disc (`disc.test.ts`).
- **Every level** (2026-12-31): treasure, dragons and eggs on the Map against the game's own numbers, all 35 equal; the gems, dragons, keys and locked
  chests on ground that is drawn, but for one gem over a pit; he starts on a drawn face in every level he walks in.
- **No run of the game.** Nothing live has been seen: not a value, not his spot on the Map, not a tick.
