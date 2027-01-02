# Spyro the Dragon

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Spyro the Dragon](README.md) | `SCUS-94228.c56eb4ee` (shared saves) | 3D mesh + 2D · single | pan/zoom, 2D rotate, 3D tilt | player (heading+room), enemies (dots) | exits, items, objectives, POIs, auto-hide, wayfind, notes | counters; missions (main+side+collectibles) | ref (6), chips, wayfind UI |

**4 stars: 80%**

Map 20 of 30, Items 2 of 2, Missions 5 of 7, Manual 12 of 14, Chat 2 of 3

Not in this game: Rivals and other players (Nobody races you); Tap a stair to change floor (Levels have no floors to change); Items carried (Spyro has no bag: what he finds is only counted); Equipment (Spyro wears and wields nothing); Level and experience (Spyro has no level); The game's own pictures (Spyro has no bag: what he finds is only counted); Tap an item for what it does (Spyro has no bag: what he finds is only counted); Where to find each item (Spyro has no bag: what he finds is only counted); Show an item on the map (Spyro has no bag: what he finds is only counted); Optional bosses (Every boss belongs to a world)

<!-- mabel:game-support:end -->

`docs/specs/spyro-the-dragon.md` has the criteria.

## Builds & Asset Extraction

| Disc | Build id | What was read here |
|---|---|---|
| US | `SCUS-94228.c56eb4ee` | A copy whose `SCUS_942.28` is sha1 `84e3728ab94720d0873e2514adf4aade4935e0c5` and `WAD.WAD` `ab68001377ea93fb309a5c2a35e772c9d1f57e0b`, both as open-spyro names them |

Two copies of the disc are pinned. They differ in 19 bytes, the repair codes of one sector of 281,270 (sector 220,725), whose data and own checksum are right in both:

- ours: sha1 `1e08ae8df01acf7ee5d9cb6931b5f8c1bc905fcb`, by `mabel drive sha1` on the image (2026-12-31);
- the one Redump lists: sha1 `cf3ce6bedeb89dfbc40990336180f3b9b0f40d9f`, by `mabel drive sha1` on our image once that sector's codes were worked out anew
  from its data (2026-12-31, by a tool of our own).

The whole build, 37 parts then, took 17 s in the app's sandbox on the gaming PC (2026-12-31) and is 32 MB. With the six parts of pictures it is 43 parts and 33 MB (2027-01-02).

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
| Which bosses are beaten | The mark on what each one carried. Toasty is two things: the first takes two hits, hands over to the second and stays about unseen, and the second takes the last hit and has the mark |
| Who is about | A list of records, with where each stands, what it does and from how far it is drawn. One drawn from nowhere isn't there to be seen yet: 26 enemies of Wizard Peak and Metalhead begin so |

A level is one part of the disc's big file, all 35 alike: the picture memory, the world in pieces (a rough shape for the distance and a fine
one), the ground as triangles, the portals, the shape of each kind of thing in it, and a record of 88 bytes for each thing that stands in it. The sky is a dome round the level and isn't drawn.

The enemies' pictures are drawn from those shapes as the maps are built: 65 kinds and the 6 bosses, each in the frame its first level starts it in, with the level's own pictures and
light, and the shine on armour laid on as the game does. Eight that start asleep, lying down or out of sight are drawn in another of their own moves. The disc has
one figure, face for face, for more than one kind five times: the big gnorc in a dress and the one in red; the one on his hands and the one who kicks; the three blue wizards;
the two green wizards with their ground, one of them larger; and the armoured gnorc with a staff and the one who gives orders. So 65 kinds are 59 figures. Left out are the whirl of wind round two of them, and flat signs that turn to who looks.

## Map

Render is the level itself from above, north up: the fine shape with its own pictures and the light the game lays over them, up to
where the console stops at white. Ceilings, and the undersides of anything, are left out, as the game doesn't draw them from there either. Outline is the ground
the game would let him stand on, in its own straight edges.

What lies over ground he can walk on opens while he is under it: a cave, a tunnel, the rooms of a castle.

The enemies are where they are now, from the game's own list, each marked by its own picture, and tapping one, or a boss, says how to beat it. The game gives them no names, so those are ours. The Map can be shaded by height.

Pins are gems with their worth, chests, rocks and plants with what is in them, enemies with treasure, the bosses, dragons, egg thieves, extra lives, the key,
portals, ways back, whirlwinds, balloonists with what they ask, and a flight level's targets. All but the last five are ticked by the game's own marks.
In every level the pins add up to what the game says is there: 14,000 treasure in all, 1,500 of it paid by the flights, 80 dragons and 12 eggs.

## Vitals, Inventory, Missions & Reference

The strip along the top has the level and what is found of what there is in it. Items has the whole game's counts, lives and Sparx, and a list by
level of treasure, dragons and eggs, of the levels he has been in.

Missions goes from world to world: each level in the game's order, the boss, the flight, then the balloonist with what he wants; where he asks for treasure, the flight comes before the boss. A step is crossed off by
the game's own marks: he came home from the level by its whirlwind or has all of it, the flight has paid once, the boss is beaten. A world is told once
he has been in it, and in the last one each level once its gate opens. What only a full count opens stands on its own at the end.

A level holds Next only until the balloonist's price is met. Short of it with this world's levels done, Next leads to what was left behind, here and in the worlds before, that holds what he wants.

Side Quests has one quest for each level: everything in it, or all four kinds of a flight, with the way to its portal. Beside them is what is left where he stands, and what the balloonist still wants.

Reference has how it all began, the story so far, who is who, How to Play, what the screen shows, and one list of
the enemies and bosses by picture, with where each is and how to beat it. It opens on the world he is in, and can be picked by world and by who is a boss. It is built with the maps. An enemy is in that list once he has been in a level it is in; the game keeps no note of who was met, so none is ticked. Which hit works on whom, how many
a boss takes and where he takes them are from the game's code; what they look like, and the ways through the levels, are in our own words from open-spyro, the disc's
own list of what stands where, and darkspyro.net's walkthrough, read for facts.

The chat has four questions of the game's own, each where it fits: how to beat the boss of this level, what the balloonist still wants, what beats the enemies here, and what is left. What
Reference says of the level goes with them.

## Caveats

What ships before a screen has shown it, a line each. [Limitations](#limitations) has the detail.

- **Enemies on the Map** (untested): where they are and which way they face, live. That matches the game's screen in three runs, in Artisans and Tree Tops, and one that was beaten left at once. Nobody has watched them on the Map while playing.
- **How to beat an enemy** (untested): what hurts each is from the game's code, but nobody has tried each in play.
- **The story** (untested): how it all began and the story so far haven't been held against the game's own scenes.

## Limitations

- **Not tracked:** which targets of a flight are done. The game counts them by kind and marks no single one.
- **Not shown:** fairies, Sparx's butterflies, and what stands about for show. Only the levels themselves are drawn.
- **Not shown:** the sky, water that moves, and the few pieces of a level that move, change shape or change colour. They are as the level starts.
- **Can be wrong:** the pins of enemies with treasure, and of egg thieves. They are where these start.
- **Can be wrong:** a gem that something else has to give up first. Its pin is there from the start, and says so.
- **Can be wrong:** a hill or a roof opens by how high he is, all of that height at once, not only the part over him.
- **Can be wrong:** Outline shows as ground what a glide reaches only from somewhere else in the level, or leaves out a ledge with nothing on it.
- **Can be wrong:** not seen in play yet: going from a home into a level by its portal, and coming home by the whirlwind.
- **Can be wrong:** not seen in play yet: a chest's, an egg's and an enemy's pin being ticked, Sparx gaining colour, a key, a flight, a balloonist, a boss, and a hill or roof that opens over him.
- **Can be wrong:** the key's tick while the game is on its way from one level to another.
- **Not supported:** the European and Japanese releases, and the remake.

## Verification

- **Shared saves of finished games** (2026-12-31): 3,396 marks of three games with every dragon, egg and gem found, against the pins. All are set but for
  10 of extra lives, which nobody has to take.
- **The program** (2026-12-31): every address in the routine that uses it, on the disc (`disc.test.ts`).
- **Every level** (2026-12-31): treasure, dragons and eggs on the Map against the game's own numbers, all 35 equal; the gems, dragons, keys and locked
  chests on ground that is drawn, but for one gem over a pit; he starts on a drawn face in every level he walks in.
- **Runs of the game** (2026-12-31, the US disc in RetroArch, with no input chosen from the screen). A new game: the title and what it plays by itself, the first scene,
  play, a dragon talking and a pause are told apart; he starts where the Map has him; facing north, east, south and west is right; the first dragon is counted
  as he is touched and his pin ticked; three gems picked up tick those three pins, one by one, and the counts are the game's own.
- **A shared save further on** (2026-12-31), a game with 79 dragons in Tree Tops: all 12 rows of two worlds in the game's own lists equal what is read, treasure, dragons
  and eggs; every level but Tree Tops and Gnasty's Loot is over; a fall takes a life off, and he is back where the level starts.
  The card is `Individual Games/Spyro the Dragon/SCUS-94228/SCUS-94228-1.mcd` of [MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs)
  (sha1 `273663402c89720c9a8ccbb94f75cb2463480413`). `SCUS-94228-2.mcd` beside it (sha1 `9ec25f1750ac122d2c6b280ee4f270891952153b`), with all 80 dragons, is the next run's.
- **Leaving a level, and a second shared save** (2026-12-31, on the gaming PC, no input chosen from the screen). The save with 79 dragons was left from the pause menu: the pause,
  the loading and then play in Beast Makers are told apart, and the Map has him beside the portal to Tree Tops, where the game has put him. The save with 80 dragons loads and is played
  in Artisans: the pause shows the 80 dragons, 12 eggs, 100 treasure of this level and 4 lives that are read. The 14,000 treasure in all that is read wasn't on the screen.
- **Enemies** (2026-12-31): read from the console's memory as two of the runs above saved it, and held against the picture of the same moment. In Artisans the two gnorcs
  on the hill, and in Tree Tops the big one on the left and the small one behind on the right, are where they are read, and the two on the hill face each other as read. They move while the game
  runs and stand still while it is paused. In a third run, on the gaming PC, he walks at the small one breathing fire: as it goes up in smoke on the screen, it is gone
  from what is read, 24 enemies and then 23.
- **What shuts a way** (2026-12-31): for every portal of the six homes, whether he can walk to it as the disc has the ground at first, and which piece of ground moves in front of it. Four need something
  done first: Toasty, Sunny Flight, Night Flight and Icy Flight. What it takes is from open-spyro's code, the walkthrough and the disc's list; it hasn't been tried in play.
  Two things rest on the walkthrough alone: that the portal to Icy Flight lies past the doorway the two big ones fill, and that the one to Wild Flight is down the well.
