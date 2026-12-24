import { guard, guardNotNull, type Condition } from '@gameslate/sdk';
import { SOTN_STAGE_OVERLAY_ADDR } from './addresses.js';
import type { SotnEnemyDef } from './enemies.js';
import { readSotnLayoutEntities, type SotnLayoutEntity } from './layout.js';
import type { SotnDiscFile } from './npcs.js';
import { SOTN_ZONES } from './places.js';
import { placeReachedWhen } from './story.js';

/*
 * Which areas each Enemy List entry is met in, and which entries are bosses (SOTN-73, SOTN-74): the
 * data the filters on Ref's Enemies need (gameslate#458), in the shape sdk 0.33.0 gives them. Nothing
 * shows it yet: the pack takes it up with that sdk.
 *
 * The areas are read from the player's disc and never committed (data-licensing.md). A stage's
 * overlay places objects by the place of their code in its `EntityUpdates[]` (`layout.ts`), and that
 * code sets each up from an `EInit`, whose fifth half-word is the row of `g_EnemyDefs` it is
 * (sotn-decomp `st/st_common.h`, `InitializeEntity`; read for the formats only). So the code of what
 * a stage places is read, not run, for the EInits it hands over and the objects it makes in turn
 * (a spawner's Medusa Heads, a trigger's boss).
 */

/** A boss's own overlay and the zone it is fought in (`places.ts` has the same by `g_StageId`). */
export const SOTN_BOSS_OVERLAYS: Readonly<Record<string, string>> = {
    BO0: 'olroxs-quarters',
    BO1: 'catacombs',
    BO2: 'colosseum',
    BO3: 'underground-caverns',
    BO4: 'outer-wall',
    BO5: 'royal-chapel',
    BO6: 'castle-keep',
    BO7: 'abandoned-mine',
    RBO0: 'reverse-colosseum',
    RBO1: 'necromancy-laboratory',
    RBO2: 'cave',
    RBO3: 'anti-chapel',
    RBO4: 'reverse-outer-wall',
    RBO5: 'reverse-caverns',
    RBO6: 'reverse-center',
    RBO7: 'death-wings-lair',
    RBO8: 'floating-catacombs',
};

/* the bosses whose overlay's header has no layout table: every object of theirs is the fight's */
const BOSSES_WITHOUT_LAYOUT: ReadonlySet<string> = new Set(['BO7', 'RBO1', 'RBO6']);

/**
 * `g_EnemyDefs` rows whose defeat the game's own record of boss times keeps
 * (`TIMEATTACK_EVENT_*`, sotn-decomp `include/game.h`), and the parts of a fight the Enemy List
 * lists apart (Scylla's wyrm, the Colosseum's two, the three in the second Colosseum).
 */
export const SOTN_BOSS_IDS: ReadonlySet<number> = new Set([
    169, 254, 243, 253, 294, 287, 300, 203, 206, 23, 280, 363, 50, 342, 295, 307, 273, 267, 372, 366, 370,
    334, 328, 337, 324, 198, 356, 351, 379,
]);

/** Whether each Enemy List entry is a boss, in the list's order. */
export const sotnBossEntries = (list: readonly number[]): boolean[] => list.map(id => SOTN_BOSS_IDS.has(id));

/*
 * Two routines each make two enemies, told apart by what the layout hands them: a Bomb Knight at 0
 * and a Rock Knight otherwise (`st/e_bomb_knight.h`); a Thornweed, which grows into a Corpseweed
 * unless it's 0 (`st/e_thornweed_corpseweed.h`).
 */
const BOMB_KNIGHT = 165;
const ROCK_KNIGHT = 167;
const THORNWEED = 157;
const CORPSEWEED = 158;

function byParams(enemies: readonly number[], params: number): readonly number[] {
    if (enemies.includes(BOMB_KNIGHT)) return [params === 0 ? BOMB_KNIGHT : ROCK_KNIGHT];
    if (enemies.includes(THORNWEED)) return params === 0 ? [THORNWEED] : [THORNWEED, CORPSEWEED];
    return enemies;
}

/* the row the list names and the row the enemy is made from, where they differ (`include/enemies.h`) */
const LISTED_AS: ReadonlyMap<number, number> = new Map([[159, CORPSEWEED]]);

const WORD = 4;
const EINIT_BYTES = 12;
const EINIT_ENEMY_ID = 8;
const ENEMY_ROWS = 400;
/* every stage's table holds more than this; a shorter run of pointers is another table */
const MIN_ENTITY_KINDS = 16;
/* below this every stage's objects are the shared ones (doors, drops, explosions) */
const FIRST_STAGE_KIND = 0x17;
const PROLOGUE_WORDS = 16;
const HELPER_DEPTH = 2;
const ENTITY = { entityId: 0x26, enemyId: 0x3a } as const;

const OP = { jal: 3, addiu: 9, ori: 13, lui: 15, lw: 35, sh: 41 } as const;
const FN = { addu: 33, or: 37 } as const;
const REG = { a0: 4, sp: 29 } as const;
/* every other instruction with an opcode between these writes its result to `rt` */
const LAST_BRANCH = 7;
const FIRST_STORE = 40;
const JR_RA = 0x03e00008;
/* what a call may change: v0 to t7, t8 and t9 */
const CLOBBERED = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 24, 25];

interface Call {
    readonly to: number;
    /** the first argument it may be given: each number put there since the call before, on any branch */
    readonly given: readonly number[];
}

interface Routine {
    readonly calls: readonly Call[];
    /** addresses it names */
    readonly refs: ReadonlySet<number>;
    /** numbers it puts in the first argument, whichever call they reach */
    readonly firstArguments: ReadonlySet<number>;
    /** numbers it writes to an object's `entityId` and `enemyId` */
    readonly entityIds: ReadonlySet<number>;
    readonly enemyIds: ReadonlySet<number>;
}

/** What one of a stage's kinds of object is, and what it makes. */
interface Kind {
    readonly enemies: ReadonlySet<number>;
    readonly makes: ReadonlySet<number>;
}

class Overlay {
    readonly #view: DataView;
    readonly #end: number;

    constructor(
        bytes: Uint8Array,
        readonly name: string,
    ) {
        this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        this.#end = SOTN_STAGE_OVERLAY_ADDR + bytes.length - (bytes.length % WORD);
    }

    get end(): number {
        return this.#end;
    }
    has(address: number): boolean {
        return address >= SOTN_STAGE_OVERLAY_ADDR && address < this.#end && address % WORD === 0;
    }
    word(address: number): number {
        return this.#view.getUint32(address - SOTN_STAGE_OVERLAY_ADDR, true);
    }
    half(address: number): number {
        return this.#view.getUint16(address - SOTN_STAGE_OVERLAY_ADDR, true);
    }
    /** a pointer to code: a routine makes room on the stack or returns within a few instructions */
    pointsToRoutine(address: number): boolean {
        const target = this.word(address);
        if (!this.has(target)) return false;
        for (let at = target; at < Math.min(target + PROLOGUE_WORDS * WORD, this.#end); at += WORD) {
            const word = this.word(at);
            const makesRoom = word >>> 16 === ((OP.addiu << 10) | (REG.sp << 5) | REG.sp) && (word & 0x8000) !== 0;
            if (makesRoom || word === JR_RA) return true;
        }
        return false;
    }
}

/* `EntityUpdates[]`: the overlay's first long run of pointers to code, to where the pointers stop */
function findEntityTable(overlay: Overlay): { at: number; routines: number[] } {
    let run = 0;
    for (let at = SOTN_STAGE_OVERLAY_ADDR; at < overlay.end; at += WORD) {
        run = overlay.pointsToRoutine(at) ? run + 1 : 0;
        if (run < MIN_ENTITY_KINDS) continue;
        const start = at - (run - 1) * WORD;
        const routines: number[] = [];
        for (let p = start; p < overlay.end && overlay.has(overlay.word(p)); p += WORD) routines.push(overlay.word(p));
        return { at: start, routines };
    }
    throw new RangeError(`${overlay.name}: no table of its objects' code`);
}

const signed16 = (word: number): number => (word << 16) >> 16;
const jumpTarget = (word: number): number => (0x80000000 | ((word & 0x3ffffff) << 2)) >>> 0;

/* reads a routine straight through, following the numbers it builds in registers */
function readRoutine(overlay: Overlay, from: number, to: number): Routine {
    const calls: Call[] = [];
    const refs = new Set<number>();
    const firstArguments = new Set<number>();
    const entityIds = new Set<number>();
    const enemyIds = new Set<number>();
    const known = new Map<number, number>([[0, 0]]);
    /* the numbers put in each register on one branch or another: a switch's cases, one after the next */
    const put = new Map<number, number[]>();
    const set = (reg: number, value: number | undefined): void => {
        if (reg === 0) return;
        if (value === undefined) {
            known.delete(reg);
            put.delete(reg);
            return;
        }
        known.set(reg, value);
        put.set(reg, [...(put.get(reg) ?? []), value]);
        if (overlay.has(value)) refs.add(value);
        if (reg === REG.a0) {
            firstArguments.add(value);
            given.push(value);
        }
    };
    let given: number[] = [];
    let called: number | undefined;
    for (let at = from; at < to; at += WORD) {
        const word = overlay.word(at);
        const [op, rs, rt, rd] = [word >>> 26, (word >>> 21) & 31, (word >>> 16) & 31, (word >>> 11) & 31];
        const [left, right] = [known.get(rs), known.get(rt)];
        /* the instruction after a call runs before it */
        const callBefore = called;
        called = undefined;
        if (op === OP.jal) {
            called = jumpTarget(word);
        } else if (op === OP.lui) set(rt, (word & 0xffff) * 0x10000);
        else if (op === OP.ori) set(rt, rs === 0 ? word & 0xffff : undefined);
        else if (op === OP.addiu) set(rt, left === undefined ? undefined : left + signed16(word));
        else if (op === OP.lw) {
            if (left !== undefined && overlay.has(left + signed16(word))) refs.add(left + signed16(word));
            set(rt, undefined);
        } else if (op === OP.sh) {
            if (right !== undefined && right > 0 && left === undefined) {
                if (signed16(word) === ENTITY.entityId) entityIds.add(right);
                if (signed16(word) === ENTITY.enemyId) enemyIds.add(right);
            }
        } else if (op === 0) {
            const adds = (word & 63) === FN.addu || (word & 63) === FN.or;
            const copied = rt === 0 ? left : rs === 0 ? right : undefined;
            /* a table's address plus an index is still that table */
            const indexed = left === undefined ? right : right === undefined ? left : undefined;
            const from = put.get(rt === 0 ? rs : rt) ?? [];
            set(rd, !adds ? undefined : rt === 0 || rs === 0 ? copied : indexed);
            if (adds && rd === REG.a0 && copied !== undefined) given.push(...from);
        } else if (op > LAST_BRANCH && op < FIRST_STORE) set(rt, undefined);
        if (callBefore !== undefined) {
            calls.push({ to: callBefore, given });
            given = [];
            for (const reg of CLOBBERED) set(reg, undefined);
        }
    }
    return { calls, refs, firstArguments, entityIds, enemyIds };
}

/** Every kind of object of a stage, by its place in `EntityUpdates[]`. */
function readKinds(overlay: Overlay): Kind[] {
    const table = findEntityTable(overlay);
    const starts = new Set(table.routines);
    for (let at = SOTN_STAGE_OVERLAY_ADDR; at < overlay.end; at += WORD) {
        const word = overlay.word(at);
        if (word >>> 26 === OP.jal && overlay.has(jumpTarget(word))) starts.add(jumpTarget(word));
    }
    const sorted = [...starts].sort((a, b) => a - b);
    const routines = new Map(sorted.map((from, i) => [from, readRoutine(overlay, from, sorted[i + 1] ?? overlay.end)]));
    const kindRoutines = new Set(table.routines);

    /* `InitializeEntity`: the call the objects' code hands an address of the overlay's most often */
    const handed = new Map<number, number>();
    for (const from of table.routines)
        for (const call of routines.get(from)?.calls ?? [])
            if (overlay.has(call.to) && call.given.some(a => overlay.has(a)))
                handed.set(call.to, (handed.get(call.to) ?? 0) + 1);
    const [initialize] = [...handed].sort((a, b) => b[1] - a[1])[0] ?? [];
    guard(initialize !== undefined, `${overlay.name}: no object sets itself up`);
    /* what makes an object reads its code from the table, by an id that counts from 1 */
    const makers = new Set(
        sorted.filter(from => {
            const refs = routines.get(from)?.refs;
            return refs?.has(table.at) || refs?.has(table.at - WORD);
        }),
    );

    /* the EInits stand straight after the table */
    const inits = table.at + table.routines.length * WORD;
    const isEInit = (address: number): boolean => {
        if (address < inits || (address - inits) % EINIT_BYTES !== 0) return false;
        for (let at = inits; at <= address; at += EINIT_BYTES)
            if (at + EINIT_BYTES > overlay.end || overlay.half(at + EINIT_ENEMY_ID) >= ENEMY_ROWS) return false;
        return true;
    };
    const read = (from: number, depth: number, seen: Set<number>): { enemies: Set<number>; makes: Set<number> } => {
        const enemies = new Set<number>();
        const makes = new Set<number>();
        const routine = routines.get(from);
        if (!routine || seen.has(from)) return { enemies, makes };
        seen.add(from);
        for (const id of routine.enemyIds) enemies.add(id);
        for (const id of routine.entityIds) makes.add(id);
        const setUps = routine.calls.filter(c => c.to === initialize);
        const given = setUps.map(c => c.given.filter(isEInit));
        /* one it was handed earlier isn't spelled out at the call: any EInit it names may be it */
        const possible = given.length > 0 && given.every(g => g.length > 0) ? given.flat() : [...routine.refs].filter(isEInit);
        for (const init of possible) enemies.add(overlay.half(init + EINIT_ENEMY_ID));
        for (const call of routine.calls) {
            if (makers.has(call.to)) {
                /* put there before a branch over another call: any id the routine hands over may be it */
                const ids = call.given.length > 0 ? call.given : [...routine.firstArguments].filter(id => id >= FIRST_STAGE_KIND);
                for (const id of ids) makes.add(id);
            } else if (depth > 0 && call.to !== initialize && !kindRoutines.has(call.to)) {
                const helper = read(call.to, depth - 1, seen);
                for (const id of helper.enemies) enemies.add(id);
                for (const id of helper.makes) makes.add(id);
            }
        }
        return { enemies, makes };
    };
    return table.routines.map(from => {
        const { enemies, makes } = read(from, HELPER_DEPTH, new Set());
        return { enemies, makes: new Set([...makes].filter(id => id >= 1 && id <= table.routines.length)) };
    });
}

/**
 * The enemies of `listed` (rows of `g_EnemyDefs`) a stage's or a boss's overlay puts before the
 * player: what its rooms place, and what those make. An enemy's own parts name its row again, or
 * rows its code shares with another enemy: those don't count.
 */
export function readSotnStageEnemies(
    bytes: Uint8Array,
    name: string,
    listed: ReadonlySet<number>,
): Set<number> {
    const kinds = readKinds(new Overlay(bytes, name));
    const kindOf = (id: number): Kind => {
        const kind = kinds[id - 1];
        guardNotNull(kind, `${name}: places object ${id}, past its ${kinds.length} kinds`);
        return kind;
    };
    const enemiesOf = (id: number): number[] =>
        [...new Set([...kindOf(id).enemies].map(e => LISTED_AS.get(e) ?? e))].filter(e => listed.has(e));
    const placed: readonly Pick<SotnLayoutEntity, 'entityId' | 'params'>[] = BOSSES_WITHOUT_LAYOUT.has(name)
        ? kinds.map((_, i) => ({ entityId: i + 1, params: 0 }))
        : /* the second Doppleganger's list starts with an object of no kind */
          readSotnLayoutEntities(bytes, name).filter(e => e.entityId !== 0);

    const met = new Set<number>();
    const reached = new Set<number>();
    const queue: number[] = [];
    for (const { entityId, params } of placed) {
        for (const e of byParams(enemiesOf(entityId), params)) met.add(e);
        if (!reached.has(entityId)) queue.push(entityId);
        reached.add(entityId);
    }
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
        const maker = enemiesOf(id);
        /* what these make is their own parts, and what they are is settled above */
        if (maker.includes(BOMB_KNIGHT) || maker.includes(THORNWEED)) continue;
        for (const made of kindOf(id).makes) {
            const enemies = enemiesOf(made);
            if (maker.length === 0 || enemies.length === 1) for (const e of enemies) met.add(e);
            if (reached.has(made)) continue;
            reached.add(made);
            queue.push(made);
        }
    }
    return met;
}

/** The zones each Enemy List entry is met in, in the list's order, each entry's in the zones' own order. */
export function sotnEnemyAreas(read: SotnDiscFile, list: readonly number[], defs: readonly SotnEnemyDef[]): string[][] {
    const listed = new Set(list);
    const byZone = new Map<string, Set<number>>();
    const add = (zoneId: string, path: string, name: string): void => {
        const met = byZone.get(zoneId) ?? new Set<number>();
        for (const e of readSotnStageEnemies(read(path), name, listed)) met.add(e);
        byZone.set(zoneId, met);
    };
    for (const zone of SOTN_ZONES)
        for (const dir of [zone.stageDir, ...(zone.extraStageDirs ?? [])]) add(zone.id, `ST/${dir}/${dir}.BIN`, dir);
    for (const [dir, zoneId] of Object.entries(SOTN_BOSS_OVERLAYS)) add(zoneId, `BOSS/${dir}/${dir}.BIN`, dir);

    const names = new Map(defs.map(d => [d.id, d.name]));
    return list.map((id, index) => {
        const zones = SOTN_ZONES.filter(z => byZone.get(z.id)?.has(id)).map(z => z.id);
        /* every enemy the list names stands somewhere: none is a read gone wrong */
        guard(zones.length > 0, () => `Enemy List entry ${index} (${names.get(id) ?? id}) is in no area`);
        return zones;
    });
}

/* the zones no Enemy List entry is met in: Maria's room and the Warp Rooms */
const ZONES_WITHOUT_ENEMIES: ReadonlySet<string> = new Set(['center-cube', 'castle-warp', 'reverse-warp']);

interface FilterChoice {
    readonly id: string;
    readonly label: string;
    readonly locationId?: string;
    readonly revealWhen?: Condition;
}

interface Filter {
    readonly id: string;
    readonly label: string;
    readonly startsOnHere?: true;
    readonly choices: readonly FilterChoice[];
}

const KIND_FILTER = 'kind';
const BOSS_CHOICE = 'boss';
const AREA_FILTER = 'area';

/**
 * The filters on Ref's Enemies, for the catalogue's `actorNotes.reference.filters` (sdk 0.33.0): the
 * bosses, and each area, offered once the player may be told of it (`placeReachedWhen`: the second castle's all at once). The list opens on the area the player is in.
 */
export const SOTN_ENEMY_FILTERS: readonly Filter[] = [
    { id: KIND_FILTER, label: 'Kind', choices: [{ id: BOSS_CHOICE, label: 'Bosses' }] },
    {
        id: AREA_FILTER,
        label: 'Area',
        startsOnHere: true,
        choices: SOTN_ZONES.filter(z => !ZONES_WITHOUT_ENEMIES.has(z.id)).map(z => {
            const revealWhen = placeReachedWhen(z.id);
            return { id: z.id, label: z.name, locationId: z.id, ...(revealWhen ? { revealWhen } : {}) };
        }),
    },
];

/** Each Enemy List entry's `filters` in the enemy notes file, in the list's order: what it is, and where. */
export function sotnEntryFilters(
    read: SotnDiscFile,
    list: readonly number[],
    defs: readonly SotnEnemyDef[],
): Record<string, string[]>[] {
    const bosses = sotnBossEntries(list);
    return sotnEnemyAreas(read, list, defs).map((area, i) => ({
        ...(bosses[i] ? { [KIND_FILTER]: [BOSS_CHOICE] } : {}),
        [AREA_FILTER]: area,
    }));
}
