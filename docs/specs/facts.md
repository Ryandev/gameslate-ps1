# Entry facts

Where a thing is, what it takes and what it gives, each on its own labelled line (the core's
design rule 10 in `gameslate/docs/game-skins.md`, sdk 0.5.16).

- **FACTS-01** A checklist row is named for the thing alone, with its place in Where, never in
  its name, so a row reads "Soul of Bat", not "Soul of Bat — Long Library, behind …". Sets whose
  rows aren't found somewhere (Symphony of the Night's spells, cast rather than found) are
  left out of the Where check; a spell's row is named for the spell, its input drawn once, as
  glyphs, in Reference (the design audit, 2026-12-16). _(the maintainer's audit, 2026-12-16)_
- **FACTS-02** A checklist row and its item's details take Where, Needs and Reward from one spec,
  so the two never disagree, and a need or a reward is split out of the where sentence onto its
  own line. _(the maintainer's audit, 2026-12-16)_
- **FACTS-03** A mission is titled by its goal alone (the boss, the quest): its place goes in its
  location and what it gives in its detail, never in the title. _(the design audit, 2026-12-16)_
- **FACTS-04** An item or a Ref entry is titled by the thing alone, named one way everywhere: what
  it takes (a party, an item) is on its Needs line and its place on its Where line, never in the
  title; what it becomes or is for (the Land an artifact makes) is one of its uses. _(the design audit, 2026-12-16)_
- **FACTS-05** A Where line says where the thing is, from a source; with no source that says, it
  is left out, never hedged ("A / B"). _(the design audit, 2026-12-16)_
