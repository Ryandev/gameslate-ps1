# Suikoden II

On the maintainer's list of games to add. So far, 2026-12-31: the disc is read and its places are drawn, the running game is read, and who
can join, the 108 Stars and what can be missed for good are told. So is the story, a step at a time.

- **SUIKO2-01** A file is unpacked to exactly the size it says, by either of the game's two packings, or its part fails with the reason.
  No map is drawn from a guess.
- **SUIKO2-02** A screen's Map is the game's own ground, whole, one pixel to one of the game's: its layers in the order the program
  draws them, with what stands on them as the screen opens. A thing that waits where there is no ground isn't drawn. Screens that share a ground are one floor.
- **SUIKO2-03** The outline is the ground the hero can come to, by the game's own rule for what is in the way.
- **SUIKO2-04** Ways out and treasure are what the screen's scripts say. A door is one pin, however many forms the story gives it, and leads
  where it does when one first comes: to what is got ready at the door, or else as the screen opens. One whose place the screen's scripts don't tell isn't shown, nor is somewhere a scene takes the hero. A door within a place
  names a floor of its list. Where many houses stand on one floor, a door there says which house: the inn, the item shop, the smithy, by who trades in it on the disc, and "a house"
  where nobody does; and the way back says which house it is out of. A treasure is ticked by the mark that says it is taken, and says what it held only once taken, or when the player asks.
- **SUIKO2-05** A place has the game's name for it. The same place at another time of the story is a place of its own, called "later": its
  name doesn't say what has changed.
- **SUIKO2-06** What things are called is read from the player's disc as the maps are built.
- **SUIKO2-07** A read that fails gives no sample at all, nor does a party that the game's own list of its records doesn't bear out.
  What is read of the running game is shown once a run has proved it: `evidence.ts` has the groups, the table below the runs. What no
  screen of the game says (how well somebody likes the hero, how often the party ran, who counts as a woman) isn't given: whoever waits for that is told to wait, never that they can join, and
  their row says that Mabel can't see it, so go and ask.
- **SUIKO2-08** The reader is for the US release only, SLUS-00958, whose places are all accounted for: drawn, or a scene nobody walks in.
- **SUIKO2-09** The World Map is the game's own ground in its ten parts, with a pin where each place is gone into. Its water shows the light
  the game draws behind it, which goes from white at the top of the TV to dark at its foot, as a run beside the lake showed: one middle grey here,
  for the Map has no top or foot of a TV.
- **SUIKO2-10** The 108 Stars are 108 rows, ticked by who has joined, whoever takes a place that two can take. How many have joined is the
  number of ticked rows, never more than 108. A name stays "?" until that
  person has been with the player, or has said it where they can be asked. No place's name and no row's text names anybody. One name
  is the exception, Max, for it is a word of its own.
- **SUIKO2-11** Missions says who can join, by where they are: "Can join now", "Waits for something" and "Can’t be asked just now". What
  each waits for is what the disc's scripts ask, those that make somebody appear as well as those that take them in, and what the program
  itself asks. The third is for the two stretches of the story in which the scripts keep them away, and says that nothing is lost. A row is
  there only once the player has been in that town, and names nobody they haven't met. An answer that loses somebody for good is told
  beside that person as a warning, without saying what else follows: there are five on the disc.
- **SUIKO2-12** "Don’t miss" has what was found to be over for good: a favour early in Muse, six chests in the ruined castle, the hunt by the clock, one
  treasure that is either a chest or a lamb, a miners' crystal, whom an answer in Tinto loses, whoever falls in a war battle, everybody before the council that sets out for Rockaxe,
  and one answer that must be given in time. A row comes as it can be done and goes, or is marked missed, as it no longer can. The hunt is told a place at a time,
  and is missed once that place's hour of play has passed. A row says what to do, never what it is for when that would tell the story. The list isn't everything:
  the disc doesn't say plainly which places shut behind the player, and the README names those with treasure that may.

- **SUIKO2-13** A picture shows nothing that only a scene brings. The scripts show, hide and move figures alone, never a part of the ground, and
  the Map draws the ground alone. So a small thing that a script puts there from the start, a crate or a fire, isn't in the picture.

- **SUIKO2-14** The app's list of places has every place and each part of the World Map, by the game's name. One the game itself
  remembers as a town come to counts as reached by that mark, and no other place does.

- **SUIKO2-15** The story is in Missions and Next, each step the place and what isn't plain there, in our own words. A step ends by a mark that the game's own
  scripts set in that place, and not by just any later one: a mark that is set early leaves Next where the player is, and a step left behind stays Next. A step that nothing later
  in the scripts asks for could be passed by, so it has a second end: the mark that shuts its scene for good, or else the end of the next step that is asked for. Every such step has
  one and no other has. The first night's two marks are wiped by the scripts, and the end of that chapter ends them. The road that the answer in Tinto opens is the only one shown, and
  the step before says to save, for one answer loses somebody. A step and its chapter are told once all before are over; no title names anybody, no text the Hero's two friends, and
  others and places only once the game has named them or where it sends the player now. It says how to be ready, not what is about to happen, and says before it shuts what shuts for good.

## The disc

Our copy has every sector's own checksums right. As it is its sha1 is `5a1c6314fb79c2cdab90ccae72f1e7e6fcb89cc4`; with the optional
sums at the end of the film's sectors cleared, which is all it differs in, it is the standard one, `123ad3a15b3f634afd2ba0144405f9d156417907`.
Both are pinned in the manifest (DISC-01).

## What is read of the running game, and how each is known

"Saves" is retro-save-docs, whose authors changed a save and saw the game show it; "program" is this release's own, read here; "run" is
what the reader said beside what the screen showed, in short silent runs on the gaming PC on 2026-12-31: `t1` and `t2` a town, the
World Map and a fight, `t4` a town, the World Map beside the lake and the menu, `t5`, `t7` and `t9` the headquarters' hall and its stone tablet,
`t10` the Unicorn Woods: a chest opened and the bag, `t12` Viki's list of towns and the headquarters' passage below the hall. Three began in a place that never finished loading: `t6` and `t8`, for a saved place loads
only when the card also says which half of the memory its file is made for, and `t3`, out on the World Map, which wasn't looked into.

| What | Where | Known by |
|---|---|---|
| Whether it is this game, set up | the word at `0x8010d6d0` is `0x80061000` | program: written once, as it starts; read in 335 places. Saves; run |
| What runs: 1 walking about, 2 a fight, 8 the title | `0x8010bde8` | program: the main loop chooses by it; run |
| A sample's clock | `0x8010d704` | program: counts to 60 and then adds a second to the play time; run |
| The place, its screen | the word at `0x80062234`, then +1 zone, +2 number, +3 screen | program: the place's own record, from which the save's copy is made; run |
| The hero in it, in halves of a tile | that record's +0x88, then +0x1a across, +0x1c down | program: made from his figure's pixels at every picture; run. **Not the save's:** those at `0x8006aa46` are written only as he changes places |
| Which way the hero looks | byte 6 of his own record in the people of the place, 0x50 bytes each: 0 to 3 | run: all four ways |
| Who is in the party | six bytes at `0x8006a465`; their records at `0x8006a470` | saves; run |
| Level, HP, most HP | record of person N at `0x8006986e + 0x24 N`: +0, +4, +6 | saves; run |
| HP while a fight goes on | the word at `0x80109fc8`, then +0x354, 0x7c bytes for each: +0 who, +0x10 most, +0x12 now | run |
| Potch | the word at `0x8006a4f8` | saves; program: what a shop takes and gives; run |
| Play time | three halves at `0x8006aa52` | saves; program: the clock above |
| Who has joined | `addresses.ts` | saves; program: the script runner reads it there; `t5`, `t7`, `t9`: 30 names on the tablet, the two darkened ones with a bit of their own |
| Treasure taken | `addresses.ts` | saves; program; `t10`: one chest's bit went on as the game opened it, its neighbour's stayed off |
| What is carried | `addresses.ts` | saves; program; `t10`: the menu's first ten things and their counts, and what the chest held come in |
| The story's marks | `addresses.ts` | saves; program; `t9`: Luc's words at the tablet are said only with one mark on. `t10`: a bird lies on the ground only with one off |
| Towns been in | `addresses.ts` | saves; program: its table gives each town its number; `t12`: the first ten towns of Viki's list. One not been in wasn't seen missing |
| The headquarters' level | `addresses.ts` | saves; program; `t12`: the game itself went from 3 to 4 as the party came into the hall, and the guard who comes at 4 stood in that passage |
| How well somebody likes the hero, how often the party ran, who counts as a woman | `addresses.ts` | saves; program. **No screen says any of it**, so it isn't given |

The program itself, not a script, asks some of what somebody waits for: how many have joined, a weapon of level 14, a party of women or with
girls in it, somebody of level 30, the headquarters' level for two of them, and how often the party ran from a fight.
