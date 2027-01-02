# Honesty

What ships as tracked is what a run has shown, or what the decomp names beyond doubt, said so.
The core's rule: `mabel/.claude/rules/memory-offsets.md`, "ship untested with a caveat".

- **HONEST-01** A value the decomp names unambiguously (a symbol or struct field, an `offsetof`
  probe that passed, the code that sets it) but no screen has shown yet ships with a line marked
  "(untested)" in its game README's `## Caveats`, before `## Limitations` and linking to it, and a
  test requires each line. _(the maintainer, 2026-12-16; the design audit, 2026-12-16)_
- **HONEST-02** A value from a lead (clean-room disassembly, a decomp's comment on an unnamed
  symbol, a guess at what a value means) that no run has backed ships off: its evidence group
  leaves it out of the state, never `0` or `false` (an inventory's untracked items go in
  `inventoryUnread`, never read as not held), and the README's `### Untracked` table has a
  row for the group. _(the design audit, 2026-12-16: Chrono Cross and Legend of Mana shipped such
  groups as tracked)_
- **HONEST-03** In every game whose steps wait for a number the story raises, Next never goes back as that number
  rises, and passes no step over.
  (2026-12-29, shared saves of Chrono Trigger: a step that ticked late still sent the player to work long done)
- **HONEST-04** A test that a game's support record names, in quotes in a text that speaks of a test, is there: one of that game's own
  tests, or one every game shares, under just that name, and not switched off. It holds that the test is there and not that it ran: a test
  that reads a disc runs only where the disc is. (2026-12-31: ten lines of one record had gone untrue as the game grew)
- **HONEST-05** No game with a `support.json` says "not in this game" of other floors shown faintly while its own text sends the player
  upstairs or downstairs, or while its Map opens what lies over them: a floor drawn on a map of its own is a "no", with a note that says
  what the Map does instead. Six games have no such file yet and are left out by name: Chrono Cross, Chrono Trigger, Final Fantasy Tactics,
  Legend of Mana, Vagrant Story and Xenogears keep an older block in their README, which can't say a half or give a note.
  (the core's #1497, 2027-01-02: nine games here said so)
- **HONEST-06** No game with a `support.json` that shows its player on the Map says "no" to routes: the app draws a straight line from them
  to any pin of their place, and the core's list counts a straight line alone as a half. Each that has no more than that says so. The six
  games HONEST-05 names are left out here too: three of them say no and three a full yes, for the same line.
  (the lead, 2027-01-02: games with the same line were marked two ways)
