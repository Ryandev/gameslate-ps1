# Vagrant Story

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Vagrant Story](README.md) | `SLUS-01040.130240e8` (TAS) | 2D surfaces · per-room | pan/zoom, 2D rotate | player (heading+room), enemies (dots), NPCs (dots) | exits, items, auto-hide, wayfind, notes | items (partial)+game icons; missions (main+collectibles) | ref (6), chips, wayfind UI |

**2.5 stars: 50%**

Map 17 of 30, Items 1 of 8, Missions 3 of 7, Manual 6 of 14, Chat 1 of 3

Not in this game: People (There is nobody to talk to: the people of the story stand only in its scenes); Rivals and other players (Nobody races you); Level and experience (The game has no levels to gain); Timeline or best results (Nothing in the game happens at a set time)

<!-- mabel:game-support:end -->

## Builds & Asset Extraction

- **Supported Build (`SLUS-01040.130240e8`)**: North American PlayStation release (`SLUS_010.40;1` boot executable, 337,920 bytes, EXE SHA-1 `fababcfd…`), with data-track SHA-1 `38c63db6c49a06b91d87cd5a4e31b1ec68fe212c` from `mabel drive sha1` (`2026-12-13`), matched by `ser-pounce/rood-reverse` (`CC0-1.0 Universal`, credited in `THIRD_PARTY_NOTICES.md`) and verified end-to-end against TASVideos `6315M` (295,114 frames, BizHawk 2.9.1 `Nymashock`, `SCPH-5501`) and poked HUD snapshots (`verify/vagrant-story-hud.pokes`).
  - Decomp search (`2026-12-11`): matched `ser-pounce/rood-reverse` (`CC0-1.0 Universal`); excluded proprietary Psy-Q SDK headers (`include/psx/*`) and `lib*` directories.
- **Asset Extraction (`mabel extract-assets vagrant-story`)**: Reads `vs_main_locationZoneMapIds` (`SLUS_010.40` offset `0x3F8CC`), `SMALL/SCEN001..030.ARM` (all 354 official English room titles), `MENU/MENU5.PRG` (the `doors` lock table), `BATTLE/SYSTEM.DAT` + `MENU/MCDATA.BIN` (8 golden `16x16` -> `64x64` lossless WebP HUD/key/sigil icons), `OBJ/*.SHP` with their `.SEQ` and `.ESQ` movements (the 12 pictures of Ref's Characters, drawn from the game's own models: `models.ts`, `portraits.ts`, VS-11), and `MAP/MAP000.MPD`..`MAP511.MPD` to build North-up top-down walkmesh floorplans (`collisionMapSection` + `tileMap`), named doorway & lock-requirement pins (`doorSection` `vs_Warp` + `sectionF` `points`), and auto-hiding treasure chest pins (`section13` keyed to `vs_main_stateFlags.chestsOpened`) across all 29 Lea Monde areas; then every room's picture, from the same `MAP*.MPD`'s faces and its zone's `ZONE*.ZND` textures (`mesh.ts`, `painted.ts`, VS-14).

## Map

- **Geometry & Layers**: Per-room North-up (`+Z` north, `+X` east) walkable tile floorplans (`vector_surfaces`, `per_room` keyed by `mpdId` `0..511`) with their doorways and walkable-perimeter walls, with pan/zoom and 2D rotation.
- **Shaded by height (HEIGHT-01 to HEIGHT-06):** the app shades the ground by its height relative to the player: theirs is always the same mid grey, higher ground is lighter, lower ground darker. The heights come from `collisionMapSection` (`ground.ts`), cell by cell, sloped where the game slopes them; the grey stops changing 1,000 units (about eight tiles) away. The section's second layer is the ceiling, and isn't drawn. The build hands over y up; the game's own runs down.
- **Drawn (VS-14 to VS-16)**: the Map opens on the game's own ground, every one of the 369 rooms seen from straight above in the textures and light of the player's disc; the outline above stays behind the Drawn button. The light is raised where it's dark, there's a soft shadow under every drop, and a pit the game leaves black is a dark tint. No line is painted in. The picture and the outline share one frame (`fitNorthUp`), so everything on the Map is on the right spot in both. What stands more than 160 units over the ground (a ceiling, a tree's top) is cut away; nothing more than two cells (64 units, corner to corner too) past the outline's ground is painted, and what is past it is dark.
- **Building it**: maps built before this version show only the outline: build them again from the cog. The outlines come first, all of them within 20 s on the dev laptop, then the pictures: the whole build takes four to six minutes there by how busy it is, against 21 s before, fills 41 MB (18 MB before), and uses up to 1.1 GB of memory (0.9 GB before).
- **Live Entities**: Ashley Riot's 3D world position (`EntityBase + 0x1C..0x20`, `128` units/tile), 12-bit facing angle (`+0x26`, `headingSign = 1`, `headingOffsetDeg = 180`), active `mpdId` room, plus live undefeated room enemies and NPCs (`vs_battle_actors[1..15]`) as map dots.
- **Enemy health and bosses (VS-12, VS-13)**: a foe in a fight has a bar under its name on the Map, full until it's hurt, a boss too, by the total the fight ends on (`vs_ActorStats.currentHP` and `maxHP`; each body part's own hit points aren't shown). `enemies.ts` lists the bosses: those of a boss guide (Odge's) whose kind the player's disc places in three counted rooms or fewer. Its Shadow is left out: the disc has one kind for them all. An ordinary foe with a boss's name (a later Dullahan, Harpy or Death) has a kind of its own and only the small bar. The game itself shows a foe's numbers only after Analyze; its bar it always shows.
- **Pins**: Room/area doorway warps labelled with the area or titled room their own warp opens on (VS-29; the game's table of area names is not used: the number read for it was the door's place in its room, which put Wine Cellar and Catacombs on doors all over Lea Monde until 2026-12-29) and lock requirement (`Chamomile Sigil`, `Bronze Key`, `Rood Inverse`, `Latch`, `One-way`), treasure chests (`collectedBy: { flag: "chest_<idx>" }` auto-hidden once opened in RAM), and custom player map notes.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters**: Ashley's HP/maxHP, MP/maxMP, RISK (`0..100`), his own STR/INT/AGL (the Status page's ORG column: what he wears isn't added), equipped weapon DP/maxDP and PP/maxPP, learned Grimoire Spells (`0..50`, the menus' four class lists), Weapon Break Arts (`0..40`), and Chain/Defense Battle Abilities (`0..28`) from `vs_main_actions` (`0x8004B9DC`), Battle vs. Peace stance, active room foe count, rooms visited (`0..361`, the rooms the game's own percentage counts), chests opened in this game (VS-19), best chain streak of any game played on the save, and play time (`0x80061074`).
- **What's left (VS-06 to VS-09)**: Grimoire Spells, Break Arts, Chain & Defense Arts and Rooms Visited each open a checklist, ticked by the save's own bits (`vs_main_actions[].unlocked`, `vs_main_mapStatus.roomFlags`) and built from the player's disc (`checklists.ts`, `notes/checklists.json`): where each spell's grimoire is (room chests and foes' drops, `MAP*.MPD`), the kills each Break Art takes, how abilities come, and every counted room by area with the rooms its doors lead from.
- **Keys & Sigils**: All 8 Lea Monde Keys (`Bronze`..`Chest Key`, `0x80061918`) and, under Sigils in Hand, those of the 24 Sigils (`Chamomile`..`Mandrake`, `0x80061920`) Ashley still carries: a sigil is used up on its door, and the save keeps `2` for it then (VS-18).
- **Boss Missions**: 11 major Lea Monde boss milestones, done by what this game's own story values say (`vs_Flags + 0x82`, `+ 0xBB` and three fights' own bytes, VS-20). New Game+ keeps the kill bits (`vs_main_scoredata.enemyKillFlags`, `0x8005FF3C`), so those only say what Ref may tell. The Missions page draws the chapters below in this list's place, so the eleven milestones aren't listed there. Ten are steps; the Iron Golem's fight, off the main way, is in none.
- **Next (VS-24 to VS-27)**: 19 chapters of steps from the manor to the last fight (`walkthrough.ts`), each saying where to go, how, and the key or sigil it takes. Steps tick by this game's own story values, rooms entered, fights won, sigils found and keys held, so New Game+ starts them again. The side areas behind the later keys and sigils (the Iron Maiden, most of The Keep) have no steps.
- **Reference & AI**: RISK, Blade Type/Class/Affinity, and DP/PP combat guide, Lea Monde areas directory, status strip with high-RISK warning tone, live state facts, and contextual prompt chips.
- **Areas reached (VS-23)**: an area is named, in Ref and on the Map, once the game's own map holds it (the registry's `reachedWhen`), so a save far along names them on a new device too.
- **The manual (Ref, VS-01 to VS-05)**: after the pack's own sections, Ref reads like the game's manual (`manual.ts`, text in `manual-text.ts`): Backstory (who you play, the Graylands, Leá Monde, the week), shown from the start; The Story So Far in eight parts, each opening once the save has beaten the first route boss after everything it tells (`enemyKillFlags`, the same bits the boss missions read); Characters, Ashley, Callo, Sydney, Guildenstern and the duke from the start, then each person met on the way once the boss after their first scene is beaten; How to Play, the PlayStation's buttons, the two modes, fighting with Chain and Defense Abilities, RISK, Break Arts and spells, workshops, cubes and keys, saving and containers. Nothing waits on the Iron Golem (its fight can be missed), and nothing tells how the last fight ends: Guildenstern's flag sets at his first form. Ashley's false memory, Rosencrantz's past, the Blood-Sin and Samantha's fate stay in their parts; the rest of the pack's text keeps them back too (VS-05). The text is ours, from the US manual, BradyGames' guide and the English and Japanese Wikipedia, two agreeing for every fact.

## Caveats

What ships with a known gap, in a line each. [Limitations](#limitations) has the detail.

- **Sydney at Ashley’s side (untested):** in the fight they share he should be a friendly dot on the Map, not a foe; no run has stopped there yet. Nobody else is ever a friendly dot: the player's disc puts no friendly person in any room (`enemies.test.ts`), and the people of the story stand only in its scenes.

## What is missing, most useful first

What would help a player most, in that order. Nothing here is begun.

1. Where the next step is, marked on the Map, and a tap on a step to open its place.
2. Every item carried: weapons, armour, gems and things to use up.
3. What each spell, Break Art and ability does, beside how to learn it.
4. The enemies, with what hurts each, where they are and what they drop.
5. How to win a boss’s fight on its card on the Map. The step says it now.
6. Places to save and workshops, marked on the Map.
7. A tap on a way out to open the room behind it.
8. Steps for the places off the main way, such as the Iron Maiden and most of The Keep.
9. The weapon in hand and what else is worn, by name.
10. Whether you hold the key or sigil a step asks for.
11. Where each sigil is, on the sigil itself.
12. Each part of the game’s own screens explained, in the manual.
13. More questions for Chat.

## Limitations

- **Not tracked:** loose consumables, gems, and Workshop storage container contents are not shown in the Inventory slot grids (the grids track all 8 Keys and 24 Sigils).
- **Not tracked:** the end of the last fight: the story's value rises between its two halves and not after the second, so Next stays on its step to the end.
- **Not shown:** which sigils are already used up: Sigils in Hand leaves them out, as the game's own list does.
- **Not shown:** the levels of the seven Warlock spells that have them (Explosion, Meteor and the like): the list ticks the spell once it's learned at all, and says each further copy raises it.
- **Not shown:** pushable puzzle cubes and Cloudstone platforms are not drawn on the rooms, neither in the pictures nor in the outlines; nor are treasure chests in the pictures (their pins show them).
- **Not shown:** in the pictures, the forest's mist, light shafts, and the mark the game puts on a door; the ground at the forest's exits is pale because the game paints it so.
- **Not shown:** a picture per Key or Sigil: every Key shows the menu's one key glyph and every Sigil its one sigil glyph (`BATTLE/SYSTEM.DAT`), told apart by name: no picture per key or sigil is known on the disc (`MENU/MCDATA.BIN`, where the audit suggested looking, holds only the memory-card save data, 0xBE0 bytes, per `rood-reverse`'s `saveData.h`).
- **Not shown:** the characters' pictures on maps and pictures built before 0.4.38: build them again from the cog.
- **Not shown:** the prologue's wounded Wyvern as a boss: it's no boss in the guide, so it has only the small bar.
- **Can be wrong:** a room Next asks for, entered earlier than the story sends you there, counts as done.
- **Can be wrong:** a picture is the room as the disc has it: water and torchlight stand still, and what a scene changes in a room isn't shown.
- **Can be wrong:** a room with one floor over another shows the ground of the outline, and what's within 160 units over it.
- **Can be wrong:** a spell's grimoire names every sure place but at most three foes that only sometimes drop it; a foe the story brings in late, or takes away, isn't told apart.
- **Can be wrong:** Sydney's dot in the fight at Ashley's side ([Caveats](#caveats)).
- **Can be wrong:** the grey can step slightly where a slope meets a ledge at a corner.
- **Can be wrong:** a slanting wall that the game keeps as cells is a small staircase on the shaded map.
- **Not supported:** Japanese (`SLPS-02377`) and PAL (`SLES-02754` / `02755` / `02756`) releases.

## Verification

- **Verified (`2026-12-12`, `SLUS-01040.130240e8`)**:
  - **TASVideos `6315M`** (Darko, BizHawk 2.9.1 `Nymashock`, disc hash `074DD6D9`, 295,114 frames): replayed from Sony boot (`600`) and title (`1800`), opening cutscenes (`3600..18000`), Wine Cellar (`24000..30000`), Sanctum Golem fight (`60000`), Abandoned Mines B1 (`90000`), Snowfly Forest (`120000`), Town Center East (`150000`), Limestone Quarry (`180000`), Great Cathedral B1/L3 (`210000..270000`), Great Cathedral Dome (`285000`, catching `MAP100..102` `sceneId = 0 -> 12`), Guildenstern Form 1 & Final Form (`290000..293000`, bits `171` & `173`), white-out transition (`294500`), and ending cutscene (`295100`).
  - The replay's snapshot folders (`SLUS-01040.130240e8/535158e5bdbc-bizhawk-2.9.1-bios-10155d8d` and its `-poke-72568d7b` sibling) record `dataTrackSha1` `38c63db6c49a06b91d87cd5a4e31b1ec68fe212c` in `run.json`, the pinned sha1. The RetroArch attract folders predate `dataTrackSha1` and record none.
  - **HUD poke run (`verify/vagrant-story-hud.pokes`)**: resumed `6315M` at frame `60000` (`HP 115·250`, `MP 53·53`, `RISK 41`) and poked `0x8011fa58=222`, `0x8011fa5c=37`, `0x8011fa60=77` (`vs_battle_characterState -> stats`); BizHawk's HUD digits and bars redrew `HP 222·250`, `MP 37·53`, `RISK 77` at frames `60040..60130`.
  - **Attract run (`2026-12-11`, RetroArch `pcsx_rearmed`, 3,600 frames)**: verified `SLOT0_SIGNATURE`, intro/title gating, and VSync counter `0x80030FE8`.
- **Shared-save runs (`2026-12-28`, `SLUS-01040.130240e8`)**: eight memory cards of one casual playthrough shared at [Retro Maggedon](https://retromaggedon.com/index.php/vagrant-story-ps1-save-files/), and one card of a 40th game with everything ([MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs), `SLUS-01040-1.mcd`, uploaded to GameFAQs by AshleyRiot2006). Each loaded from power-on in PCSX ReARMed, silent and with no window, by presses written first and followed blind; the menu's pages were then compared with what the pack read in the same frame. The cards and pictures stay off the repo.
  - **Wine Cellar, Sanctum, Mines, Forest, Quarry and Cathedral**: HP, MP, RISK, STR/INT/AGL, play time, best chain and the map's percentage. The weapon in hand on five of them: its DP was one too low on three, since the game rounds up (VS-22).
  - **Abandoned Mines B1, Limestone Quarry and Great Cathedral**: every spell, art and ability the menus list is ticked, and nothing else; the Misc page's keys and sigils are the pack's. The Quarry's card holds Aster, Eulelia, Melissa, Kalmia and Colombine, the Cathedral's Calla, Laurel, Kalmia and Colombine, and the ones already used on a door are on neither page (VS-18).
  - **Wine Cellar, Sanctum, Mines, Forest, Quarry and Cathedral**: chests at 7, 15, 17, 23, 57 and 78 %, which is the pack's count out of the game's 52 (VS-19).
  - **Wine Cellar, Mines and Cathedral**: the mode word is 5 each time the Triangle menu or a page of it shows, 1 before and after it, 7 in the first-person look (VS-17).
  - **Game Clear and the 40th game, both begun again as New Game+**: rooms, chests, keys, sigils, clock and story start at nothing while spells, arts, stats and the kill bits stay, so no mission is done (VS-20). The game's Score page has the chests at 0 % beside its best, 78 % and 100 %.
  - **The Keep**: its long scene plays first; the menu wasn't reached, the values were read in play after it.
  - **The disc's own scripts**: every script of every room and scene that sets or tests the story bytes was read, which is where the missions' values come from.

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Vitals: Ashley HP, Max HP, MP, Max MP, RISK | TAS (poked) | `2026-12-12`, TASVideos `6315M` matched HUD at `60000` (`115/250`, `53/53`, `41`), `90000` (`104/250`, `61/61`, `83`), `180000` (`50/250`, `2/75`, `62`), `285000` (`10/281`, `75/75`, `100`); poking `222`, `37`, `77` (`verify/vagrant-story-hud.pokes`) redrew HUD digits and bars at `60040..60130` | `source.test.ts`, `addresses.test.ts` |
| Vitals: STR, INT, AGL, Weapon DP/PP, Play Time | TAS, shared saves (boot recipe) | `2026-12-28`, Shared-save runs above, six cards' Status pages and five cards' Equip pages; `2026-12-12`, `6315M` frames `24000..285000` read monotonically advancing `vs_main_gametime` (`0x80061074`) and `vs_battle_characterState` weapon/stat fields | `source.test.ts`, `addresses.test.ts` |
| Location & per-room `.MPD` map layers (29 Lea Monde areas, incl. Great Cathedral Dome) | TAS | `2026-12-12`, `6315M` across 9 playable zones (`24000..285000`); fixed `znd 26..27` (`MAP100..102`) storing `sceneId = 0` so Dome maps to `great-cathedral-l4` | `map.test.ts`, `mpd.test.ts`, `source.test.ts` |
| Map: Ashley position & North-up compass heading | TAS | `2026-12-12`, `6315M` all playable frames project inside `viewBox` (`20..980`); `24000 -> 24030` (`dx=0, dz=+72` due North, `rawDeg=180° -> 0°`) and `90000 -> 90030` (`dx=+90, dz=0` due East, `rawDeg=270.2° -> 90.2°`) match step-to-step motion | `map.test.ts`, `source.test.ts` |
| Map: the ground shaded by height, Ashley's included | TAS | `2026-12-24`, recorded snapshots of `6315M`: wherever the player is over drawn ground the live height is the ground's, on several levels and on stairs, doorways included, or it is above it, as in a jump; the build of every room and the drawing are held by unit tests and were looked at in the app at phone and iPad size, on maps built from the disc | `height-live.test.ts`, `height-shading.test.ts`, `ground.test.ts` |
| Map: the rooms drawn with the game's ground (VS-14 to VS-16) | TAS, disc | `2026-12-25`: in the snapshots of `6315M` from `024000` to `285000` the console's own list of faces is still in memory. In five rooms (the Wine Cellar's `m11` at `024000`, the Sanctum's `m61` at `060000`, Abandoned Mines B1's `m278` at `090000`, Great Cathedral B1's `m71` at `240000` and L4's `m101` at `285000`) every quad told by its texture is where one camera puts the drawn one, to 2 pixels: its shape, texture and colour table are the game's. In three more (Snowfly Forest's `m199` at `120000`, Undercity West's `m235` at `150000`, Kesch Bridge `m163` at `180000`) about half agreed, and the quarry's `m340` at `210000` gave no camera, so those aren't proved; the other 360 rooms weren't compared with a screen. All 369 cover every pixel of their outline's ground and nothing more than two cells past it, checked on the disc. Looked at in the app at phone and iPad size | `painted.disc.test.ts`, `painted.test.ts`, `mesh.test.ts` |
| Map: enemy dots & active room foe count | TAS | `2026-12-12`, `6315M` boss & room encounters (`60000` Golem, `180000`, `285000` Guildenstern) place undefeated `ROLE_ENEMY` actors inside room floorplans | `source.test.ts` |
| Map: enemy health & bosses (VS-12, VS-13) | TAS | `6315M` and its poke run: the Dragon falls from `310` of `480` at `060010` to `270` at `060040`; the Snow Dragon (`210000`) and Guildenstern (`285000`) are hurt and marked in their fights; the Dao (`270000`) and Guildenstern's last form (`290000`), still in their scenes, are not. The bars weren't compared with the game's own on screen, and no other boss was seen | `enemies.test.ts` |
| Map: doorway exit pins & chest pins (`chest_0..63` auto-hide) | TAS | `2026-12-12`, `6315M` sets `chest_48, 49, 54, 57, 59` matching `chestsOpened = 5`; all 29 area extractions checked against retail `SLUS_010.40` | `map.test.ts`, `source.test.ts` |
| Inventory: 8 Lea Monde Keys & the Sigils in hand (VS-18) | TAS, shared saves (boot recipe) | `2026-12-28`, Shared-save runs above: the Misc page on six cards; Gold, Platinum and Steel Keys and thirteen sigils were on none. `2026-12-12`, `6315M` acquires 4 keys (`Iron`, `Crimson`, `Silver`, `Gold`) and 15 sigils (`Chamomile`..`Tearose`) matching progression doors crossed | `source.test.ts` |
| Missions: 11 Lea Monde boss milestones (VS-20) | TAS, shared saves, disc | `2026-12-28`: the scripts on the disc set each value as its fight is won; in every played `6315M` snapshot and on the seven cards of a first game they agree with the kill bits, the Iron Golem's on two cards; on two New Game+ cards none is done. `2026-12-12`, `6315M` sets all 9 route bosses (`Minotaur`..`Arch Dragon`) by `285000` and Guildenstern (`bit 171` Form 1 at `290000`, `bit 173` Final Form at `293000`) | `source.test.ts` |
| Missions: Next, from the manor to the last fight (VS-24 to VS-27) | TAS, shared saves, disc | `2026-12-28`: in every played `6315M` snapshot and on the seven cards of a first game, every step before Next is done and none after it; every value waited for is set on the disc only where the step sends the player, and 19 doors want the key or sigil named. The directions weren't walked: they come from a printed guide, checked against the disc's rooms and doors | `walkthrough.test.ts`, `next-step.test.ts` |
| Counters: chests opened (VS-19), max chain | TAS, shared saves (boot recipe) | `2026-12-28`, Shared-save runs above, the Score page on eight cards; `2026-12-12`, `6315M` rises monotonically to `chestsOpened = 5`, `maxChain = 32` | `source.test.ts`, `addresses.test.ts` |
| Rooms visited, learned spells, Break Arts and abilities, and their checklists | TAS | `2026-12-23`, over every `6315M` snapshot: the live room count (`roomFlags` under `vs_battle_mapCompletionFlags`) only rises and equals the game's own stored figure at `018000`, `030000`, `150000` and `240000` (the game refreshes that one only when a menu opens); the room Ashley stands in is always marked; Spirit Surge (`102`) is learned by `150000`; the one Break Art (`204`, Staff) between `180000` and `210000`, as his staff kills pass what the disc asks; the six story abilities by `024000`. Addresses from `rood-reverse` (`f26b5573`, `clang-18`) and the disc's own `MENU1`, `MENU9` code; sixteen spells' grimoire rooms read the same in a printed guide's room lists; the other 34 weren't matched in its scan, so nothing outside the disc checks them. `2026-12-28`, Shared-save runs above: the Magic, Break Arts and Battle Abilities pages of three cards list what is ticked | `checklists.test.ts`, `source.test.ts`, `mpd.test.ts`, `addresses.test.ts` |
| Phase: boot/loading, title, attract cutscenes, story cutscenes | TAS | `2026-12-12`, `6315M` frames `600` (`loading`), `1800` (`title`), `3600..18000` & `290000..295100` (`cutscene`), `294500` (`loading`); RetroArch 3,600-frame attract run | `source.test.ts` |
| Ref: the manual (Backstory, The Story So Far, Characters, How to Play) | written text | VS-01 to VS-05; each story part and later person opens on a route boss's beaten bit, the order those bits set in `6315M`'s snapshots and the BradyGames walkthrough; the buttons read by eye from the US manual's Basic Controls pages, each with BradyGames' guide | `manual.test.ts` |
| Ref: the characters' pictures (VS-11) | not checked | On the disc, the zones' named units have the shapes drawn for Ashley, Sydney, Guildenstern, Joshua, Duane, Rosencrantz, Tieger and Neesa, and Grissom's bleeding double; Callo, Hardin and the Duke are the shapes their scenes load, or those people hurt; Samantha was matched by eye to the shape her scene loads; all 12 looked at beside their names, and in the app at phone and iPad size on a build from the disc. No scene of a run compared yet | `portraits.test.ts` |
| Phase: `paused`, the menu open (VS-17) | shared saves (boot recipe) | `2026-12-28`, Shared-save runs above: three cards, the menu opened and closed four times on each | `source.test.ts` |
| Map: Sydney's friendly dot (untested), and a scene's props left off (VS-21) | not checked | The foes' list in the scenes of `6315M` and of a New Game+ held props with no name of their own; the disc places no friendly person. Unit tests only for the rest | `enemies.test.ts` |

### Untracked

None: `plugin/vagrant-story/evidence.ts` ships every group since the shared-save runs (`2026-12-28`). A group added later is listed here until its evidence is recorded (`source.test.ts`).

**What a PC run would settle:**
- **Sydney's dot**: stop in the fight he shares with Ashley and check he is a friendly dot with no bar.
