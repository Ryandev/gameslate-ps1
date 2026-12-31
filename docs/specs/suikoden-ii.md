# Suikoden II

On the maintainer's list of games to add. A first part, 2026-12-31: the disc is read and its places are drawn. The game isn't in the
plugin's lists yet: nothing of it has been seen beside the running game, and the app doesn't offer it.

- **SUIKO2-01** A file is unpacked to exactly the size it says, by either of the game's two packings, or its part fails with the reason.
  No map is drawn from a guess.
- **SUIKO2-02** A screen's Map is the game's own ground, whole, one pixel to one of the game's: its layers in the order the program
  draws them, with what stands on them as the screen opens. A thing that waits where there is no ground isn't drawn. Screens that share a ground are one floor.
- **SUIKO2-03** The outline is the ground the hero can come to, by the game's own rule for what is in the way.
- **SUIKO2-04** Ways out and treasure are what the screen's scripts say. A door is one pin, however many forms the story gives it, and leads
  where it does when one first comes: to what is got ready at the door, or else as the screen opens. One whose place the screen's scripts don't tell isn't shown, nor is somewhere a scene takes the hero. A treasure is ticked by the mark that says it is taken, and says what it held only once taken, or when the player asks.
- **SUIKO2-05** A place has the game's name for it. The same place at another time of the story is a place of its own, called "later": its
  name doesn't say what has changed.
- **SUIKO2-06** What things are called is read from the player's disc as the maps are built.
- **SUIKO2-07** A read that fails gives no sample at all, nor does a party that the game's own list of its records doesn't bear out.
  Nothing read of the running game is shown until a run has proved it.
- **SUIKO2-08** The reader is for the US release only, SLUS-00958, whose places are all accounted for: drawn, or a scene nobody walks in.
- **SUIKO2-09** The World Map is the game's own ground in its ten parts, with a pin where each place is gone into. Its water shows the light
  the game draws behind it, which goes from white at the top of the TV to dark at its foot: one middle grey here, until it has been seen beside the game.

## The disc

Our copy has every sector's own checksums right. As it is its sha1 is `5a1c6314fb79c2cdab90ccae72f1e7e6fcb89cc4`; with the optional
sums at the end of the film's sectors cleared, which is all it differs in, it is the standard one, `123ad3a15b3f634afd2ba0144405f9d156417907`.
Both are pinned when the game goes into the manifest (DISC-01).

## What is read of the running game, and how each is known

Nothing here has been seen in a run of ours yet. "Saves" is retro-save-docs, whose authors changed a save and saw the game show it; "program"
is this release's own, read here.

| What | Where | Known by |
|---|---|---|
| Whether it is this game, set up | the word at `0x8010d6d0` is `0x80061000` | program: written once, as it starts; read in 335 places. Saves agree |
| What runs: 1 walking about, 8 the title | `0x8010bde8` | program: the main loop chooses by it. 2, 4 and 5 come after 1 and go back to it; which is a fight isn't known |
| A sample's clock | `0x8010d704` | program: counts to 60 and then adds a second to the play time |
| The place, its screen | the word at `0x80062234`, then +1 zone, +2 number, +3 screen | program: the place's own record, from which the save's copy is made |
| The hero in it, in halves of a tile | that record's +0x88, then +0x1a across, +0x1c down | program: made from his figure's pixels at every picture. **Not the save's:** those at `0x8006aa46` are written only as he changes places |
| Who is in the party | six bytes at `0x8006a465`; their records at `0x8006a470` | saves |
| Level, HP, most HP | record of person N at `0x8006986e + 0x24 N`: +0, +4, +6 | saves |
| Potch | the word at `0x8006a4f8` | saves; program: what a shop takes and gives |
| Play time | three halves at `0x8006aa52` | saves; program: the clock above |
| HP while a fight goes on | not known | |
| Which way the hero looks | not known | |

A run has to show: the six rows against the screen in a town, on the World Map, in a fight and at the title; what of the party is
written during a fight; and that the hero's spot moves as he walks.
