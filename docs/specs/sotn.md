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
  castle's items, relic checklist, counters, Vlad grid, last chapter and guide entries carry its
  opening as their `revealWhen` (sdk 0.6.0), the throne room's Ref entry the glasses, the map's
  layer switch names one "Whole castle", and `spoilerProblems` finds nothing. _(the audit, item 2;
  the coordinator, 2026-12-16: sdk 0.6.0)_
- **SOTN-03** A mission and a walkthrough step are named once their place is reached (their
  `revealWhen`): a first-castle zone once its name card has shown, Castle Center once its floor
  opens, the second castle's once it opens, so the spoiler level keeps back what lies ahead.
  _(the audit, item 3)_
- **SOTN-04** Until the second castle opens, relics and rooms count against the first castle
  alone (21 relics, 942 rooms); its relics and Vlad's have their own counters, kept back until
  it opens, and rooms then count against both (1,890). _(the audit, items 3 and 6)_
- **SOTN-05** In Castle Keep, before its throne-room fight and without the Holy Glasses, a chip
  asks for a gentle word on what to do first, naming nothing; the walkthrough's step is titled
  for the room, not the fight. _(the audit, item 4)_
- **SOTN-06** The percentage is the game's own figure, `rooms × 1000 / 942` truncated to tenths,
  the same in the strip and the AI's facts (200.6 shows as 200.6). A room count past both castles
  fails loud. _(the audit, item 6)_
- **SOTN-07** The AI's facts tell the story so far from the castle flags and the walkthrough's
  chapter and next step, and say nothing of the second castle or Vlad's relics until it opens.
  _(the audit, item 8)_
- **SOTN-08** The bosses beaten list the game's own clear times (`timeAttackRecords`, the play
  clock at the first clear), in the order beaten, naming none still ahead. _(the audit, item 7)_
- **SOTN-09** The Silver Ring needs Spike Breaker and Form of Mist on its Needs line, in its row,
  its details and the walkthrough alike. _(the audit's accuracy fault)_
- **SOTN-10** The heirlooms' Where lines name the zone the decomp files them under
  (`castle_flags.h`), with no hedge. _(the audit's accuracy fault)_
- **SOTN-11** The AI has tiered hints, in our own words, for the classic stuck points (the
  Jewel of Open, Form of Mist, Soul of Bat, Gravity Boots, the Holy Symbol, Spike Breaker, both
  rings, the floor they open), each offered only where it applies and until it's done; the
  throne-room one is a plot spoiler, so never past tier 2. _(the audit, items 4 and 8)_
- **SOTN-12** The game's own map memory (`g_CastleMap`) is read: Items counts the rooms explored
  in the stage the player is in against its rooms (from the stage's room list in RAM); a relic's
  pin is named once its cell is on the game's map (entered, or shown by the bought map); every
  zone pin carries its zone as its `area`, an exit the zone it leads to; and an optional "Rooms
  Not Explored" pin category marks each room not yet entered. A failed read aborts the sample.
  _(the audit, item 5)_
