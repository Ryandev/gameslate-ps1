---
gameId: vagrant-story
title: Vagrant Story
builds:
  - id: SLUS-01040.130240e8
    label: US Disc (SLUS_010.40, rood-reverse matching)
    verification: tas_verified
map:
  status: partial
  assetSource: local_rom
  geometry: vector_surfaces
  layers: per_room
  controls:
    panZoom: true
    rotate2d: true
    tilt3d: false
  player:
    position: true
    heading: true
    roomOrFloor: true
  actors:
    enemies: dots
    npcs: dots
    rivalsOrPlayers: none
  pins:
    exits: true
    collectiblesOrItems: true
    objectives: false
    pointsOfInterest: false
    autoHideCollected: true
    customNotes: true
    wayfinding: false
panels:
  vitals: [hp, mp, risk, str, int, agl, weaponDp, weaponPp, playtimeMs]
  inventory:
    items: full
    equipment: true
    counters: true
    icons: rom
  missions:
    main: true
    side: false
    collectibles: true
  reference: [combat_mechanics, lea_monde_areas, backstory, story_so_far, people, how_to_play]
  timelines: false
  ai:
    stateFacts: true
    chips: true
    curatedHints: false
    wayfindNudges: false
---

# Vagrant Story

## Builds & Asset Extraction

- **Supported Build (`SLUS-01040.130240e8`)**: North American PlayStation release (`SLUS_010.40;1` boot executable, 337,920 bytes, EXE SHA-1 `fababcfd…`), with data-track SHA-1 `38c63db6c49a06b91d87cd5a4e31b1ec68fe212c` from `gameslate drive sha1` (`2026-12-13`), matched by `ser-pounce/rood-reverse` (`CC0-1.0 Universal`, credited in `THIRD_PARTY_NOTICES.md`) and verified end-to-end against TASVideos `6315M` (295,114 frames, BizHawk 2.9.1 `Nymashock`, `SCPH-5501`) and poked HUD snapshots (`verify/vagrant-story-hud.pokes`).
  - Decomp search (`2026-12-11`): matched `ser-pounce/rood-reverse` (`CC0-1.0 Universal`); excluded proprietary Psy-Q SDK headers (`include/psx/*`) and `lib*` directories.
- **Asset Extraction (`gameslate extract-assets vagrant-story`)**: Reads `vs_main_locationZoneMapIds` (`SLUS_010.40` offset `0x3F8CC`), `SMALL/SCEN001..030.ARM` (all 354 official English room titles), `MENU/MENU5.PRG` (`connectingMaps` & `doors` lock tables), `BATTLE/SYSTEM.DAT` + `MENU/MCDATA.BIN` (8 golden `16x16` -> `64x64` lossless WebP HUD/key/sigil icons), `OBJ/*.SHP` with their `.SEQ` and `.ESQ` movements (the 12 pictures of Ref's Characters, drawn from the game's own models: `models.ts`, `portraits.ts`, VS-11), and `MAP/MAP000.MPD`..`MAP511.MPD` to build North-up top-down walkmesh floorplans (`collisionMapSection` + `tileMap`), named doorway & lock-requirement pins (`doorSection` `vs_Warp` + `sectionF` `points`), and auto-hiding treasure chest pins (`section13` keyed to `vs_main_stateFlags.chestsOpened`) across all 29 Lea Monde areas; then every room's picture, from the same `MAP*.MPD`'s faces and its zone's `ZONE*.ZND` textures (`mesh.ts`, `painted.ts`, VS-14).

## Map

- **Geometry & Layers**: Per-room North-up (`+Z` north, `+X` east) walkable tile floorplans (`vector_surfaces`, `per_room` keyed by `mpdId` `0..511`) with their doorways and walkable-perimeter walls, with pan/zoom and 2D rotation.
- **Shaded by height (HEIGHT-01 to HEIGHT-06):** the app shades the ground by its height relative to the player: theirs is always the same mid grey, higher ground is lighter, lower ground darker. The heights come from `collisionMapSection` (`ground.ts`), cell by cell, sloped where the game slopes them; the grey stops changing 1,000 units (about eight tiles) away. The section's second layer is the ceiling, and isn't drawn. The build hands over y up; the game's own runs down.
- **Drawn (VS-14 to VS-16)**: the Map opens on the game's own ground, every one of the 369 rooms seen from straight above in the textures and light of the player's disc; the outline above stays behind the Drawn button. The light is raised where it's dark, there's a soft shadow under every drop, and a pit the game leaves black is a dark tint. No line is painted in. The picture and the outline share one frame (`fitNorthUp`), so everything on the Map is on the right spot in both. What stands more than 160 units over the ground (a ceiling, a tree's top) is cut away; nothing more than two cells (64 units, corner to corner too) past the outline's ground is painted, and what is past it is dark.
- **Building it**: maps built before this version show only the outline: build them again from the cog. The outlines come first, all of them within 20 s on the dev laptop, then the pictures: the whole build takes four to six minutes there by how busy it is, against 21 s before, fills 41 MB (18 MB before), and uses up to 1.1 GB of memory (0.9 GB before).
- **Live Entities**: Ashley Riot's 3D world position (`EntityBase + 0x1C..0x20`, `128` units/tile), 12-bit facing angle (`+0x26`, `headingSign = 1`, `headingOffsetDeg = 180`), active `mpdId` room, plus live undefeated room enemies and NPCs (`vs_battle_actors[1..15]`) as map dots.
- **Enemy health and bosses (VS-12, VS-13)**: a foe in a fight has a bar under its name on the Map, full until it's hurt, a boss too, by the total the fight ends on (`vs_ActorStats.currentHP` and `maxHP`; each body part's own hit points aren't shown). `enemies.ts` lists the bosses: those of a boss guide (Odge's) whose kind the player's disc places in three counted rooms or fewer. Its Shadow is left out: the disc has one kind for them all. An ordinary foe with a boss's name (a later Dullahan, Harpy or Death) has a kind of its own and only the small bar. The game itself shows a foe's numbers only after Analyze; its bar it always shows.
- **Pins**: Room/area doorway warps labelled with their official destination room or connecting area and lock requirement (`Chamomile Sigil`, `Bronze Key`, `Rood Inverse`, `Latch`, `One-way`), treasure chests (`collectedBy: { flag: "chest_<idx>" }` auto-hidden once opened in RAM), and custom player map notes.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters**: Ashley's HP/maxHP, MP/maxMP, RISK (`0..100`), effective STR/INT/AGL, equipped weapon DP/maxDP and PP/maxPP, learned Grimoire Spells (`0..50`, the menus' four class lists), Weapon Break Arts (`0..40`), and Chain/Defense Battle Abilities (`0..28`) from `vs_main_actions` (`0x8004B9DC`), Battle vs. Peace stance, active room foe count, rooms visited (`0..361`, the rooms the game's own percentage counts), chests opened, best chain streak, and play time (`0x80061074`).
- **What's left (VS-06 to VS-09)**: Grimoire Spells, Break Arts, Chain & Defense Arts and Rooms Visited each open a checklist, ticked by the save's own bits (`vs_main_actions[].unlocked`, `vs_main_mapStatus.roomFlags`) and built from the player's disc (`checklists.ts`, `notes/checklists.json`): where each spell's grimoire is (room chests and foes' drops, `MAP*.MPD`), the kills each Break Art takes, how abilities come, and every counted room by area with the rooms its doors lead from.
- **Keys & Sigils**: All 8 Lea Monde Keys (`Bronze`..`Chest Key`, `0x80061918`) and all 24 Sigils (`Chamomile`..`Mandrake`, `0x80061920`).
- **Boss Missions**: 10 major Lea Monde boss milestones tracked via `vs_main_scoredata.enemyKillFlags` (`0x8005FF3C`).
- **Reference & AI**: RISK, Blade Type/Class/Affinity, and DP/PP combat guide, Lea Monde areas directory, status strip with high-RISK warning tone, live state facts, and contextual prompt chips.
- **The manual (Ref, VS-01 to VS-05)**: after the pack's own sections, Ref reads like the game's manual (`manual.ts`, text in `manual-text.ts`): Backstory (who you play, the Graylands, Leá Monde, the week), shown from the start; The Story So Far in eight parts, each opening once the save has beaten the first route boss after everything it tells (`enemyKillFlags`, the same bits the boss missions read); Characters, Ashley, Callo, Sydney, Guildenstern and the duke from the start, then each person met on the way once the boss after their first scene is beaten; How to Play, the PlayStation's buttons, the two modes, fighting with Chain and Defense Abilities, RISK, Break Arts and spells, workshops, cubes and keys, saving and containers. Nothing waits on the Iron Golem (no run has set its bits), and nothing tells how the last fight ends: Guildenstern's flag sets at his first form. Ashley's false memory, Rosencrantz's past, the Blood-Sin and Samantha's fate stay in their parts; the rest of the pack's text keeps them back too (VS-05). The text is ours, from the US manual, BradyGames' guide and the English and Japanese Wikipedia, two agreeing for every fact.

## Caveats

What ships with a known gap, in a line each. [Limitations](#limitations) has the detail.

- **Friendly NPC dots (untested):** the map's NPC dots come from the decomp's named friendly role (`actorRoleFriendly`) on the same actor list whose enemy dots the replay checked, but no run has stopped in a room with an NPC yet.
- **The pause menu** isn't shown: the app reads the menu as play until a run shows which mode value it is (Verification, "Untracked").

## Limitations

- **Not tracked:** loose consumables, gems, and Workshop storage container contents are not shown in the Inventory slot grids (the grids track all 8 Keys and 24 Sigils).
- **Not tracked:** the pause menu (`phase: 'paused'`). `BATTLE.PRG`'s mode word is unnamed in the decomp (`D_800F196C`) and the one place that sets it to 4 issues an action effect, so "4 is the menu" is a lead; the shipped set reads mode 4 as play (`evidence.ts`, `pauseMenu`).
- **Not shown:** the levels of the seven Warlock spells that have them (Explosion, Meteor and the like): the list ticks the spell once it's learned at all, and says each further copy raises it.
- **Not shown:** pushable puzzle cubes and Cloudstone platforms are not drawn on the rooms, neither in the pictures nor in the outlines; nor are treasure chests in the pictures (their pins show them).
- **Not shown:** in the pictures, the forest's mist, light shafts, and the mark the game puts on a door; the ground at the forest's exits is pale because the game paints it so.
- **Not shown:** a picture per Key or Sigil: every Key shows the menu's one key glyph and every Sigil its one sigil glyph (`BATTLE/SYSTEM.DAT`), told apart by name: no picture per key or sigil is known on the disc (`MENU/MCDATA.BIN`, where the audit suggested looking, holds only the memory-card save data, 0xBE0 bytes, per `rood-reverse`'s `saveData.h`).
- **Not shown:** the characters' pictures on maps and pictures built before 0.4.38: build them again from the cog.
- **Not shown:** the prologue's wounded Wyvern as a boss: it's no boss in the guide, so it has only the small bar.
- **Can be wrong:** a picture is the room as the disc has it: water and torchlight stand still, and what a scene changes in a room isn't shown.
- **Can be wrong:** a room with one floor over another shows the ground of the outline, and what's within 160 units over it.
- **Can be wrong:** a spell's grimoire names every sure place but at most three foes that only sometimes drop it; a foe the story brings in late, or takes away, isn't told apart.
- **Can be wrong:** friendly `ROLE_NPC` map dots ship untested ([Caveats](#caveats)): TASVideos `6315M` never stops in an NPC room.
- **Can be wrong:** the grey can step slightly where a slope meets a ledge at a corner.
- **Can be wrong:** a slanting wall that the game keeps as cells is a small staircase on the shaded map.
- **Not supported:** Japanese (`SLPS-02377`) and PAL (`SLES-02754` / `02755` / `02756`) releases.

## Verification

- **Verified (`2026-12-12`, `SLUS-01040.130240e8`)**:
  - **TASVideos `6315M`** (Darko, BizHawk 2.9.1 `Nymashock`, disc hash `074DD6D9`, 295,114 frames): replayed from Sony boot (`600`) and title (`1800`), opening cutscenes (`3600..18000`), Wine Cellar (`24000..30000`), Sanctum Golem fight (`60000`), Abandoned Mines B1 (`90000`), Snowfly Forest (`120000`), Town Center East (`150000`), Limestone Quarry (`180000`), Great Cathedral B1/L3 (`210000..270000`), Great Cathedral Dome (`285000`, catching `MAP100..102` `sceneId = 0 -> 12`), Guildenstern Form 1 & Final Form (`290000..293000`, bits `171` & `173`), white-out transition (`294500`), and ending cutscene (`295100`).
  - The replay's snapshot folders (`SLUS-01040.130240e8/535158e5bdbc-bizhawk-2.9.1-bios-10155d8d` and its `-poke-72568d7b` sibling) record `dataTrackSha1` `38c63db6c49a06b91d87cd5a4e31b1ec68fe212c` in `run.json`, the pinned sha1. The RetroArch attract folders predate `dataTrackSha1` and record none.
  - **HUD poke run (`verify/vagrant-story-hud.pokes`)**: resumed `6315M` at frame `60000` (`HP 115·250`, `MP 53·53`, `RISK 41`) and poked `0x8011fa58=222`, `0x8011fa5c=37`, `0x8011fa60=77` (`vs_battle_characterState -> stats`); BizHawk's HUD digits and bars redrew `HP 222·250`, `MP 37·53`, `RISK 77` at frames `60040..60130`.
  - **Attract run (`2026-12-11`, RetroArch `pcsx_rearmed`, 3,600 frames)**: verified `SLOT0_SIGNATURE`, intro/title gating, and VSync counter `0x80030FE8`.

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Vitals: Ashley HP, Max HP, MP, Max MP, RISK | TAS (poked) | `2026-12-12`, TASVideos `6315M` matched HUD at `60000` (`115/250`, `53/53`, `41`), `90000` (`104/250`, `61/61`, `83`), `180000` (`50/250`, `2/75`, `62`), `285000` (`10/281`, `75/75`, `100`); poking `222`, `37`, `77` (`verify/vagrant-story-hud.pokes`) redrew HUD digits and bars at `60040..60130` | `source.test.ts`, `addresses.test.ts` |
| Vitals: STR, INT, AGL, Weapon DP/PP, Play Time | TAS | `2026-12-12`, `6315M` frames `24000..285000` read monotonically advancing `vs_main_gametime` (`0x80061074`) and `vs_battle_characterState` weapon/stat fields | `source.test.ts`, `addresses.test.ts` |
| Location & per-room `.MPD` map layers (29 Lea Monde areas, incl. Great Cathedral Dome) | TAS | `2026-12-12`, `6315M` across 9 playable zones (`24000..285000`); fixed `znd 26..27` (`MAP100..102`) storing `sceneId = 0` so Dome maps to `great-cathedral-l4` | `map.test.ts`, `mpd.test.ts`, `source.test.ts` |
| Map: Ashley position & North-up compass heading | TAS | `2026-12-12`, `6315M` all playable frames project inside `viewBox` (`20..980`); `24000 -> 24030` (`dx=0, dz=+72` due North, `rawDeg=180° -> 0°`) and `90000 -> 90030` (`dx=+90, dz=0` due East, `rawDeg=270.2° -> 90.2°`) match step-to-step motion | `map.test.ts`, `source.test.ts` |
| Map: the ground shaded by height, Ashley's included | TAS | `2026-12-24`, recorded snapshots of `6315M`: wherever the player is over drawn ground the live height is the ground's, on several levels and on stairs, doorways included, or it is above it, as in a jump; the build of every room and the drawing are held by unit tests and were looked at in the app at phone and iPad size, on maps built from the disc | `height-live.test.ts`, `height-shading.test.ts`, `ground.test.ts` |
| Map: the rooms drawn with the game's ground (VS-14 to VS-16) | TAS, disc | `2026-12-25`: in the snapshots of `6315M` from `024000` to `285000` the console's own list of faces is still in memory. In five rooms (the Wine Cellar's `m11` at `024000`, the Sanctum's `m61` at `060000`, Abandoned Mines B1's `m278` at `090000`, Great Cathedral B1's `m71` at `240000` and L4's `m101` at `285000`) every quad told by its texture is where one camera puts the drawn one, to 2 pixels: its shape, texture and colour table are the game's. In three more (Snowfly Forest's `m199` at `120000`, Undercity West's `m235` at `150000`, Kesch Bridge `m163` at `180000`) about half agreed, and the quarry's `m340` at `210000` gave no camera, so those aren't proved; the other 360 rooms weren't compared with a screen. All 369 cover every pixel of their outline's ground and nothing more than two cells past it, checked on the disc. Looked at in the app at phone and iPad size | `painted.disc.test.ts`, `painted.test.ts`, `mesh.test.ts` |
| Map: enemy dots & active room foe count | TAS | `2026-12-12`, `6315M` boss & room encounters (`60000` Golem, `180000`, `285000` Guildenstern) place undefeated `ROLE_ENEMY` actors inside room floorplans | `source.test.ts` |
| Map: enemy health & bosses (VS-12, VS-13) | TAS | `6315M` and its poke run: the Dragon falls from `310` of `480` at `060010` to `270` at `060040`; the Snow Dragon (`210000`) and Guildenstern (`285000`) are hurt and marked in their fights; the Dao (`270000`) and Guildenstern's last form (`290000`), still in their scenes, are not. The bars weren't compared with the game's own on screen, and no other boss was seen | `enemies.test.ts` |
| Map: doorway exit pins & chest pins (`chest_0..63` auto-hide) | TAS | `2026-12-12`, `6315M` sets `chest_48, 49, 54, 57, 59` matching `chestsOpened = 5`; all 29 area extractions checked against retail `SLUS_010.40` | `map.test.ts`, `source.test.ts` |
| Inventory: 8 Lea Monde Keys & 24 Sigils | TAS | `2026-12-12`, `6315M` acquires 4 keys (`Iron`, `Crimson`, `Silver`, `Gold`) and 15 sigils (`Chamomile`..`Tearose`) matching progression doors crossed | `source.test.ts` |
| Missions: 10 Lea Monde boss milestones (`enemyKillFlags`) | TAS | `2026-12-12`, `6315M` sets all 9 route bosses (`Minotaur`..`Arch Dragon`) by `285000` and Guildenstern (`bit 171` Form 1 at `290000`, `bit 173` Final Form at `293000`) | `source.test.ts` |
| Counters: chests opened, max chain | TAS | `2026-12-12`, `6315M` rises monotonically to `chestsOpened = 5`, `maxChain = 32` | `source.test.ts`, `addresses.test.ts` |
| Rooms visited, learned spells, Break Arts and abilities, and their checklists | TAS | `2026-12-23`, over every `6315M` snapshot: the live room count (`roomFlags` under `vs_battle_mapCompletionFlags`) only rises and equals the game's own stored figure at `018000`, `030000`, `150000` and `240000` (the game refreshes that one only when a menu opens); the room Ashley stands in is always marked; Spirit Surge (`102`) is learned by `150000`; the one Break Art (`204`, Staff) between `180000` and `210000`, as his staff kills pass what the disc asks; the six story abilities by `024000`. Addresses from `rood-reverse` (`f26b5573`, `clang-18`) and the disc's own `MENU1`, `MENU9` code; sixteen spells' grimoire rooms read the same in a printed guide's room lists; the other 34 weren't matched in its scan, so nothing outside the disc checks them. No screenshot of the lists beside the game's own menus yet | `checklists.test.ts`, `source.test.ts`, `mpd.test.ts`, `addresses.test.ts` |
| Phase: boot/loading, title, attract cutscenes, story cutscenes | TAS | `2026-12-12`, `6315M` frames `600` (`loading`), `1800` (`title`), `3600..18000` & `290000..295100` (`cutscene`), `294500` (`loading`); RetroArch 3,600-frame attract run | `source.test.ts` |
| Ref: the manual (Backstory, The Story So Far, Characters, How to Play) | written text | VS-01 to VS-05; each story part and later person opens on a route boss's beaten bit, the order those bits set in `6315M`'s snapshots and the BradyGames walkthrough; the buttons read by eye from the US manual's Basic Controls pages, each with BradyGames' guide | `manual.test.ts` |
| Ref: the characters' pictures (VS-11) | not checked | On the disc, the zones' named units have the shapes drawn for Ashley, Sydney, Guildenstern, Joshua, Duane, Rosencrantz, Tieger and Neesa, and Grissom's bleeding double; Callo, Hardin and the Duke are the shapes their scenes load, or those people hurt; Samantha was matched by eye to the shape her scene loads; all 12 looked at beside their names, and in the app at phone and iPad size on a build from the disc. No scene of a run compared yet | `portraits.test.ts` |
| Phase: `paused` (`MAIN_MENU`, off: Untracked) & friendly `ROLE_NPC` dots (untested) | not checked | `rood-reverse` `clang-18` struct/enum offsets + unit tests only (`6315M` never opens the triangle menu or stops in NPC dialogue rooms) | `source.test.ts`, `addresses.test.ts` |

### Untracked

`plugin/vagrant-story/evidence.ts` lists these groups; `VS_TRACKED` turns one on once its evidence is recorded here, in the same change (`source.test.ts` checks this table lists every group still off).

| Group | Fields left out | Why | What would lift it |
|---|---|---|---|
| `pauseMenu` | `phase: 'paused'` (mode 4 reads as `in_stage`) | The mode word is unnamed in the decomp and its one write of 4 is in an action-effect call, so its meaning is a guess | The Triangle menu opened and closed in the Wine Cellar across three snapshots, the word reading 4 only while it shows |

**What a PC run would settle:**
- **In-game pause menu (`phase: 'paused'`)**: press Triangle during exploration in Wine Cellar and confirm the app pauses updates without clearing location or inventory, then returns to `in_stage` on exit.
- **Friendly `ROLE_NPC` map dots**: visit a Workshop or Merlose cutscene-adjacent room on the PC and compare NPC dot coordinates against the 3D room.
