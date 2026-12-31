/*! Derived from theMagicalKarp/open-spyro (CC0-1.0) */
/*
 * Where the US release keeps what the reader looks at. The names and places are open-spyro's (theMagicalKarp/open-spyro,
 * CC0-1.0), which rebuilds this very program byte for byte; `disc.test.ts` finds each one in the routine named beside it, on the
 * player's own disc.
 */
export const SPYRO1_GAME_ID = 'spyro-the-dragon';

export interface Spyro1Build {
    readonly id: string;
}
export const SPYRO1_BUILDS: readonly Spyro1Build[] = [{ id: 'SCUS-94228.c56eb4ee' }];

export const SPYRO1_RAM = {
    /** What the game is doing (`SPYRO1_DOING`). TickLevelTransitionStream. */
    doing: 0x800757d8,
    /** Counts the screen's frames, from the start of a level. PollPadAndDistributeInput. */
    frames: 0x800758c8,
    /** Not 0 while the title plays by itself. TickDemoPlayback. */
    demo: 0x80075714,
    /** The level, as the game numbers it: tens for the world, ones for the level in it. TickLevelTransitionStream. */
    level: 0x8007596c,
    /** Three words: x, y and z. BuildLoadedLevelRuntime. */
    position: 0x80078a58,
    /** 4096 to a circle. BuildLoadedLevelRuntime. */
    facing: 0x80078b74,
    /** TriggerRespawnOrGameOver. */
    lives: 0x8007582c,
    /** Sparx: 3 gold, 2 blue, 1 green, 0 gone, -1 a hit too many. SpawnActorDeathDrop. */
    sparx: 0x80078bbc,
    /** In all. CommitActorKillGems, BeginDragonRescue, PauseMenu_Draw. */
    treasure: 0x80075860,
    dragons: 0x80075750,
    eggs: 0x80075810,
    /** Whether the level's key is found (`SPYRO1_KEY`). CollectPickupActor. */
    key: 0x80075830,
    /** A word for each level. BuildSaveGameBuffer. */
    treasureIn: 0x80077420,
    dragonsIn: 0x800772d8,
    eggsIn: 0x80076fe8,
    /** 32 bytes for each level: a bit for each thing in it, set as it is taken. CommitActorKillGems. */
    taken: 0x80077908,
    /** A byte for each level: he has been in it. BuildSaveGameBuffer. */
    visited: 0x80078e78,
    /** A byte for each level: he has come home from it by its whirlwind. BuildSaveGameBuffer. */
    exited: 0x8007a6a8,
    /** Where the list of the things in the level begins, and where those that came with it end. BuildLoadedLevelRuntime. */
    things: 0x80075828,
    thingsEnd: 0x80075890,
    /** How much there is in each level: a half-word, a byte and a byte. PauseMenu_Draw. */
    treasureMost: 0x8006f438,
    dragonsMost: 0x8006f414,
    eggsMost: 0x8006f480,
} as const;

/** Levels in the game's lists; the eggs' lists end after the third world. */
export const [SPYRO1_LEVELS, SPYRO1_EGG_LEVELS] = [35, 18];
export const SPYRO1_TAKEN_BYTES = 32;
/** A thing's record in the list (`actor_type.h`): where it stands, its kind, which way it faces, what it does and from how far it is drawn. From `down` on it is asleep or gone, and one that is drawn from nowhere isn't seen. */
export const SPYRO1_THING_RECORD = { bytes: 0x58, x: 0x0c, y: 0x10, z: 0x14, type: 0x36, faces: 0x46, does: 0x48, drawnFrom: 0x50, down: 0x80, most: 512, circle: 256 } as const;
export const SPYRO1_CIRCLE = 4096;

export const SPYRO1_DOING = { play: 0, load: 1, pause: 2, lists: 3, respawn: 4, gameOver: 5, flightOver: 7, dragon: 8, arrival: 9, menuOpens: 10, save: 11, talk: 12, title: 13, scene: 14, credits: 15 } as const;
export const SPYRO1_KEY = { none: 0, held: 1, chestOpen: 2, taken: 3 } as const;
