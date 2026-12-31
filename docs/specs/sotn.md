# Castlevania: Symphony of the Night

What the 2026-12-16 spoiler and use-case audit asked of the pack, before an expert tester's
first session (the maintainer approved it as overnight work, 2026-12-16).

- **SOTN-01** The story's progress is read from the castle's own flags (`g_CastleFlags`): Castle
  Center's floor open, the Holy Glasses scene, the Librarian met, the map bought, the throne
  room's fight won, the second castle open, its last chamber open, and each zone's name card
  seen. A failed read aborts the sample. _(the audit, item 3)_
- **SOTN-02** What shows before the throne room names no twist: no mission title, section note,
  chapter or step title, Ref or item entry, grid, counter or chip names Shaft, the possession,
  the second castle ("Inverted", "Reverse"), Vlad's relics or the 200.6% figure. The second
  castle's items, relic checklist, counters, last chapter and guide entries carry its
  opening as their `revealWhen` (sdk 0.6.0), Vlad's grid is headed "Late-Game Relics" (SOTN-157), the throne room's Ref entry the glasses, the first
  castle's whole-map layer is "Whole map" (the second's, shown only in its own zones, names it:
  SOTN-21), and `spoilerProblems` finds nothing. _(the audit, item 2;
  the coordinator, 2026-12-16: sdk 0.6.0)_
- **SOTN-03** A mission and a walkthrough step are named once their place is reached (their
  `revealWhen`): a first-castle zone once its name card has shown, the Castle Entrance (its card's flag
  is never set) once a room of the castle is entered, Castle Center once its floor
  opens, the second castle's missions once it opens (its optional bosses' later: SOTN-108), so the spoiler level keeps back what lies ahead.
  All the second castle's places open at once, so a step there waits to be Next or done: with it just open every later one is a "?"
  (`guide/guide.test.ts`).
  A fight whose scene hides who it is (the Succubus's, SOTN-64) names its mission and its step
  once the scene has shown it, as its pin, and no Ref entry or Where line names it before (`bosses.test.ts`).
  A step's title shows as what's next before its own reveal, so none names whom a scene still hides (the Succubus, the
  last Dracula) or anything of the second castle before it opens (`guide/guide.test.ts`).
  _(the audit, item 3)_
- **SOTN-04** Until the second castle opens, relics and rooms count against the first castle
  alone (21 relics, 942 rooms); its relics and Vlad's have their own counters, kept back until
  it opens, and rooms then count against both (1,890). _(the audit, items 3 and 6)_
- **SOTN-05** In Castle Keep, before its throne-room fight and without the Holy Glasses, a chip
  asks for a gentle word on what to do first, naming nothing; the walkthrough's step is titled
  for the room, not the fight, and its text stops at wearing the Holy Glasses there; no step before it says more. _(the audit, item 4)_
- **SOTN-06** The percentage is the game's own figure, `rooms × 1000 / 942` truncated to tenths,
  the same in the strip, the counter row, Items and the AI's facts (200.6 shows as 200.6, 30 rooms
  as 3.1): one `percent` counter of tenths with `decimals: 1` (sdk 0.7.0, ITEMS-37). A hacked
  save shows as the game holds it: 1,960 rooms as 208.0%, stats past 999, never a blank state; a
  familiar id past the familiar table leaves out its level alone. _(the audit, item 6; the
  coordinator, 2026-12-17: sdk 0.7.0; the maintainer, 2026-12-17: "if they have stats above 999
  show it, if they have explored 9000 rooms, just show it")_
- **SOTN-07** The AI's facts tell the story so far from the castle flags and the walkthrough's
  chapter and next step, and say nothing of the second castle or Vlad's relics until it opens.
  _(the audit, item 8)_
- **SOTN-08** The story's fights and meetings done list the game's own clear times (`timeAttackRecords`, the play
  clock at the first clear), in the order done, naming none still ahead, after the story's chapters in
  Main Quests; an optional boss is in Side Quests alone. _(the audit, item 7; the player's pass, 2026-12-25)_
- **SOTN-09** The Silver Ring needs Spike Breaker and Form of Mist on its Needs line, in its row,
  its details and the walkthrough alike. _(the audit's accuracy fault)_
- **SOTN-10** The heirlooms' Where lines name the zone the decomp files them under
  (`castle_flags.h`), with no hedge. _(the audit's accuracy fault)_
- **SOTN-11** The AI has tiered hints, in our own words, for the classic stuck points (the
  Jewel of Open, Form of Mist, Soul of Bat, Gravity Boots, the Holy Symbol, Spike Breaker, both
  rings, the floor they open), each offered only where it applies and until it's done; the
  throne-room one is a plot spoiler, so never past tier 2. _(the audit, items 4 and 8)_
- **SOTN-12** The game's own map memory (`g_CastleMap`) is read: Items counts the rooms explored
  in the stage the player is in against those a player can enter (from the stage's room list in RAM, SOTN-97); a relic's
  pin is named once its cell is on the game's map (entered, or shown by the bought map); every
  zone pin but a save or warp room's (SOTN-92) carries its zone as its `area`, an exit the zone it leads to; and an optional "Rooms
  Not Explored" pin category marks each room not yet entered. A failed read aborts the sample.
  _(the audit, item 5)_
- **SOTN-13** Every asset the extractor lists builds on the US disc: each castle's whole-castle
  drawing is built once, by its own asset, and every zone's castle layer draws it (MAP-21, sdk
  0.7.3). _(the coordinator, 2026-12-17: ps1 0.4.3 built 4 of 34 assets, on Linux and Windows;
  the lead, 2026-12-17: one build of each castle's drawing, not 30)_
- **SOTN-14** Each castle's whole-castle layer pins its own relics only, whatever placements it
  is handed. _(the 2026-12-16 overnight backlog: overview pins on both castles)_
- **SOTN-15** The map draws a room or a castle cell only once the player has entered it, below
  spoiler level 3: each shape of the zone drawing carries its room and each of the whole-castle
  drawing its cell, explored by the low bit of the cell's pair in `g_CastleMap` (the bought map's
  bit doesn't count). A passage between stages is always drawn, entered or not, and an unread map draws everything (sdk 0.7.0, MAP-19). _(the coordinator, 2026-12-17)_
- **SOTN-16** An enemy's card gives what the game's own enemy table (`g_EnemyDefs` in the
  player's `DRA.BIN`) says of it: HP, level, attack, defense, EXP, the elements it is weak to,
  resists, is immune to and absorbs, and the equipment it drops; built on the player's PC, never
  committed. A name several rows share keeps only the facts they agree on (sdk 0.7.0, MAP-20).
  _(the coordinator, 2026-12-17)_
- **SOTN-17** Each zone's map layer has a picture of its rooms, their tiles as the game draws them, built
  on the player's PC from their disc and never committed: each room's foreground and background
  layouts from its stage, its tiles and colour tables where the CD loader puts them in video
  memory (the stage's own, and `F_GAME.BIN`'s shared ones), framed as the zone's floorplan so
  pins and the player line up. A room's layout lies at its own cells, on the picture and the line
  plan alike. A layer or file the drawing can't read fails the asset. _(the lead, 2026-12-17: "Can
  we have the map actually rendered", the maintainer's ask)_
- **SOTN-18** Each castle's whole map has a picture of its zones' rooms as the game draws them,
  built once by an asset of its own on the player's PC (one 3072 px picture, as light as a
  zone's), and every zone's whole-map layer shows it: the layers share one id, the castle's, which
  the picture is filed under. Below spoiler level 3 it shows only the cells the level draws
  (MAP-27); a room reaching past the game's map (the Outer Wall's outside) is cut at its frame.
  _(the maintainer, 2026-12-17: "next can we have that option apply under the whole castle?")_
- **SOTN-19** The castle's people are NPC pins on their zone's own map (not the whole map, where
  three would stand on a zone's name and nine alike tokens tell nothing): the
  Librarian, the Ferryman at each landing of both lakes, and Maria where each of her scenes plays
  (the Marble Gallery's clock room, the Alchemy Laboratory, the Royal Chapel and after its
  Hippogryph, the Holy Glasses in Castle Center), and Death where he stops Alucard by the gate, each where the player's disc places them (the entity their stage's layout puts in the
  room, or a boss overlay's room), never committed. Maria's and Death's go once their scene has played (SOTN-95). Each is named once met (the castle flag the
  game sets; for the clock room, which sets none, and for Death, the time-attack record its scene writes,
  `TIMEATTACK_EVENT_FIRST_MARIA_MEET`, `boss/mar/cutscene.c`), the Librarian and the Ferryman also once their room is on the game's map; until
  then the map keeps them back (SPOILERS-12). A person the disc places more or fewer times than
  the game does, or outside their zone, fails the asset. _(the maintainer, 2026-12-17: "can we have NPCs
  rendered? or atleast an option on the map?")_
- **SOTN-20** Each zone's name is drawn on its castle's whole map, over the zone (at the cell of
  its rooms nearest their middle), as text, the layer's place names (the core's MAP-31), never a
  pin: carrying the zone as its `area`, below level 3 it waits for the player to reach the zone.
  The warp rooms, scattered over the castle, get no name. _(the maintainer, 2026-12-17: "can we
  have these area names on the whole map too"; corrected the same day, live: "under the Whole map
  I didnt see the area names": as pins they were folded into count bubbles)_
- **SOTN-21** A zone's two layers are named for what they show: its own, "<zone> (Local map)",
  whose button reads "Local map" (MAP-15), and the castle's, "Whole map", or "Whole map (Inverted
  Castle)" in the second castle. _(the maintainer, 2026-12-17: "a better name instead of 'Zone
  Architecture' ... maybe 'Local Map/Whole Map'"; the lead picked those)_
- **SOTN-22** Rooms Explored, Rooms Explored Here and the map's percentage open the rooms not yet
  explored (design rule 12, ITEMS-41): every cell of each castle's own map (`F_MAP.BIN`, SOTN-97) a player
  can enter (SOTN-77), 942 in the first castle and 1,890 in all, as the game counts them, grouped under the zone whose stage rooms cover it, ticked off by the
  cell's entered bit in `g_CastleMap` (the bit `g_RoomCount` counts). The game names no room, so
  a room is said by what is near it (SOTN-117), or, with nothing near, by its column and row, and has its Rooms
  Not Explored pin where there is one (a stage's own room before a passage between stages). A room is named
  once its zone is reached (SOTN-03), or, in a zone with no name card (the Colosseum, the
  Catacombs, the warp rooms), once any of that zone's rooms is entered; the rest is a count below
  spoiler level 3 (ITEMS-44). The second castle's rooms join the list when it opens
  (ITEMS-43). Built from the player's disc, never committed. _(the maintainer, 2026-12-17: "The
  'Rooms Explored' would be handy if you could tap this & it tell you what rooms have not been
  explored?")_
- **SOTN-23** Ref has the game's own Enemy List as "Enemies" (QUEST-09): its 146 entries in its
  order (`D_us_80180E90`, at 0xE90 in the player's `ST/LIB/LIB.BIN`), each named as the game names
  it, with that entry's own card (SOTN-16), so two entries of one name are two rows. Below spoiler
  level 3 an entry is named once the game's list names it: its bit in
  `g_CastleFlags[ENEMY_LIST_190 ..]` (`st/lib/e_shop.c`), streamed from the castle flags already
  read (QUEST-10). Built from the player's disc, never committed. _(the maintainer, 2026-12-17:
  "can we add an enemies section under Ref?")_
- **SOTN-24** Each Enemies entry (SOTN-23) has the picture the game's own Enemy List draws of it
  (QUEST-11): the 96 x 112 page of 15-bit colour `LoadMonsterLibrarianPreview(i)` loads from
  `BIN/MONSTER.BIN` (`dra/66590.c`, `dra/cd.c`: 11 sectors an entry), its black surround (the black
  joined to the page's edge) clear and cut away, the black inside the enemy kept. A live enemy's
  card shows the picture of the first entry of its name; a name no entry has (a boss's part) has
  none. An entry the list keeps back below spoiler level 3 shows no picture. All 146 are drawn, or
  the asset fails. Two are drawn so they can be told small (2026-12-26, core #731): Doppleganger10, whose
  page has him dashing before two after-images and reads as a beast, stands, from his fight's own
  sprite and colours (`BOSS/BO4/BO4.BIN`); Olrox's page has his after-images taken away.
  Doppleganger40 keeps its page, the same dash. Built from the player's disc, never committed. _(the maintainer, 2026-12-17,
  testing the Enemy List live: "we could of had rendered images for the enemy list?")_
- **SOTN-25** Every Life Max-Up, Heart Max-Up and item lying in a room that the game keeps a bit
  for (`g_CastleFlags[0x100 .. 0x15F]`: a stage's `HEART_DROP_CASTLE_FLAG` plus the pickup's
  index, `st/e_collect.h`) is a pin on its zone's Local map, where its stage's layout places it or
  places the urn, jug, bust, coffin, table, container or breakable wall that drops it, named from the stage's
  `PrizeDrops` (equipment named from `DRA.BIN`), ticked off and hidden by Collected pins once its
  bit is set. Life Max-Ups, Heart Max-Ups and Items Found count the bits set against each
  castle's own (the second castle's join when it opens, ITEMS-43); each opens
  its own checklist and Items Found the items not yet taken (design rule 12). A pickup's name, row and
  pin show per spoiler level once its zone is reached (SOTN-03). The pins' places and item names are
  built from the player's disc, never committed (which bit is which piece is, from the decomp's `PrizeDrops`, SOTN-141); the bits each stage keeps match the decomp's
  `castle_flags.h`. _(the lead's brief, 2026-12-17, from the completionist audit; "do them all",
  the maintainer)_
- **SOTN-26** Items has a Familiars card: each of the five familiars' level and the EXP its
  Familiars screen shows (`exp % 100`, toward the next level), read from its own row of
  `g_Status.statsFamiliars` (`FamiliarStats`, `FAM_STATS_BAT` .. `FAM_STATS_SWORD`) in the
  `g_Status` read already made, as the game holds them. A familiar shows once its card is held,
  as the game's screen lists only those. The Japanese build's two (rows 5 and 6) have no card in
  the US build and aren't shown. _(the lead's brief, 2026-12-17)_
- **SOTN-27** An optional boss's mission has the way there as a step (SOTN-108), struck through once the game marks
  that fight begun (bit `eventId` of `g_Settings.D_8003CB00`, set by
  `TimeAttackController(eventId, TIMEATTACK_SET_VISITED)` as the fight starts), so a boss reads
  not met, met but not beaten, or beaten (done, its step hidden as any done mission's). The bit is
  shown as the game holds it: a power-on or a new game clears it, and a loaded save adds its bits
  to those already there, so a boss fought in another file since power-on reads met. Events that
  aren't fights get no step. _(the lead's brief, 2026-12-17; design call
  `sotn-comp5-bosses.png`)_
- **SOTN-28** Items has "Librarian's Stock": how far the Librarian's stock has grown, the count
  `func_us_801B29C4` (`st/lib/e_shop.c`) makes from seven of the game's records (Maria after the
  Hippogryph, Richter's scene after Minotaur & Werewolf, Soul of Bat, Maria in Castle Center, the
  second castle open, the scene in Death's fight, Galamoth beaten), 8 once the game is beaten,
  out of 8. It opens "Librarian's Shop", what he sells now: each row of his stock table
  (`D_us_8018134C`, 0x134C in the player's `ST/LIB/LIB.BIN`, its last row unsold) listed while
  the same rule stocks it (its tier reached; the Jewel of Open until owned; the castle map until
  bought; a magic scroll at its own tier until its spell is learnt), with its price, ticked once
  the player owns one (the bag's count, or held or worn). Both are named once the Librarian is
  met. Names and prices are built from the player's disc, never committed. _(the lead's brief,
  2026-12-17; design call `sotn-comp5-shop.png`)_
- **SOTN-30** The walkthrough covers both castles as chapters of short steps, written for a player
  chasing every relic: each step is crossed off by the game's own record the decoder writes (a
  relic or ring held, a time-attack clear, a castle flag), every relic either castle holds has a
  step, each castle's optional finds are a chapter after the story's last (SOTN-101), a chapter taken in any order (the five Vlad relics, the optional finds)
  stays open until all of it is done, the second castle's chapters wait for it, and a
  first-castle chapter is titled by places, never a boss. _(the maintainer, 2026-12-17: "do the guide pass for SotN
  too", to match The Wind Waker's guide)_
- **SOTN-31** Every relic's and key gear's Where line starts with its zone's name and names one
  place in it, with no hedge, checked against two guides and, where the disc places it, the relic
  orb in the zone's own layout; the heirlooms no two guides place in a room are where the disc's
  layout puts them (SOTN-10, SOTN-75). _(the same)_
- **SOTN-32** Ref has what opens what, relic by relic in the order the castle asks for them; what
  the second castle asks and gives (kept back until it opens); the endings and what decides them,
  the map figure for Maria's ending taken from the game's own room count (sotn-decomp
  `boss/rbo6/e_conclude_fight.c`: more than 1,846 rooms, which the map shows as 196.0%); and the
  Master Librarian. _(the same)_
- **SOTN-33** Each story chapter has a chip, offered in its zones while the chapter is open (the story chapter
  before it done, this one not yet), not in
  Richter's game, and a second-castle chapter's chip waits for the second castle (SPOILERS-26).
  It names no zone but the one the player is in, or the core would drop it.
  _(the same; per chapter as The Wind Waker's are, the lead's brief)_
- **SOTN-34** Each Rooms row (SOTN-22) is its castle cell on the map (the core's MAP-29, MAP-30,
  ITEMS-45): the whole map tags the cell, and each zone's Local map names each castle cell its
  rooms cover in a layer it doesn't draw, so Map Options' "Areas not explored" marks the very cells not
  yet entered on both maps, a row opens the map on its cell and a zone's heading on its cells
  left. A zone off the castle map (the prologue, the nightmare) names none: the game counts none
  of its rooms. Of the cells a castle's map draws, the three no player can enter
  (SOTN-77) aren't marked (`rooms.test.ts`). _(the maintainer,
  2026-12-17: "a togglable overlay that slightly dimmed that square ... so the user can see what
  parts of the map are counted (like the hud/mini-map)")_
- **SOTN-35** The header shows the game's own title-screen logo ("Castlevania" over "Symphony of
  the Night"), cut from the player's `BIN/F_TITLE0.BIN` where the title screen draws it, clear
  round its letters, built with the icons and never committed (`logo.test.ts`). _(the maintainer,
  2026-12-17: "I didn't see the logo on the header for castlevania")_
- **SOTN-36** Every relic the game places is pinned where the disc places it, in its own zone:
  Relic Orbs from each room's entity list, read from the stage's own table where its header
  leaves the pointer NULL, and the Alchemy Laboratory's glass cases through their relic table.
  The two no stage places, the Jewel of Open (bought) and the Ring of Vlad (a boss's reward),
  have none, and the README says so. A stage whose rooms list entities and whose table isn't
  found fails the build rather than lose its orbs (`stage.test.ts`). _(the lead, 2026-12-17, from
  the guide pass: "the disc's map parser finds no relic orb for Fire of Bat, Skill of Wolf, Bat
  Card, Demon Card, Force of Echo, or the Rib and Ring of Vlad")_
- **SOTN-37** An enemy's card ticks its rare drop once the game records it fell for the player
  (`g_CastleFlags[0x1B0 + entry / 8]`, the bit the Librarian reads before naming a rare drop; the
  game keeps no record of the pickup, and the README says a drop left on the floor still ticks):
  each Enemy List entry by its own bit on Ref, and a name the list gives one entry on its dots'
  cards too. The uncommon drop, which the game keeps no record of, has no tick, nor a rare drop
  that is also the uncommon one (`enemies.test.ts`,
  `source.test.ts`). _(the lead's brief, 2026-12-17, from the completionist audit: "rare drops on
  enemy cards with a tick once had, only if the game records it")_
- **SOTN-38** A live enemy on the map is drawn as its Enemy List picture (SOTN-24), not a dot:
  the first entry of each name files its picture under the name's actor key, the key the core's
  map takes a live dot's token from, so every dot of that name shows it; a later entry of the
  name keeps its own picture under its list key, and a name no entry has (a boss's part) stays a
  dot (`enemies.test.ts`, `pictures.test.ts`). Built from the player's disc, never committed.
  _(the lead's brief, 2026-12-17, from the gaps issue: "the Enemy List pictures (SOTN-24) could
  be their tokens")_
- **SOTN-39** The Hearts counter shows the heart the game's HUD draws beside its Hearts count:
  `DrawHud`'s HP and Hearts frame (sprite 3: tpage 0x1F, u 0x20, v 0, 72 x 24, colour table
  0x172, `dra/5F60C.c`), read where the CD loader puts the player's `BIN/F_GAME.BIN` in video
  memory, cut to the frame's one red patch and the dark outline touching it. A frame with no red
  patch, or two, fails the build (`hud.test.ts`). Built with the icons, never committed.
  _(the lead's brief, 2026-12-17, from the gaps issue: "the HUD heart is part of the HUD frame's
  texture, not read yet")_
- **SOTN-40** Everything before the title screen reads as the title, so an emulator reset after
  play isn't kept as the player's session (the core keeps a run's other phases once it has
  reached play): the BIOS boot and the boot executable loading `DRA.BIN` (`g_api.equipDefs` not
  yet set, `dra/42398.c`), the engine starting up before it sets `Game_Init` (`g_GameState` still
  holding the boot's sector count, no state of DRA's), and `Game_Init`, which loads `ST/SEL` and
  plays the intro movie (`st/sel/logo.c`) and follows only start-up and the ending, both back to
  the title. A new game's opening movie
  (`Game_VideoPlayback`), the prologue's end, the ending and a scene or movie in play stay
  `cutscene`; loading a save stays `loading` (`source.test.ts`). _(mabelguide-ps1#2, from core
  #111: "read the BIOS boot and the intro movie before any save is loaded as `title`")_
- **SOTN-41** In Richter's game, the five time-attack records the game sets as it starts, to mark
  the events Richter can't play (Minotaur & Werewolf, Succubus, Death, the Keep's throne room and
  Maria's first meeting: "Eliminate the time attacks that Richter can't do", `dra/5F60C.c`), are
  not clears: their missions are hidden in his game, they aren't counted in Bosses Defeated, they
  have no clear time, and the walkthrough steps and the clock-room pin they tick stay open. The
  same records in Alucard's game, its Richter prologue included, are clears as before (`source.test.ts`, `pack.test.ts`,
  `addresses.test.ts`). _(mabelguide-ps1#1, section 3: "a new Richter save pre-sets some
  time-attack records, so a few first-castle walkthrough steps show done"; the 6684M TAS's
  Richter frames read 4 bosses beaten in the Castle Entrance's first room)_
- **SOTN-42** Ref keeps the pack's own sections, then reads like the game's manual, in its order:
  Backstory, The Story So Far, Characters and How to Play, in our own words from three sources or
  more, each person with a one-line summary that doesn't repeat their name (`manual.test.ts`).
  _(2026-12-21, the maintainer's Ref trial)_
- **SOTN-43** The Story So Far tells the prologue and Alucard's arrival from the start, and each
  later part once the save holds the game's own record of the scene that tells it: Maria's
  clock-room meeting, the Colosseum's pair, the Succubus, the Holy Glasses (time-attack records),
  the second castle opening, a Relic of Vlad held. The two last parts, whose own records no save
  has shown set, also wait for all five Relics of Vlad. Always-shown text names no twist (the
  throne room's truth, the second castle, its bosses, the ending) (`manual.test.ts`).
- **SOTN-44** Characters are the six people the US manual introduces and Death, whom its Rooms
  page names, shown from the start with a portrait and one line (SOTN-118); Shaft once the second castle opens
  (`manual.test.ts`).
- **SOTN-45** How to Play gives the PlayStation's default buttons, every use of each; each form,
  the double jump and the super jump only once its relic is found; "held" only where holding does
  something of its own (`manual.test.ts`).
- **SOTN-46** Each of Characters' people has the portrait the game's dialogue box draws of them,
  cut from the player's disc at asset-build time (each speaker's 48 x 72 page in a stage that
  tells their scene, in the colour table its cutscene draws them in, from the stage's palette
  definition), never committed; the picture is the entry's own `icon`, so it shows only where
  the entry does, but for a walkthrough step that shows a person it names (SOTN-125), and Shaft's is
  kept back with him (`portraits.test.ts`, `map.test.ts`).
- **SOTN-47** Inventory lists what Alucard carries now beyond the key gear, a slot for each piece
  in the list the Equip screen sorts it into (weapons, shields, potions and usable items, food,
  thrown items and bombs, head, body, cloaks, accessories) with its picture and how many he owns,
  held and worn counted (`g_Status.equipHandCount` and `equipBodyCount`, one more for each hand or
  slot wearing it, a two-handed weapon once for both hands); a piece he doesn't own has no slot at
  any spoiler level, since the game keeps counts, not a record of ever having one, and a list has
  no total; Richter's game has none of them (SOTN-121). A tap opens the piece (SOTN-140). The key gear's slots show their counts too. Names are the disc's, pinned by a disc-gated test;
  pictures are cut from the player's DRA.BIN (`equipment.test.ts`, `source.test.ts`).
  _(issue #1, section 5: "Common consumables and non-key weapons and armour aren't Inventory
  slots")_
- **SOTN-48** A person met on the map is drawn as their face: the Librarian's and Maria's NPC pins
  take as their token a 48 x 48 square of the portrait their dialogue draws (SOTN-46), built with
  the portraits on the player's PC; a person with no portrait (the Ferryman) keeps the map's
  person icon, and a pin not yet named shows no face (`portraits.test.ts`).
  _(issue #1, section 4: "NPCs share the core's generic person icon")_
- **SOTN-49** A build of the maps starts with the zone Alucard is in: the whole map of its castle, which
  the zone's map shows too, then the zone, then the zone's picture. Then come the other maps, their
  pictures, and last the icons and the lists (`map-first.test.ts`). _(the maintainer, 2026-12-24; the
  core's MAP-51)_
- **SOTN-50** A map doesn't wait for its picture: each castle's drawing and each zone's map, line plan and
  pins, is a part of its own, and each one's picture (SOTN-17, SOTN-18) another, so on a first build a
  zone shows as its line plan, its unentered rooms kept back as always (SOTN-15), until its picture is
  drawn. A zone's picture hands in its place again, so screens look for it when it lands
  (`map.test.ts`, `map-first.test.ts`). _(the lead, 2026-12-24, issue #5: the zone's map waited 98 s
  for its castle's picture)_
- **SOTN-51** The rooms' pictures have what the game places in them beside their tiles: back walls,
  doors, candles and torches, busts and tables, water, lifts and platforms, each where and as a first
  visit finds it (a wall that breaks is whole, a platform at its start), at the game's own depth among
  the tiles, and on the colour the game clears the room's screen to, the tiles in the colours an object gives them. They are drawn by the disc's own
  code, run on the player's PC in memory of the build's own, so nothing of it is committed
  (`objects.test.ts`, `render.test.ts`, `psx-cpu.test.ts`, `psx-gte.test.ts`, `psx-gpu.test.ts`; against
  the game's screen in a TAS run's snapshots with `SOTN_ROM` and `SOTN_SNAPSHOTS` set, those with the
  game not between rooms and nothing in the room broken or beaten since it was entered). _(the lead,
  2026-12-24: "make the drawn rooms look like the game's")_
- **SOTN-52** A room's picture shows no enemy, boss, person, relic or pickup (pins say those), nor a
  hidden stair, lift or switch, nor what the game fixes to the screen rather than the room
  (`objects-left-out.ts`). _(the lead, 2026-12-24)_
- **SOTN-53** An object whose own code fails, or a shape that can't be drawn, is left out and the rest
  of the room drawn; a room whose objects can't be set up or put in order is drawn from its tiles. A note beside each
  picture (`notes/picture-<id>.json`) says what was left out and why. _(the lead, 2026-12-24)_
- **SOTN-54** Vitals show "To next level" beside Level: the EXP still needed, the figure the Status
  screen calls NEXT, worked out as the game does from its own table in memory, 0 at level 99 alone
  (`source.test.ts`; `addresses.test.ts` with `SOTN_ROM` set; the shared saves' Status screens with
  `SOTN_SAVE_RUNS` set). _(the maintainer, 2026-12-24: "no exp bar, cannot see when I will level up
  next")_
- **SOTN-55** A zone's Local map pins what the player works to open the castle up, each where the
  player's own disc places it and worded by what it does ("Lever: starts the elevator"), under Map
  Options' Levers & Switches, Elevators and Hidden Ways. The Outer Wall's come first: its elevator's
  lever, the elevator at each stop, the wall that breaks and the hidden lift behind it. One whose
  own code stands it elsewhere (the Castle Keep's lift, the caverns' crate) is pinned where that code,
  run from the disc at build time, puts it. One the disc
  places more or fewer times than the pack expects, or outside its zone, fails the asset
  (`switches.test.ts`, `map.test.ts`, `source.test.ts`, `addresses.test.ts`). _(the maintainer,
  2026-12-24: "you need to trigger the switch at the top of the elevator shaft, yet its not, its even
  higher")_
- **SOTN-56** A lever's pin is ticked off by the flag the game sets when it's worked, and is named once
  the game's map shows its square or any stop of the elevator it starts, so an elevator that won't run
  leads to its lever; an elevator, which stays of use, is never ticked off (`switches.test.ts`).
- **SOTN-57** A hidden way (a wall that breaks, a hidden lift) is named only once the game records it
  found, whatever the map shows: "Only what I've found" leaves it out, the default level draws a "?"
  (`switches.test.ts`).
- **SOTN-58** A bar on the Map and in the vitals shows how far through his level Alucard is: the pack
  names its level progress and sends how much EXP the level takes from start to end beside what is
  left of it, both from the game's own table. No layout lists the first as a number; level 99, which
  has no next, sends none, and the moment a level is due nothing is said to be left (`source.test.ts`).
  _(mabelguide#458)_
- **SOTN-59** Every zone of the first castle that has them pins its levers, switches, buttons,
  elevators, gates that open from one side and breakable walls, floors, rocks and steps, each where
  the player's own disc places it. Gates have a Map Options switch of their own, Gates & Blocked
  Ways. A first-castle pin says nothing of the second castle (`switches.test.ts`;
  `switches-decomp.test.ts` holds each to its code with `SOTN_DECOMP` set).
- **SOTN-60** Each is ticked off by the flag its own code sets, or by its one bit of a flag several
  share (the Clock Tower's four small walls); one the game keeps no flag for (a spike button, a wall
  gear) is never ticked. A switch is named once what it works is on the game's map, and a hidden
  door no flag records once the room behind it is (`switches.test.ts`, `switches-decomp.test.ts`).
- **SOTN-61** The Map shows what a hurt enemy, and any boss in a fight, has left: the pack sends each
  live enemy's hit points left and what it started with, from the game's own enemy table, and which
  one is a boss. A boss made of several entities has its
  health once, on the one the game takes the hits from; what can't be hurt has none, and one with
  more left than its row has no full amount while it has. A dying enemy or boss is still the one its
  pieces belong to, so nothing left behind passes for it, and a piece that can't be hit is no second
  enemy. Followed hit by hit, one only loses health until it dies (`source.test.ts`,
  `live-enemies.test.ts`, on the frames of Slogra and Gaibon's fight with `SOTN_SNAPSHOTS` set).
  _(mabelguide#458)_
- **SOTN-62** The second castle's zones have theirs too, from their own stages' object lists and
  flags, named by the second castle's map alone. The switches and lifts a new game sets going by
  itself have no pin to look for (`switches.test.ts`, `switches-decomp.test.ts`).
- **SOTN-63** An enemy stays on the Map after its first hit with the Faerie Scroll on, which made the
  game mark it as it marks its parts (`source.test.ts`).
- **SOTN-64** A boss the scene before its fight hides (the Succubus as Lisa, the last Dracula out of
  sight) isn't on the Map, its pin or its bar, until the scene has shown who it is
  (`source.test.ts`; `live-enemies.test.ts` with `SOTN_DECOMP` set). The Gold Ring's step goes to the coffin room, the last place
  he can see, on both maps and in its picture: its "Show on map" opened the dream and named her
  (`goal-pins.test.ts`, `bosses.test.ts`). _(mabelguide#469; the step, the walk of 2026-12-27)_
- **SOTN-70** A walkthrough step says where to start, which way to go, what to do there and how you
  know it worked, and names the abilities it takes. Each direction, door, switch, lever or lift a
  step or a Where line names is where the player's disc puts it: the test holds the words beside the
  rooms and objects of the stage's own layout (`guide/route.test.ts`). _(the maintainer, 2026-12-24,
  after hours of play: "it says at one point to get the dog transformation thing, you need to trigger
  the switch at the top of the elevator shaft, yet its not, its even higher. More detail")_
- **SOTN-71** Each boss of the first castle says how to fight it on its own Enemy List card, and on
  its live dot's where the list has one entry of its name: what it does, how to avoid it, when to
  strike. Our own words, with no number or element (the card has those from the disc), and nothing of
  what's still ahead, since a card shows its Tip at every spoiler level (`tactics.test.ts`).
  _(the maintainer, 2026-12-24: "more detail on the enemies, how to beat/weaknessess")_
- **SOTN-72** A boss's step has the boss's own pin (SOTN-94), so "Show on map" goes to the fight (the Succubus's goes to the
  coffin room, SOTN-64); the
  save room to use first is in its text, and is that step's zone's (`guide/route.test.ts`). _(the maintainer,
  2026-12-24: "the map is the big big sell"; the player's pass, 2026-12-25: the boss's step showed the
  nearest save room)_
- **SOTN-73** Ref's Enemies can be narrowed to an area, and opens on the one the player is in: the
  enemy notes say which areas each entry of the Enemy List is met in, read from what the player's disc places in each stage and
  each boss's room, and what those make in turn; never by hand, and never committed. An entry met
  nowhere stops it, since that's a read gone wrong. An area is offered once its place may be named (SOTN-03)
  (`enemy-areas.test.ts`, `enemies.test.ts`; `map.test.ts` with `SOTN_ROM` set). _(the maintainer, 2026-12-24: "how about a filter under enemies
  instead, incase we want different filters later like by area etc")_
- **SOTN-74** Ref's Enemies can be narrowed to the bosses, each still unnamed until the game's list
  names it: the ones the game keeps a
  boss time for, and every enemy a boss's own room is made of (`enemy-areas.test.ts`). _(the
  maintainer, 2026-12-24: "with 146 enemies, its difficult to find the boss")_
- **SOTN-75** The second castle's steps do what SOTN-70 asks of the first's, in an order that walks
  the castle once: each starts where the last one ends, a boss's step pins its fight (SOTN-72),
  and the heirlooms' Where lines give the room, all held to the disc's layouts
  (`guide/route.test.ts`). _(the maintainer, 2026-12-24: "the guide can be a little disjointed")_
- **SOTN-76** Each boss of the second castle, and the ordinary enemies of both that give the most
  trouble, say how to fight them as SOTN-71 has the first castle's bosses do: every entry
  SOTN-74 calls a boss has a Tip (`tactics.test.ts`). _(the maintainer, 2026-12-24: "more detail on
  the enemies, how to beat/weaknessess")_
- **SOTN-77** The rooms under the Castle Entrance's trap door, which the PlayStation game never opens
  from above, are in no list of rooms left, have no save room pin and no unexplored mark, in either
  castle; both maps keep them secret (SOTN-91). They are found on the player's disc at build time, by filling the
  castle's open tiles from behind the door; a fill that finds another way in fails the asset
  (`sealed-rooms.test.ts`, `rooms.test.ts`). _(mabelguide-ps1#1: three cells the game doesn't count)_
- **SOTN-78** Where one game screen meets the next below it, a drawn room's rows come from the screen half way
  between them when that joins the two clearly better across the screen's width (a gap narrower than that can stay), and a sky the
  game holds still, whose edges don't meet, has every other copy turned left to right so they do
  (`render.test.ts`). _(mabelguide-ps1#1)_
- **SOTN-79** What a room's layout sets up at each of its ways in is drawn on every screen of the room,
  as in play: the Long Library's far shelves, the caverns' lakes and falls (`objects.test.ts`).
  _(mabelguide-ps1#1)_
- **SOTN-80** Every use of a button is in the game's own code for the US PlayStation release, and the
  test names the function. A use that takes several relics shows once all are held, and a form's
  spell once it's been cast too (`controls-decomp.test.ts`, `manual.test.ts`). _(mabelguide#540)_
- **SOTN-81** A relic's and a spell's own text names the button and the hold the game takes: mist is
  L1 alone, Wolf Charge Square alone, swimming takes another relic too, which How to Play names
  once both are held, and the two spells with a held Up say how long (`manual.test.ts`, `controls-decomp.test.ts`). _(mabelguide#540)_
- **SOTN-82** Ref's On screen page says what each thing the game draws over play is, when it
  changes and when it isn't there, and a picture of that display is put together on the player's PC
  from their disc, with a place on it for each callout it can show: inside it, apart from the others, at most 12,
  beside the thing and never over its words or digits (the maintainer, 2026-12-26);
  what it can't show (Alucard's own numbers, a level up, an area's name, Richter's bars) is told below it
  (`on-screen.test.ts`). _(mabelguide#540)_
- **SOTN-83** Each of the castle's obstacles says what gets past it: every item it takes (a relic and
  the form it works in both), or in words where it takes none, such as a switch, a wait or a weapon
  (`guide/guide.test.ts`). _(mabelguide#540)_
- **SOTN-84** A spell's name and motion in Ref's spell table wait until it's been cast or bought, as in How to
  Play, unless the player's spoiler setting shows everything (`manual.test.ts`). _(mabelguide#540)_
- **SOTN-85** Ref's Weapons is a grid of pictures, a card for each weapon, shield and thrown item
  Alucard has now, whose details open under its row: what kind it is, and what it does that a plain
  swing doesn't. One he hasn't is left out at every spoiler level and nothing says how many there
  are; a shield's spell waits for a weapon that wakes it (`weapons.test.ts`). _(mabelguide#540: "icon,
  name, what it does, shown on finding it")_
- **SOTN-86** Each motion, MP cost, pair and kind a Weapons card gives is the player's disc's: a
  weapon whose own def names a move has its motion on the card and no other has one
  (`weapons.test.ts` with `SOTN_ROM` set). A number or an element is never written there.
  _(mabelguide#540)_
- **SOTN-90** The Castle Entrance's two tall outside rooms each have one sky from top to bottom, in either castle:
  its clouds, which the game holds still on the screen, are turned upside down every other copy from the
  ground on, so none is cut off flat, and its far trees stand at the ground alone, not in the air a
  screen away (`render.test.ts`; `objects.test.ts` with `SOTN_ROM` set). _(mabelguide-ps1#1)_
- **SOTN-91** A map the player has finished looks finished: a room nobody can enter is not
  marked unexplored on the Local map or the Whole map: it is drawn as nothing until the save has been in it, as a
  glitched one can. Those are the trap door's (SOTN-77) and every room or cell of a stage that its castle's own map
  doesn't have. Two of those are entered in play and never recorded by the game: the road Alucard comes in by,
  always drawn in his game and secret in Richter's, which starts past its shut gate, and the last fight's arena, drawn on both maps
  once the fight there has begun, after Dracula's talk. Two stages of
  one zone share no room id, so a doorway is never held back by another stage's room
  (`sealed-rooms.test.ts`, `map.test.ts`). _(the player's pass, 2026-12-25: with 208% explored, five
  blocks of the Castle Entrance stayed grey)_
- **SOTN-92** A save or warp room's pin is named once the game's own map shows the room (entered, or on the
  bought map), as a relic's is (SOTN-12), and "?" until then; where only what's been found is shown it
  goes with its room (`map.test.ts`). _(the player's pass, 2026-12-25: "Only what I've found" pinned every
  save and warp room of the castle)_
- **SOTN-93** What lies on the floor is not drawn on the Map as a person: a drop is gone in seconds, and
  what stays has its own pin by its name (SOTN-12, SOTN-25) (`source.test.ts`). _(the player's pass,
  2026-12-25: green people called "Pickup")_
- **SOTN-94** Each boss the game records a win of has a pin on its zone's own map, in the room it's fought in, by what the
  player's disc places there and never committed; a fight the disc has nowhere, twice or outside its zone
  fails the asset. The pin is named no sooner than the guide's step for the fight (the Succubus's not until her scene has shown who she is, SOTN-64), is held back with its
  room where only what's been found is shown, is ticked by the game's record of the win, and its card says
  how to fight the boss (SOTN-71) before the fight too, behind a Reveal where it names something not found yet (the core's
  SPOILERS-19). The Keep's throne room is named as a room (SOTN-05), with no
  such advice. A fight Richter's game doesn't have isn't on his map (`bosses.test.ts`). _(the player's pass,
  2026-12-25: a boss step's "Show on map" went to a save room, and the next boss had no advice until it had
  been hit)_
- **SOTN-95** Maria's pin, and Death's by the gate, goes once its scene has played, since they aren't there any more; until then the
  map keeps them back as it did (SOTN-19) (`npcs.test.ts`). _(the player's pass, 2026-12-25: two of her
  faces stayed in the Royal Chapel)_
- **SOTN-96** A boss's quest names the boss as the guide does, never by the number the game's table
  gives a second fight ("Doppleganger10"). Ref's Enemies keeps the game's own list's names, that one
  included (SOTN-23) (`bosses.test.ts`). _(the player's pass, 2026-12-25)_
- **SOTN-97** Rooms Explored Here reaches its total: it counts only the squares a player can enter, which are those the
  game's own map of the castle draws, less the three behind the trap door (SOTN-77). That map is read where the game
  keeps it, so the prologue and the nightmare, which are off it, show no count, nor does a boss's own room while the fight's
  overlay is loaded, which lists no other. They are the very squares the rooms list (SOTN-22) gives the area, each in one
  area: a passage between two goes to one of them, and the corner of a room that the map draws as a neighbour's goes to
  the neighbour. A Rooms Not Explored pin waits for its own room's squares; Castle Center's are left out of Richter's
  game, where its floor never opens. The second castle's has the
  squares of the Reverse Caverns the game paints on there (`dra/5087C.c`), read from the player's `DRA.BIN`: both
  castles' rooms are then the game's own 942 and 1,890, in the counts, the rooms left and on both maps
  (`castle-map.test.ts`, `second-castle-map.test.ts`, `source.test.ts`, `rooms.test.ts`). _(the lead, 2026-12-25: a finished area read
  27 of 31 for good)_
- **SOTN-98** A pin's card says what the game marks done in the word for it: a relic, a Max-Up or an item is
  "Collected", a boss "Beaten", a switch "Activated", a gate or a hidden way "Opened"; the Keep's throne room not until the
  second castle opens, since the word tells of a fight (SOTN-05). A save or warp room, an exit, an elevator and an unexplored
  room are never marked done (`pack.test.ts`, `bosses.test.ts`, `switches.test.ts`). _(the lead, 2026-12-25: a potion taken said "opened")_
- **SOTN-99** How to Play is a set of moves for each body: on foot, as a bat, a wolf or mist, as Richter,
  and in the menus, each on its own drawing of the pad, with what is the same in all of them (pausing,
  the map, quitting) joined to each. A form's set opens with the relic that gives the form, Richter's
  while he's played, the opening fight included, or once the game is beaten. A move says all it
  needs, relics and plain things such as MP or a sub-weapon, and its motion as arrows; it isn't there at
  any spoiler level until what it needs is found, and a form's spell not until it's cast. A set's notes name no
  relic but its own form's (`manual.test.ts`, `controls-decomp.test.ts`). _(mabelguide#540)_
- **SOTN-100** Ref has the manual's pages in the maintainer's order: Story (opened by the game's logo),
  Characters, Controls, On screen, Relics, Weapons, Spells, Enemies and Castle, then the Librarian; two
  more, on the second castle and the endings, aren't listed until the save has reached them, unless the player's
  spoiler setting shows everything, which lists them from the start. The prologue, though Richter is played in it,
  reaches neither: the ending of his own game waits for that game, or for the game beaten. Every section of Ref is on one page.
  Relics is what each relic found does; one not found is left out at every spoiler level (`manual.test.ts`, `save-runs.test.ts` on a new save, a middle one and a
  finished one). _(mabelguide#540)_
- **SOTN-101** The two chapters of finds the story doesn't need, one a castle, are optional: the next
  step passes them by while the story has a step left, and comes to them after it. They're listed after the
  story too, so passing one by names none of its finds (`guide/guide.test.ts`). The Spirit Orb is one of them: in a
  story chapter, a player who walked past it left that chapter at 3/4 for good, with nothing saying why.
  _(mabelguide#565)_
- **SOTN-102** A zone the save has reached is named on a device that never saw the player there, by the same
  record that names its missions (SOTN-03); the second castle's places keep no record each,
  so all count from when it opens; any other place with no record says nothing
  (`story.test.ts`, `save-runs.test.ts`). The first castle's Warp Rooms: SOTN-114. _(mabelguide#565)_
- **SOTN-103** Ref says from the start what each of the nine sub-weapons does as Alucard throws it, in the same words
  as its item card, and which costs the fewest and the most hearts by the player's disc; a card says so
  where Richter's throw differs (`sub-weapons.test.ts`,
  `controls-decomp.test.ts`). _(the maintainer, 2026-12-25: Ref is to be a living version of the printed manual)_
- **SOTN-104** Ref says what poison, a curse and stone do and what ends each, how food and medicine are used, and what
  a save room gives, and that the bought castle map marks only part of the castle, each from the game's code (`controls-decomp.test.ts`). _(the maintainer, 2026-12-25)_
- **SOTN-105** The Librarian's page lists what else his menu does: buying gems, a boss's tactics once that fight has
  started, and the sound test once the game is beaten (`controls-decomp.test.ts`). _(the maintainer, 2026-12-25)_
- **SOTN-106** On the pad of How to Play, the words beside each button fit one line, a move's sentence doesn't name
  again the relics drawn under it, and Start is "Pause" in every set: only the pause screen's own set says Start
  opens it, for Alucard, since Richter has no menu (`manual.test.ts`, `controls-decomp.test.ts`). _(the lead, 2026-12-25,
  from the new controller page)_
- **SOTN-107** A Max-Up's row names the room it's in, in our words, so no two of a list read alike within an area,
  and opens to a sentence on getting there and Show on map. The Life card opens the Life Max-Ups alone and the
  Heart card the Heart Max-Ups. The words name no boss nor how a hidden way opens, and the disc bears out which of
  a pair is left or higher and which lie inside something to break (`max-up-places.test.ts`). _(the player's pass,
  2026-12-25: rows read "Life Max Up, Life Max Up, Heart Max Up")_
- **SOTN-108** An optional boss not beaten says what the way takes, ticked once held, where the fight is and how to win
  it, a line or two each: the guide's step has the route in full and the boss's pin the tactics, as the section's note says. The second castle keeps no record of which places were reached, so its optional bosses' missions and
  pins are named only once the fight has begun or is won, and its guide steps, and a relic's Where line, name the
  arena by its place (`bosses.test.ts`, `guide/guide.test.ts`). Richter's game reads the same words, so a
  relic on the way is said to be Alucard's need. None is named before its place or its fight (`pack.test.ts`).
  _(the player's pass, 2026-12-25: a lone "1. Fight started")_
- **SOTN-109** Each spell's row in Ref has its motion, the one How to Play draws, beside its name with the row closed as
  well as open (core #628), and opens to what the spell does (`pack.test.ts`). _(the player's pass, 2026-12-25:
  Hellfire opened to no motion)_
- **SOTN-110** A relic's row in the relic lists has that relic's own picture (the game draws one card for all the
  familiars), and an item's card says its place once (`pack.test.ts`). _(the player's pass, 2026-12-25)_
- **SOTN-111** Current Sub-weapon draws all nine by name in play, plainly, with a ring on the one held: the game keeps only
  that one, so none is "not found" (`pack.test.ts`). _(the player's pass, 2026-12-25: eight "?" at 169.5%)_
- **SOTN-112** Richter's game has no relic pins, relic rows or relic counts: the game marks every relic found as his
  game starts, so each would be ticked for one he never saw (`map.test.ts`, `pack.test.ts`, `source.test.ts`).
  _(the player's pass, 2026-12-25: green ticks in rooms never entered)_
- **SOTN-113** An enemy whose name two entries of the Enemy List share with other numbers (the Axe Knights) gives both
  on its name's card, "32 or 42", a boss's excepted; a live one's card gives its own since SOTN-148 (`enemies.test.ts`). _(the player's pass, 2026-12-25)_
- **SOTN-114** The first castle's Warp Rooms are named once the game has marked one of them entered
  (`g_CastleFlags[WRP_UNLOCKS]`, set as a Warp Room starts, `st/wrp/warp.c`), on any device: the area, its rooms in the
  Rooms list and the exits that lead there (`story.test.ts`, `save-runs.test.ts`, `addresses.test.ts`).
  _(mabelguide#565: "To Castle Warp Rooms" a "?" at 48%, 140% and 188%)_
- **SOTN-115** The Lesser Demon is a story boss: books shut both ends of his room until he falls (`st/lib/unk_3B200.c`), and
  the Soul of Bat, which later steps need, is past him. A boss whose step is in a story chapter is
  a Main Quest, one in an optional chapter a Side Quest, never both (`pack.test.ts`). _(the player's pass, 2026-12-25)_
- **SOTN-116** Once the second castle opens, the strip counts the first castle's relics and Vlad's side by side
  ("Relics 21/21 · Vlad 3/5"), in either castle, and leaves the map's percent to the Map box, so the area's name fits on a phone; before that it counts the first's alone. Items' top box says "Castle relics",
  the list it opens, so its 21 isn't taken for all of them (`source.test.ts`, `pack.test.ts`). _(the player's pass, 2026-12-25)_
- **SOTN-117** Each Rooms row (SOTN-22) says where its room is by what is near it: how many squares of the map, and
  which way as the map draws them, from a save room, a warp room or an exit of its own area, the nearest by the
  doors the castle's map draws, or one at least four squares nearer on the map itself. Where an area has several, the word for one ("the top save room") is true of it and
  of no other the map pins. A row names no boss, relic or other area, nor where an exit leads, so every spoiler level may
  show it; no two rows of an area read alike. A row says nothing more, so one tap
  opens the map on its square (ITEMS-45); its column and row are its name where nothing is near.
  Worked out from the player's disc as the maps are built, never committed: maps built before say the column and row until
  they are built again (`room-words.test.ts`). _(mabelguide-ps1#13: a fresh player couldn't use "Column 15, row 12")_
- **SOTN-118** A person in Characters has one line under the name, true from the first save to the last. What
  the game tells of them after that joins it once the save has met them or reached the part of The Story So Far
  that tells it, each as a row with its own reveal: with no state, or a flag not read, none is told. Told as past, so no later part undoes
  it: in the second castle Richter is himself again and Maria's search is over. Richter's own game, which starts with
  the second castle open, tells none of them (`manual.test.ts`, `save-runs.test.ts`).
- **SOTN-119** Richter's own game has no Next and no chapters: the walkthrough is Alucard's, and the page says it
  doesn't know this game. The prologue, the start of Alucard's, keeps his (`source.test.ts`, `save-runs.test.ts`).
  _(mabelguide-ps1#14: his game asked for the prologue)_
- **SOTN-120** No section of Ref draws two entries with one title, whatever is read: no state, a state without the
  flags, or any save (`manual.test.ts`, `save-runs.test.ts`).
- **SOTN-121** While Richter is played, in his own game or the prologue, no relic is told as held, whatever the
  game's memory marks: not in Items, Gear, Ref, Missions or any reveal. In his own game Items leaves out the
  relic, card and heirloom grids, which are Alucard's, and keeps the sub-weapons (`source.test.ts`).
  _(the lead's pass, 2026-12-26: all five relics of Vlad at 1 min 16 s)_
- **SOTN-122** On the pad of How to Play a button that does nothing until a relic is found says "?" and that it takes
  something not found yet, and its move once the relic is held; with spoilers at Everything it says its move from the
  start, with the relic named as not found yet. Mabel draws both from the move's own row (the core's PADREF-100 to 103);
  the pack writes no "?" row. Neither shows while Richter is played, whose buttons no relic wakes, nor for a spell not
  cast yet (`manual.test.ts`). _(mabelguide#540: the
  ticket's Controls page asks for it; L1, R1 and R2 were drawn faint and couldn't be tapped)_
- **SOTN-123** A step of the walkthrough that names a pin has one pin on its castle's Whole map, in its own area's
  square, with the name, picture and reveal of its Local map's pin. A fight's or a lever's is drawn only while Next is
  that step (sdk MAP-421), and so is a person's or an item's. Every step names one but the tallies:
  Death by the gate, Maria, the Librarian, the Caverns' switch, the Clock Room's lift, the second Clock Room's middle (its statues' pin, not the save room its text names after), the Spike Breaker and the Silver Ring
  have theirs. A tally is done with the last step above it, so it is never Next (`guide/guide.test.ts`). A relic or a save room
  the Whole map already pins keeps that one pin, always there and marked while Next is it. The Gold Ring's is the save room its
  coffin seems to be (SOTN-64). The prologue's step has none, for no room leads there. A goal of one castle is never on the
  other's map (`goal-pins.test.ts`). _(the lead, 2026-12-26: "nothing is ringed today" on the Whole map)_
- **SOTN-124** Ref's Controls page has only what has buttons: the pad, each body's moves, the pause screen and
  what works any time. Hearts and sub-weapons, relics, spells, levels, ailments, food, save rooms and the map are a
  page of their own after On screen, How to play (`manual.test.ts`). _(the maintainer, 2026-12-26: "why is levels
  and stats under controls, content is fine, its just the location")_
- **SOTN-125** Each step of the walkthrough shows who or what it is about, one or two pictures the pack already
  has (MISSIONS-43), or `step-pictures.ts` says why it shows none; nobody where who is fought is held back (SOTN-05,
  SOTN-91). _(core #731, the maintainer, 2026-12-26:
  "the rest has lots of pictures, this is just a bit of a slab of text")_
- **SOTN-126** Each of the Clear times has the picture of who or what it is of beside it (MISSIONS-51), or
  `step-pictures.ts` says why it has none: nobody where who is fought is held back (SOTN-05, SOTN-91), so never
  Shaft. A time not yet made has no entry (SOTN-08), so no picture either. _(core #731, the lead, 2026-12-26)_
- **SOTN-140** A tap on any piece Alucard carries opens its card, as a relic's does, and the card says what it does: a
  weapon, shield or thrown item in Ref's Weapons' own text (SOTN-85), the rest in our words, with none of the game's
  numbers. The stats a worn piece moves and how much, its elements and a food's size are held to the player's disc
  (`piece-guide.test.ts`). _(the maintainer, 2026-12-26, from a list: "tapping one should tell you about it and where
  to find it, as relics already do")_
- **SOTN-141** The card says where the piece comes from, and never nothing: each place that still has one lying in a room, or
  that he took what was there; that the Librarian sells it at some point, never when, with Librarian's Stock (SOTN-28) named for
  what he has now; that enemies drop it; a gift, with "Once only." where the game gives it once; for food, a Meal ticket.
  A pack can't see the spoiler level, so the card reads the same at all of them, "Only what I've found" included: of a piece
  he holds, that a place he has reached has one not taken yet, and never how many. The rooms, whether he sells it and which
  pieces are dropped are held to the player's disc; which pickup is which piece is the decomp's `PrizeDrops`. The pieces with
  no room, drop or shop are a list that only shrinks (`piece-guide.test.ts`). _(as SOTN-140)_
- **SOTN-142** The card names no place not reached, at any level: one in the first castle is "a place you haven't been yet",
  and nothing hints at the second before it opens (SOTN-03, SOTN-04). Once it opens, all its places that hold one are named
  at once, as its zones are everywhere else. The Librarian is named once met. The pack names no enemy: which one drops it is the
  disc's own table (SOTN-16), and the app names those met from it (SOTN-150; `piece-guide.test.ts`,
  `spoilers.test.ts`). _(as SOTN-140)_
- **SOTN-143** "Show on map" opens the pin of a piece in the first place reached that has one, taken or not and at every
  level; a piece lying in no place reached has none. A choice between several places' pins would take an entry for each
  pickup, past SOTN-144's limit (`piece-guide.test.ts`). _(as SOTN-140)_
- **SOTN-144** The pack is at most 550,000 bytes as JSON: a phone reads all of it each time it wakes
  (`piece-guide.test.ts`). _(the lead's review, 2026-12-26: the first cards took it from 314 to 1,313 KB)_
- **SOTN-147** Every enemy of the game's Enemy List has a tip on its card in Ref: the ones SOTN-71 and SOTN-76 leave out
  say in one line, no longer than 95 letters, what they do that hurts and the answer to it. No two are alike, none names
  another enemy, a relic or a place, and none tells the player to attack with what the card says is wasted on it
  (`tactics.test.ts`, the sweep of the list with `SOTN_ROM` set). A name the list has twice says it on its list cards only.
  Each is what the enemy's own code does (sotn-decomp). The tips are in the enemy notes the player's PC builds, so they
  show once the game's maps are built again. _(the maintainer, 2026-12-24: "more detail on the enemies, how to
  beat/weaknessess")_
- **SOTN-148** An enemy's card says what it drops, read from the player's disc (`enemy-drops.test.ts` holds the rows on
  it, `enemies.test.ts` and `source.test.ts` the reading). What falls less than once in 200 kills by the enemy's two
  rates alone is said to come rarely, never with a number, as luck and the Ring of Arcana raise it; Paranthropus's ring is said to wait for
  the game to be beaten, with the gem that falls until then. The axe is named; hearts and money, which any enemy that
  drops things gives, are left out. Tapped on the Map, an enemy that shares its name with another gives its own row's
  facts, drops, picture (its dot's too, `pictures.test.ts`) and tip, and a boss met elsewhere as an ordinary enemy lists no drops in the boss fight, as it
  has none there. A table that can't be read fails the build, so no card says an enemy drops nothing. No line names a
  relic or a twist, and none is hidden on an Alucard save at any level. Shown once the game's maps are built again.
  _(the lead's brief, 2026-12-27)_
- **SOTN-149** An optional boss's row in Side Quests, not beaten, has "Show on map", which goes where his step in the
  walkthrough goes: the pin of his fight, which each area's map has (`goal-pins.test.ts`). A row a spoiler level
  still keeps back is a "?" with no button until it is revealed, and the pin then keeps its own "?". A beaten one has
  none, nor has a fight Richter's game leaves out. No level draws a row by name while its pin is unnamed
  (`side-pins.test.ts`). _(the lead's brief, 2026-12-27, as Zelda's OOT-170)_
- **SOTN-150** A piece's card names the enemies that drop it, on its "Dropped by" line (core #766, sdk 0.47.0). Each drop
  in the notes built from the player's disc says which piece of the bag it is, every drop but the axe, which is a
  sub-weapon. Each is an entry of the game's Enemy List, named once the player has met it, as in Ref; how rarely it
  falls stays on the enemy's own card. With none to name, a sentence says enemies drop it and that the Manual names each
  once met, or, for the two pieces only an enemy outside the list drops, that one does now and then. A piece no
  enemy drops has no line, and no word of it tells of the second castle. Shown once the game's maps are built again
  (`enemy-drops.test.ts` on the player's disc, `piece-guide.test.ts`). _(the lead's brief, 2026-12-27)_
- **SOTN-151** An enemy the game marks as one that can't be hurt (`g_EnemyDefs` gives it 0x7FFE or 0x7FFF hit points, as
  the Stone Skull) says "HP Can't be killed" on its card and never that number, and keeps its tip. One
  whose own code sets its hit points as it appears (the Vandal Sword) gives those, not its row's
  (`enemies.test.ts`, `enemy-drops.test.ts` on the player's disc). _(a fresh judge of the pictures, 2026-12-27)_
- **SOTN-152** An Enemies picture is the enemy's own body, drawn as large as it can be: a stray dot apart from it is left
  out, and so is a thrown thing or an effect apart from it when the enemy is drawn larger without (the Skeleton's
  bone). What is near it (a flail's ball), another body of its own (two Bats) and every part of one
  that is several floating things stay. The few enemies the rule doesn't fit are listed, each with why
  (`enemy-figure.ts`), among them two whose near-black glow is left out. A live enemy on the Map is drawn from
  the same picture (SOTN-38). Shown once the game's maps are built again (`enemy-figure.test.ts`, also on the
  player's disc). _(a fresh judge of the pictures, 2026-12-27: "a small skeleton with its thrown bone far above")_
- **SOTN-153** Play Time reads as time played in its first hour too: "42s", "8m 31s", then "2h 24m 58s" (sdk 0.48.0's
  `playtime`), never as a lap time. Clear times stay as the game's own records write them (`pack.test.ts`).
  _(found in a sheet of pictures, 2026-12-27)_
- **SOTN-154** Each step of the walkthrough says by name, in its first sentence, where its way starts ("From Hippogryph's
  arena ...", "In Marble Gallery ..."), never "the arena" or "the lifts" of a step before it: the player may be anywhere
  (`guide/guide.test.ts`). _(a fresh judge of the pictures, 2026-12-27: "Warp to the Outer Wall if you left it")_
- **SOTN-155** Once the second castle's Max-Ups and room items join the totals, their cards say so: "Items Found, both
  castles". Until then they read as they did, and no level tells of the other castle by them. Each card's list is headed by the
  same count in either castle, taken from its rows (`source.test.ts`,
  `pack.test.ts`). _(as SOTN-154: the total went from 143 to 278 with no word)_
- **SOTN-156** In Side Quests the second castle's optional bosses have a heading of their own, "Optional Bosses, Later in
  the Game", so a row not seen yet says whether it is for now or for later, and nothing of the second castle
  (`pack.test.ts`). _(as SOTN-154)_
- **SOTN-157** Items draws the five Relics of Vlad under the heading "Late-Game Relics" from the start, each a "?" until
  the second castle opens, in place of a box with no heading that only said "Not seen yet". The heading is the same after,
  so it names no twist (`spoilers.test.ts`). _(as SOTN-154)_
- **SOTN-158** On the Local map, the door Next's step goes through is marked "Door to take" while Next is that step, in
  each area on the step's way, at every level that shows Next. It never says where it leads, and the door's own pin
  stays a "?" until the area behind it is seen. Where each door is comes from the player's disc
  (`door-pins.test.ts`, on the disc too). Shown once the game's maps are built again. _(as SOTN-154: "take the left
  one", and both doors "?" on the Map)_
- **SOTN-159** Each boss in Side Quests has his Enemies picture before his name (sdk 0.49.0's `shows` on a mission), the
  first two of the three false heroes for theirs. A row not named yet stays a "?" with no picture, so a picture tells no
  more than its row (`guide/step-pictures.test.ts`, also on the player's disc). _(the maintainer, 2026-12-27, on
  Side Quests: "can we have lead pictures?")_
- **SOTN-160** Nothing a step tells the player to use comes as a surprise: a relic or a thing its words name is in the
  step's needs, or an earlier step or the step itself gives it. A name that is nothing to bring is written down with why
  (`guide/guide.test.ts`; the walkthroughs' audit, 2026-12-27, after Majora's Mask sent a player off without bombs).
- **SOTN-161** In Richter's game Missions leaves out what only happens to Alucard as well as the events SOTN-41 names:
  the prologue, Death's first meeting and the Holy Glasses, none of which his game has. In Alucard's no
  fight or meeting counts as come to because Richter's game lacks it: each keeps its name back as the others do
  (`pack.test.ts`, `addresses.test.ts` on the decomp). _(mabelguide-ps1#14)_
- **SOTN-162** Next serves a player who goes their own way, for the castle can be taken in many orders. Each story chapter
  ends on a step the story can't go on without, so once the player has gone on, a relic or a fight walked past isn't Next any more.
  In every order the needed steps can be done in, Next is in the chapter of the first one missing, never goes back a chapter,
  never names what is done, not even once a ring is gone after the floor it opens, and ends on the last fight. A step walked past stays Next until its chapter's last step is
  done (`guide/any-order.test.ts`, by what the game asks for in the decomp and by the guides).
- **SOTN-163** The Dracula of the fight that opens the game is ticked in the Manual's Enemies once that fight is won, by
  the game's own record of the win: its Enemy List has no mark of him then (seen in the maintainer's running game on
  2026-12-31: the win recorded, no mark). The last fight's Dracula, an entry of his own, and everybody else are ticked by the
  list alone, as SOTN-23 says (`enemies.test.ts`). _(the maintainer, 2026-12-31: "ref->enemies dracula shows unticked,
  right now, yet I'm upto the next boss")_
