import { guard, guardNotNull, type Condition, type MapLandmark } from '@mabelguide/sdk';
import type { Vec3 } from '../topdown.js';
import { SOTN_RICHTER_ELIMINATED_EVENTS } from './addresses.js';
import { inSecondCastle, metFlagId, SOTN_MILESTONES } from './items.js';
import { readSotnLayoutEntities, readSotnRoomHeaders } from './layout.js';
import { insideZone, type SotnDiscFile } from './npcs.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { SOTN_CELL_PX, type SotnParsedRoom, type SotnParsedZone } from './stage.js';
import { placeReachedWhen, SECOND_CASTLE_OPEN } from './story.js';
import { sotnTactic } from './tactics.js';

/*
 * Where each boss is fought (SOTN-94), read from the player's disc and never committed: the room of
 * the boss's own overlay, or, for a boss its stage keeps, the middle of what the stage's layout sets
 * the fight up with. A guide step and its boss share the time-attack event the game records the win by.
 */

type SotnBossSource =
    /** the one room of a boss's overlay */
    | { readonly bossDir: string }
    /** the room its overlay's layout puts the boss itself in, where the overlay has several */
    | { readonly bossDir: string; readonly entityId: number }
    /** the middle of the stage's own objects of this id (`EntityUpdates[]`, sotn-decomp `e_init.c`) */
    | { readonly stageDir: string; readonly entityId: number };

interface SotnBossSpec {
    /** `TIMEATTACK_EVENT_*`: the game's record of the win */
    readonly eventIndex: number;
    readonly label: string;
    readonly zoneId: string;
    readonly source: SotnBossSource;
    /** the flag of the game's that says who it is, where a scene hides that at first (SOTN-64) */
    readonly unmaskedBy?: `ta_${number}_met`;
    /** what the win waits for before the card says "Beaten", where the pin names a room and not its fight */
    readonly beatenWhen?: Condition;
    /** who is fought, by `g_EnemyDefs` row, for their Tips (SOTN-71); a fight of several names each */
    readonly fought: ReadonlyArray<{ readonly enemyId: number; readonly name: string }>;
}

const one = (enemyId: number, name: string): SotnBossSpec['fought'] => [{ enemyId, name }];

export const SOTN_BOSSES: readonly SotnBossSpec[] = [
    /* `st/st0/e_init.c`: the prologue's Dracula */
    { eventIndex: 0, label: 'Dracula', zoneId: 'prologue-bloodlines', source: { stageDir: 'ST0', entityId: 0x1a }, fought: one(169, 'Dracula') },
    {
        eventIndex: 6,
        label: 'Slogra and Gaibon',
        zoneId: 'alchemy-laboratory',
        /* `st/nz0/bossfight.c` (EntityBossFightManager): the layout has it at each side of the fight */
        source: { stageDir: 'NZ0', entityId: 0x3e },
        fought: [
            { enemyId: 243, name: 'Slogra' },
            { enemyId: 254, name: 'Gaibon' },
        ],
    },
    { eventIndex: 2, label: 'The Doppleganger', zoneId: 'outer-wall', source: { bossDir: 'BO4' }, fought: one(253, 'The Doppleganger') },
    { eventIndex: 7, label: 'Hippogryph', zoneId: 'royal-chapel', source: { bossDir: 'BO5' }, fought: one(300, 'Hippogryph') },
    {
        eventIndex: 4,
        label: 'Minotaur and Werewolf',
        zoneId: 'colosseum',
        source: { bossDir: 'BO2' },
        fought: [
            { enemyId: 203, name: 'Minotaur' },
            { enemyId: 206, name: 'Werewolf' },
        ],
    },
    /* `st/lib/unk_3B53C.c` (func_us_801BB53C): makes the Lesser Demon and closes the books; the layout has it at each side */
    { eventIndex: 17, label: 'Lesser Demon', zoneId: 'long-library', source: { stageDir: 'LIB', entityId: 0x41 }, fought: one(23, 'Lesser Demon') },
    { eventIndex: 1, label: 'Olrox', zoneId: 'olroxs-quarters', source: { bossDir: 'BO0' }, fought: one(50, 'Olrox') },
    {
        eventIndex: 5,
        label: 'Scylla',
        zoneId: 'underground-caverns',
        /* `boss/bo3/e_init.c`: EntityScylla; the overlay has her wyrm's room and the way between too */
        source: { bossDir: 'BO3', entityId: 0x31 },
        fought: [
            { enemyId: 294, name: 'The wyrm, first' },
            { enemyId: 287, name: 'Scylla' },
        ],
    },
    /* she is Lisa until her scene's fourth step, which marks the fight begun (`st/dre/e_succubus.c`) */
    { eventIndex: 9, label: 'Succubus', zoneId: 'nightmare', source: { stageDir: 'DRE', entityId: 0x19 }, unmaskedBy: 'ta_9_met', fought: one(342, 'Succubus') },
    { eventIndex: 13, label: 'Cerberus', zoneId: 'abandoned-mine', source: { bossDir: 'BO7' }, fought: one(363, 'Cerberus') },
    { eventIndex: 3, label: 'Granfaloon', zoneId: 'catacombs', source: { bossDir: 'BO1' }, fought: one(295, 'Granfaloon') },
    { eventIndex: 10, label: 'Karasuman', zoneId: 'clock-tower', source: { stageDir: 'NZ1', entityId: 0x4d }, fought: one(280, 'Karasuman') },
    /* SOTN-05: the room, never the fight in it, so no Tip either */
    { eventIndex: 14, label: 'The Keep’s throne room', zoneId: 'castle-keep', source: { bossDir: 'BO6' }, beatenWhen: SECOND_CASTLE_OPEN, fought: [] },
    { eventIndex: 20, label: 'Darkwing Bat', zoneId: 'reverse-clock-tower', source: { stageDir: 'RNZ1', entityId: 0x33 }, fought: one(273, 'Darkwing Bat') },
    { eventIndex: 15, label: 'Medusa', zoneId: 'anti-chapel', source: { bossDir: 'RBO3' }, fought: one(366, 'Medusa') },
    { eventIndex: 19, label: 'Akmodan II', zoneId: 'death-wings-lair', source: { bossDir: 'RBO7' }, fought: one(267, 'Akmodan II') },
    { eventIndex: 16, label: 'The Creature', zoneId: 'reverse-outer-wall', source: { bossDir: 'RBO4' }, fought: one(370, 'The Creature') },
    { eventIndex: 12, label: 'Death', zoneId: 'cave', source: { bossDir: 'RBO2' }, fought: one(356, 'Death') },
    { eventIndex: 8, label: 'Beelzebub', zoneId: 'necromancy-laboratory', source: { bossDir: 'RBO1' }, fought: one(324, 'Beelzebub') },
    {
        eventIndex: 11,
        label: 'Trevor, Grant and Sypha',
        zoneId: 'reverse-colosseum',
        source: { bossDir: 'RBO0' },
        fought: [
            { enemyId: 328, name: 'Trevor' },
            { enemyId: 334, name: 'Grant' },
            { enemyId: 337, name: 'Sypha' },
        ],
    },
    { eventIndex: 18, label: 'The second Doppleganger', zoneId: 'reverse-caverns', source: { bossDir: 'RBO5' }, fought: one(372, 'The second Doppleganger') },
    { eventIndex: 21, label: 'Galamoth', zoneId: 'floating-catacombs', source: { bossDir: 'RBO8' }, fought: one(198, 'Galamoth') },
    {
        eventIndex: 28,
        label: 'The final battle',
        zoneId: 'reverse-center',
        /* `st/rcen/e_init.c`: EntityShaft, the first of the two; Dracula's own room above stays secret
         * until his fight begins (SOTN-91) */
        source: { stageDir: 'RCEN', entityId: 0x16 },
        fought: [
            { enemyId: 351, name: 'Shaft' },
            { enemyId: 379, name: 'Dracula' },
        ],
    },
];

/** Where one boss is fought, in castle pixels. */
export interface SotnBossPlacement {
    readonly eventIndex: number;
    readonly castleX: number;
    readonly castleY: number;
}

interface CastlePoint {
    readonly castleX: number;
    readonly castleY: number;
}

const roomMiddle = (r: Pick<SotnParsedRoom, 'left' | 'top' | 'right' | 'bottom'>): CastlePoint => ({
    castleX: ((r.left + r.right + 1) * SOTN_CELL_PX) / 2,
    castleY: ((r.top + r.bottom + 1) * SOTN_CELL_PX) / 2,
});

/* a room header's tileset of 0xff is a way out of the stage, not a room */
const PASSAGE_TILESET = 0xff;

/** The one thing a boss is found by; none, or several, is a misread. */
function only<T>(found: readonly T[], what: string): T {
    const [first, ...others] = found;
    guardNotNull(first, `${what}: not on the disc`);
    guard(others.length === 0, `${what}: the disc has ${found.length}, not 1`);
    return first;
}

function placeOf(spec: SotnBossSpec, read: SotnDiscFile): CastlePoint {
    const { source } = spec;
    if ('stageDir' in source) {
        const setUp = readSotnLayoutEntities(read(`ST/${source.stageDir}/${source.stageDir}.BIN`), source.stageDir).filter(
            e => e.entityId === source.entityId,
        );
        const rooms = new Set(setUp.map(e => e.roomIndex));
        guard(rooms.size === 1, `${spec.label}: the disc sets the fight up in ${rooms.size} rooms, not 1`);
        return {
            castleX: setUp.reduce((sum, e) => sum + e.castleX, 0) / setUp.length,
            castleY: setUp.reduce((sum, e) => sum + e.castleY, 0) / setUp.length,
        };
    }
    const overlay = read(`BOSS/${source.bossDir}/${source.bossDir}.BIN`);
    const rooms = readSotnRoomHeaders(overlay, source.bossDir);
    if (!('entityId' in source))
        return roomMiddle(only(rooms.filter(r => r.tilesetId !== PASSAGE_TILESET), `${spec.label}'s room`));
    const boss = only(
        readSotnLayoutEntities(overlay, source.bossDir).filter(e => e.entityId === source.entityId),
        spec.label,
    );
    const room = rooms[boss.roomIndex];
    guardNotNull(room, `${spec.label}'s room`);
    return roomMiddle(room);
}

/** Where each boss is fought, from the disc; one outside its zone's rooms is a misread and throws. */
export function findSotnBosses(read: SotnDiscFile, zones: ReadonlyMap<string, SotnParsedZone>): SotnBossPlacement[] {
    return SOTN_BOSSES.map(spec => {
        const zone = zones.get(spec.zoneId);
        guardNotNull(zone, `${spec.label}: no zone ${spec.zoneId}`);
        const at = placeOf(spec, read);
        if (!insideZone(zone, at.castleX, at.castleY))
            throw new RangeError(`${spec.label}: ${at.castleX},${at.castleY} is outside ${spec.zoneId}'s rooms`);
        return { eventIndex: spec.eventIndex, ...at };
    });
}

/**
 * When a fight's pin, guide step and quest may name it (SOTN-94): its place reached, or, for one whose
 * scene hides who it is, that shown. An optional boss of the second castle waits for its fight too: that
 * castle keeps no record of which of its places were reached (SOTN-102, SOTN-108). The win counts as well, which
 * the game records apart from the fight begun.
 */
export function fightNamedWhen(eventIndex: number): Condition | undefined {
    const milestone = getMilestone(eventIndex);
    const { flagId, group, locationId } = milestone;
    const unmaskedBy = SOTN_BOSSES.find(b => b.eventIndex === eventIndex)?.unmaskedBy;
    if (unmaskedBy) return { any: [{ flag: unmaskedBy }, { flag: flagId }] };
    /* the castle too: a fight begun in another file since the console's power-on reads as begun here (SOTN-27) */
    if (group === 'side' && inSecondCastle(locationId))
        return { all: [SECOND_CASTLE_OPEN, { any: [{ flag: metFlagId(milestone) }, { flag: flagId }] }] };
    return placeReachedWhen(locationId);
}

/** The pin of the fight a time-attack event records, or `undefined` for an event that's no boss's. */
export const findBossPinId = (eventIndex: number): string | undefined =>
    SOTN_BOSSES.some(b => b.eventIndex === eventIndex) ? `pin_${getMilestone(eventIndex).id}` : undefined;

function getMilestone(eventIndex: number): (typeof SOTN_MILESTONES)[number] {
    const milestone = SOTN_MILESTONES.find(m => m.eventIndex === eventIndex);
    guardNotNull(milestone, `no milestone for time-attack event ${eventIndex}`);
    return milestone;
}

function tipsOf(spec: SotnBossSpec): string | undefined {
    const tips = spec.fought.map(({ enemyId, name }) => {
        const tip = sotnTactic(enemyId);
        guardNotNull(tip, `${name} (enemy ${enemyId}) has no Tip`);
        return spec.fought.length > 1 ? `${name}: ${tip}` : tip;
    });
    return tips.length > 0 ? tips.join(' ') : undefined;
}

/** How to win the fight a time-attack event records, or `undefined` where it has no Tip. */
export function findBossTips(eventIndex: number): string | undefined {
    const spec = SOTN_BOSSES.find(b => b.eventIndex === eventIndex);
    return spec && tipsOf(spec);
}

/**
 * The pins of the bosses fought in `zoneId`: named when the guide's step for the fight is, how to
 * fight it on its card, ticked by the game's record of the win. `cellAt` gives the drawn cell a
 * place is in, which holds the pin back with its room where only what's been found is drawn.
 */
export function sotnBossPins(
    placements: readonly SotnBossPlacement[],
    zoneId: string,
    toWorld: (castleX: number, castleY: number) => Vec3,
    cellAt: (castleX: number, castleY: number) => string | undefined,
): MapLandmark[] {
    return placements.flatMap((at): MapLandmark[] => {
        const spec = SOTN_BOSSES.find(b => b.eventIndex === at.eventIndex);
        guardNotNull(spec, `no boss for time-attack event ${at.eventIndex}`);
        if (spec.zoneId !== zoneId) return [];
        const milestone = getMilestone(spec.eventIndex);
        const cell = cellAt(at.castleX, at.castleY);
        const revealWhen = fightNamedWhen(spec.eventIndex);
        const context = tipsOf(spec);
        return [
            {
                id: `pin_${milestone.id}`,
                label: spec.label,
                world: toWorld(at.castleX, at.castleY),
                kind: 'poi',
                category: PIN_CATEGORIES.bosses,
                area: zoneId,
                collectedBy: spec.beatenWhen ? { all: [{ flag: milestone.flagId }, spec.beatenWhen] } : { flag: milestone.flagId },
                ...(cell === undefined ? {} : { cell }),
                /* a Tip names nothing still ahead (SOTN-71), so it shows with the name, before the fight */
                ...(revealWhen === undefined ? {} : { revealWhen, contextRevealWhen: revealWhen }),
                ...(context === undefined ? {} : { context }),
                /* SOTN-41: a fight Richter's game doesn't have isn't on his map */
                ...(SOTN_RICHTER_ELIMINATED_EVENTS.includes(spec.eventIndex) ? { hiddenWhen: { flag: 'richterGame' } } : {}),
            },
        ];
    });
}
