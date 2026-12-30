import type { GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { RE2_BUILDS, RE2_CONDITION, RE2_GAME_ID, RE2_STATUS, RE2_SYSTEM } from './addresses.js';
import { RE2_TRACKED, type Re2EvidenceGroup } from './evidence.js';
import { RE2_FLAG_SETS } from './flag-sets.js';
import { RE2_ITEMS } from './items.js';
import { readRe2Raw, type Re2Raw, type Re2Slot } from './raw.js';
import { re2PageNow } from './map-rules.js';
import { re2MapFlags, re2PlaceOf } from './places.js';
import { re2FloorReader, re2PositionOn, re2RoomMark, type Re2Floors } from './sheets.js';
import { RE2_BOX, re2HaveFlag } from './things.js';

type Tracked = ReadonlySet<Re2EvidenceGroup>;
type Phase = GameState['phase'];

export const RE2_MENUS_ID = 'menus';

const has = (word: number, bits: number): boolean => (word & bits) !== 0;

/** The screen after a death comes up with the health below nothing, and the program's own Game Over mark isn't set yet. */
const isDead = ({ system, life }: Pick<Re2Raw, 'system' | 'life'>): boolean => life < 0 || has(system, RE2_SYSTEM.gameOver);

/** What the player is doing. Until a room is up there is no game to tell of, whatever the memory still holds. */
export function re2Phase({ system, status, life, maxLife }: Pick<Re2Raw, 'system' | 'status' | 'life' | 'maxLife'>): Phase {
    if (has(system, RE2_SYSTEM.demo) || !has(system, RE2_SYSTEM.inRoom) || maxLife <= 0) return 'title';
    if (has(system, RE2_SYSTEM.door)) return 'loading';
    if (isDead({ system, life }) || has(system, RE2_SYSTEM.ending | RE2_SYSTEM.film)) return 'cutscene';
    if (has(status, RE2_STATUS.statusScreen) || has(system, RE2_SYSTEM.saving)) return 'paused';
    return has(status, RE2_STATUS.scene) ? 'cutscene' : 'in_stage';
}

/** Which of the four stories is played: the character, and whether it is the second telling. */
export function re2Scenario(status: number): string {
    return `${has(status, RE2_STATUS.claire) ? 'claire' : 'leon'}-${has(status, RE2_STATUS.scenarioB) ? 'b' : 'a'}`;
}

/**
 * The story the state names: none when the character isn't the disc's own, as the two marks can both turn over for
 * a moment at an ending.
 */
function variantOf({ disc, status }: Re2Raw): string | undefined {
    const scenario = re2Scenario(status);
    return scenario.startsWith(disc) ? scenario : undefined;
}

/** The word the status screen has for Condition. */
export function re2Condition({ life, maxLife, isPoisoned }: Pick<Re2Raw, 'life' | 'maxLife' | 'isPoisoned'>): 'fine' | 'caution' | 'danger' | 'poison' {
    if (isPoisoned) return 'poison';
    if (life > Math.trunc(maxLife / 2)) return 'fine';
    return life <= RE2_CONDITION.danger ? 'danger' : 'caution';
}

const idsIn = (slots: readonly Re2Slot[]): string[] => [...new Set(slots.flatMap(({ id }) => RE2_ITEMS.get(id) ?? []))];

/** How many of each thing, by `<prefix><thing>`; the same thing in two slots is added up. */
function countsIn(slots: readonly Re2Slot[], prefix: string): Record<string, number> {
    const counts = new Map<string, number>();
    for (const { id, count } of slots) {
        const item = RE2_ITEMS.get(id);
        if (item !== undefined) counts.set(prefix + item, (counts.get(prefix + item) ?? 0) + count);
    }
    return Object.fromEntries(counts);
}

function flagsOf(raw: Re2Raw, tracked: Tracked): Record<string, boolean> {
    const condition = isDead(raw) ? undefined : re2Condition(raw);
    return {
        bagRead: tracked.has('bag') && !raw.isOtherPlayed,
        ...(tracked.has('condition') && !raw.isOtherPlayed
            ? { fine: condition === 'fine', caution: condition === 'caution', danger: condition === 'danger', poisoned: condition === 'poison' }
            : {}),
        ...(tracked.has('gameOver') ? { gameOver: isDead(raw) } : {}),
    };
}

const flagSetsOf = (raw: Re2Raw, tracked: Tracked): Record<string, number[]> => ({
    ...(tracked.has('explored')
        ? { [RE2_FLAG_SETS.rooms]: [...raw.roomsSeen], [RE2_FLAG_SETS.floors]: [...raw.floorsSeen], [RE2_FLAG_SETS.maps]: [...raw.floorMaps] }
        : {}),
    ...(tracked.has('doors') ? { [RE2_FLAG_SETS.doors]: [...raw.doorsUnlocked] } : {}),
    ...(tracked.has('pickups') ? { [RE2_FLAG_SETS.pickups]: [...raw.pickups] } : {}),
    ...(tracked.has('latePickups') ? { [RE2_FLAG_SETS.latePickups]: [...raw.latePickups] } : {}),
    ...(tracked.has('story') ? { [RE2_FLAG_SETS.story]: [...raw.story], [RE2_FLAG_SETS.scenes]: [...raw.scenes] } : {}),
});

/**
 * The state, or null when what is running isn't known. `readFloors` gives the running program's own tables of its
 * map, asked for only in a room; null from it is a failed read, and there is no state.
 */
/** Each thing there is, and whether it is the player's now. */
function havesOf({ bag, box }: Re2Raw): Record<string, boolean> {
    const have = new Set([...idsIn(bag), ...idsIn(box)]);
    return Object.fromEntries([...RE2_ITEMS.values()].map(id => [re2HaveFlag(id), have.has(id)]));
}

export function re2State(raw: Re2Raw, asOf: number, readFloors: () => Re2Floors | null, tracked: Tracked = RE2_TRACKED): GameState | null {
    if (!tracked.has('place')) return null;
    const phase = re2Phase(raw);
    const provenance = { source: 'ram', asOf } as const;
    if (phase === 'title') {
        return { phase, provenance, locationId: RE2_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: {} };
    }
    /* the two short games have people, things and rules of their own: neither is told as Leon's or Claire's story */
    if (has(raw.system, RE2_SYSTEM.fourthSurvivor | RE2_SYSTEM.tofu)) return null;
    if (re2RoomMark(raw.stage, raw.room) === undefined) return null;
    const floors = readFloors();
    if (floors === null) return null;
    const page = re2PageNow(raw);
    /* behind a door the room is the next one already, and the player may still stand where the last one had them */
    const isPlaced = tracked.has('position') && phase !== 'loading';
    /* while Ada or Sherry is played the game keeps their few things and their health where the story's own were */
    const hasBag = tracked.has('bag') && !raw.isOtherPlayed;
    const variant = tracked.has('scenario') ? variantOf(raw) : undefined;
    return {
        phase,
        provenance,
        locationId: re2PlaceOf(raw, page),
        ...(variant === undefined ? {} : { variant }),
        position: isPlaced ? re2PositionOn(floors, page, raw) : null,
        ...(hasBag ? { inventory: idsIn(raw.bag) } : {}),
        objectives: {},
        flags: { ...flagsOf(raw, tracked), ...(hasBag && tracked.has('box') ? havesOf(raw) : {}), ...(tracked.has('explored') ? re2MapFlags(raw, floors, page) : {}) },
        flagSets: flagSetsOf(raw, tracked),
        counters: { ...(hasBag ? countsIn(raw.bag, '') : {}), ...(tracked.has('box') ? countsIn(raw.box, RE2_BOX) : {}) },
    };
}

export const re2Source: GamePlugin = {
    gameId: RE2_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'stats', 'objectives', 'chat_chips'],
    supportedBuildIds: new Map(RE2_BUILDS.map(b => [b.id, { region: 'Resident Evil 2 (US, first release)' }])),
    executableHints: [],
    createSession: memory => {
        const readFloors = re2FloorReader(memory);
        return {
            poll: () => {
                const raw = readRe2Raw(memory);
                return raw ? re2State(raw, Date.now(), readFloors) : null;
            },
            close: () => undefined,
        };
    },
};
