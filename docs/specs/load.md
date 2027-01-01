# Loading

Every game of this plugin loads at once, in the app's sandbox, which gives it 3 seconds and then switches it off: on a
slower PC than ours too. Asked for on 2026-12-30, when a load took about 3 seconds on the dev machine and Resident Evil 3 was still to come.

- **LOAD-01** The plugin loads with a small, fixed amount of work, counted in the sandbox's own steps and not in time: few
  enough that a machine several times slower than the gaming PC still loads it. A new game is not a fault by being there. The limit is not
  raised again (200 since 2026-12-31): past it, each game gets a file of its own, opened when it runs.
- **LOAD-02** Which steps name a thing is asked in one way by every game (`plugin/texts-naming.ts`): each name once. It finds just
  what the app's own search of every text would.
- **LOAD-03** What the plugin hands the app at the start is small enough to write out well inside the quarter of a second a call is given.
- **LOAD-04** A condition that several things of a game wait for, are over or missed by, or are had by, is told to the app once and named in each place, wherever
  the names are shorter (`plugin/named-conditions.ts`). Two that say the same, word for word, are one. The app reads back just what the game wrote.
- **LOAD-05** No search pattern is made for a thing's name as the plugin loads: names are looked for as plain text. Each pattern takes time
  that LOAD-01's steps don't show, and there is one for every thing a guide names, so every game with a guide added more.
