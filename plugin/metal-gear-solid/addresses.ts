/*
 * Where the US release (SLUS-00594 and SLUS-00776: two discs, one program) keeps what the reader reads. The
 * decompilation that exists (FoxdieTeam/mgs_reversing) is of the Japanese *Integral*, whose addresses differ: it said what
 * to look for, and each address was then found in this release's own program, by the routine named beside it.
 * `addresses.disc.test.ts` checks them there. Both discs have been run beside the reader (README, Verification). Facts only: that
 * project has no licence, and none of its code or text is here.
 */
export const MGS_GAME_ID = 'metal-gear-solid';

export interface MgsBuild {
    /** `<SERIAL>.<boot program crc32>`, as `peekPsxBuildId` gives it. */
    readonly id: string;
    /** The disc's sha1, of the copy read here. */
    readonly sha1s: readonly string[];
}

/** Both discs start the same program, and either has every place on it. */
export const MGS_BUILDS: readonly MgsBuild[] = [
    { id: 'SLUS-00594.b8fabd8e', sha1s: ['848fcd22794526bfd093030c6d6ae6b632d87e4b'] },
    { id: 'SLUS-00776.b8fabd8e', sha1s: ['48be04a1310cb53fb46e2d2865f39ed9be95be9b'] },
];

export const MGS_RAM = {
    /** The numbers the game and its scripts share, and a saved game keeps: where a load copies them (0x80022178). */
    kept: 0x800b7510,
    /** The marks of the story and of what was taken, as the scripts set them (0x8002254c to 0x80022564 copies the list to the one a save holds). */
    marks: 0x800b6440,
    /** Up by one each frame, in every screen (0x80014c30). */
    frames: 0x800ada48,
    /** What stops the game: one bit for each reason (0x8002c53c counts the time played only without the pause's). */
    stops: 0x800ae0a0,
    /** What the game is doing, one bit each (0x8002bf84 clears it, 0x8003030c asks it for a Game Over). */
    status: 0x800adb3c,
    /** Not 0 from the moment another place is asked for until its script has run (0x8002c658 to 0x8002c688). */
    loading: 0x800adb40,
    /** The name of the place's file, as text (0x8002bd84 writes it). */
    stage: 0x800adb34,
    /** 0 to 3 (0x8002bfa4 clears it, 0x800303f0 sets it). */
    alert: 0x800ae178,
    /** Points at the player's record; 0 while there is none (0x8005d770 and 0x8005d5e0). */
    player: 0x800ae16c,
    /** Points at the record of everyone who has a place in the world, the player first, and how many there are: what the game draws its radar from (0x8003b568 and 0x8003b740). */
    everyone: 0x800b7e48,
    everyoneCount: 0x800ae12c,
    /** Another routine that has the radar's corner to itself, and draws nobody in it; 0 while none has (0x8003d264). */
    cornerTaken: 0x800adc04,
    /** What he is doing, one bit each (0x8003d278). */
    doing: 0x800ae1c8,
    /** The parts of the place the radar draws, one bit each (0x8003b7ec). */
    partsDrawn: 0x800ae184,
} as const;
export const MGS_STAGE_BYTES = 8;

/** What holds the game still, one bit each: the codec and a line that waits, the pause, the lists of weapons and items. */
export const MGS_STOPS = { codec: 0x1, paused: 0x2, menu: 0x4 } as const;
export const MGS_STATUS = {
    gameOver: 0x04000000,
    /** The game presses the buttons itself. */
    selfPlayed: 0x40000000,
    scene: 0x80000000,
} as const;

/** The player's record: 0x8005d474 to 0x8005d770 make it, and 0x8002776c gives it its height. */
export const MGS_PLAYER = {
    bytes: 0x7c,
    x: 0,
    z: 4,
    /** From the near side of the map, against the clock (0x8006d828). */
    facing: 10,
    /** Points at the part of the place he is in (0x8006dd50). */
    part: 44,
    /** How high the floor under him is; his own height moves as he crouches (0x8005d46c). */
    floor: 120,
    /** The floor's height for a moment as a place starts, until one is found under him (seen in the run of 2026-12-30). */
    noFloor: -32000,
    turn: 4096,
} as const;

/** Everyone's record is laid out as the player's, with a word on how the radar has them (0x8003b788). */
export const MGS_ON_RADAR = {
    /** The most the list has room for. */
    most: 96,
    at: 58,
    /** Drawn as a dot. */
    seen: 0x1,
    /** With the cone they look in. */
    looks: 0x4,
    /** Drawn wherever the player is: what the game sets for its ordinary guards. */
    everywhere: 0x8,
    /** A noise in place of a dot. */
    noise: 0x10,
    /** On the wall: a camera, which the Map has a pin for. */
    camera: 0x2000,
} as const;

/** What takes the radar off the screen (0x8003d6a8 and 0x8003d20c ask in turn), or jams it. */
export const MGS_RADAR_OFF = {
    /** Of the status: switched off by the script, and while a camera's picture is on the screen. */
    status: 0x00400800,
    /** Of the status: a chaff grenade, and a place that jams it. */
    jammed: 0x00800001,
    /** Of what he is doing: in a duct, seen through his own eyes. */
    crawling: 0x2,
    /** Of the settings kept: the two hardest difficulties have none. */
    never: 0x800,
} as const;
/** The alert's highest number; the radar takes more for none. */
export const MGS_ALERT = { none: 0, jammed: 1, most: 3 } as const;

/** The numbers kept, by their place in the list; each is two bytes. */
export const MGS_KEPT = {
    count: 96,
    difficulty: 1,
    settings: 2,
    life: 11,
    lifeMax: 12,
    weaponInHand: 14,
    itemInHand: 15,
    weapons: 17,
    weaponsMax: 27,
    items: 37,
    /** The most he can hold of rations, medicine and diazepam. */
    itemsMax: 61,
    /** The PAL key's colour. */
    palKey: 65,
    hours: 91,
    seconds: 92,
} as const;
