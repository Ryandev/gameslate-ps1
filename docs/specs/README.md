# Acceptance criteria

What the maintainer asks of these games, as criteria with ids, each held by a test that names it
(`it('SKIN-01: …')`, or the id in a comment beside the check). `plugin/spec-trace.test.ts` (the
core's, unchanged) fails on a criterion no test names, an id no file defines, or one defined
twice. The app's shared behaviour is the core's (`mabel/docs/specs/`); only what's particular
to these games is here.

- A request or report becomes a criterion first, then a failing test, then the fix.
- One checkable promise per criterion, in plain words, with who asked and when.

| File | Covers |
|---|---|
| `sources.md` | Which folders a map build is offered |
| `discs.md` | Which copy of a disc is read: the standard one beside ours, and never another game's |
| `load.md` | How much work the plugin does as it loads |
| `skins.md` | Every game's theme, and whether icons come from the player's disc |
| `facts.md` | Checklist rows, item details, missions and Ref: Where, Needs and Reward apart |
| `honesty.md` | What ships untested says so; what rests on a lead ships off; a test a support record names is there |
| `lists.md` | A player can open every list of things to find |
| `pictures.md` | One thing, one picture |
| `pads.md` | How to Play: which of the pad's buttons each row is for |
| `world-maps.md` | The mark on a world map for the place Next names |
| `heights.md` | Vagrant Story, Chrono Cross, Xenogears and Final Fantasy Tactics: the Map's ground shaded by height |
| `chrono-cross.md` | Chrono Cross: Ref read like the game's manual, the body swap and Kid's origin kept back |
| `chrono-trigger.md` | Chrono Trigger: Ref read like the game's manual, Crono's fate and Magus kept back |
| `final-fantasy-iv.md` | Final Fantasy IV: every floor and the three World Maps drawn from the game's own ground, their ways out and chests; what of the running game is read, and from where |
| `final-fantasy-vii.md` | Final Fantasy VII: the fields on the game's own paintings, the World Map from its ground, place names off the disc |
| `final-fantasy-ix.md` | Final Fantasy IX: the fields on the game's own paintings, the World Map from its ground, the party with faces and gear, enemies with pictures, and what a run has shown live |
| `final-fantasy-viii.md` | Final Fantasy VIII: made off the discs: the fields on the game's own paintings, the World Map from its ground, the story and side quests checked against the scripts, enemies; what a run has shown live |
| `final-fantasy-tactics.md` | Final Fantasy Tactics: Ref read like the game's manual, Chapters 1 to 3 opened battle by battle; the battle map's marker and hidden items; battlefields drawn with the game's own ground |
| `legend-of-mana.md` | Legend of Mana: Ref read like the game's manual |
| `metal-gear-solid.md` | Metal Gear Solid: every place drawn from the base itself, what the game’s scripts put there, the whole story in steps, who the radar shows, and who and what is kept back until met |
| `resident-evil-1.md` | Resident Evil: Director’s Cut: the real rooms from the player’s disc, its pins, Missions for its four games, the Manual, and what of the running game is read |
| `resident-evil-2.md` | Resident Evil 2: what of the running game is read and what is kept back until seen; the floors drawn from their real rooms, the locked doors and what lies about, from the player’s discs |
| `resident-evil-3.md` | Resident Evil 3: Nemesis: not offered yet: the real rooms from the player’s disc, where the game’s own map lays them; its pins, Missions and Ref, and what of the running game is read |
| `silent-hill.md` | Silent Hill: what is read, when it is given, and who, what and which ending is kept back; every place drawn from the game’s own world, with its paper map as one more floor |
| `soul-reaver.md` | Legacy of Kain: Soul Reaver: every place from the game’s own ground, on both sides of the world; the story and the lists by the game’s own marks |
| `breath-of-fire-iv.md` | Breath of Fire IV: every place from the game’s own ground, its ways out and its treasure; the story in steps, the masters, and what can be missed; what of the running game is read |
| `suikoden.md` | Suikoden: every place and the World Map from the game’s own ground; what of the running game is read; the 108 Stars named once they are met, who can join now, and the story step by step |
| `suikoden-ii.md` | Suikoden II: every place and the World Map from the game’s own ground; what of the running game is read and how each is known; the 108 Stars named once they are met, who can join now, and what can be missed for good |
| `sotn.md` | Symphony of the Night: twists kept back, story flags, the percentage, the AI's facts |
| `spyro-2.md` | Spyro 2: Ripto’s Rage: every level drawn from the game’s own world; its gems, orbs, who gives what and what Moneybags asks, ticked by the game’s own marks |
| `spyro-the-dragon.md` | Spyro the Dragon: every level drawn from the game’s own world, with what is in it ticked by the game’s own marks; what of the engine the later games will share |
| `vagrant-story.md` | Vagrant Story: Ref read like the game's manual, opened boss by boss; the maps built in the player's order; foes' health; rooms drawn with the game's own ground |
| `xenogears.md` | Xenogears: Ref read like the game's manual, Disc 1 opened chapter by chapter; the pins of its chests and gifts; rooms and the World Map drawn with the game's own ground |
