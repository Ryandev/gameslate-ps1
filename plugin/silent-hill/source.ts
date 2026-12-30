import { guardNotNull, type GameState } from '@gameslate/sdk';
import type { GamePlugin } from '@gameslate/sdk/plugin';
import { SH_BUILDS, SH_GAME_ID, SH_GAME_STATE, SH_SYS_STATE, type ShBuild } from './addresses.js';
import { CONSTANTS } from './decomp-addresses.js';
import { SH_TRACKED, type ShEvidenceGroup } from './evidence.js';
import { SH_ITEMS, SH_ROUNDS_FOR, SH_SHEETS, shItemId, shItemNumber, shItemOf } from './items.js';
import { SH_MENUS_ID, shPlaceOf } from './places.js';
import { readShRaw, type ShCharacter, type ShRaw } from './raw.js';
import { shInFlags, shPosition, shSheetFlags, shSheetReader, shSquareKeeper, type ShSheetReader } from './sheet-state.js';
import { SH_STORY_MARKS } from './story.js';

type Tracked = ReadonlySet<ShEvidenceGroup>;
type Phase = GameState['phase'];

const PAUSED_BY: ReadonlySet<number> = new Set([
    SH_GAME_STATE.inventory,
    SH_GAME_STATE.loadInventory,
    SH_GAME_STATE.sheet,
    SH_GAME_STATE.loadSheet,
    SH_GAME_STATE.save,
]);
const SCENES: ReadonlySet<number> = new Set([SH_GAME_STATE.event, SH_GAME_STATE.film, SH_GAME_STATE.credits]);

const DURING_PLAY: ReadonlyMap<number, Phase> = new Map<number, Phase>([
    [SH_SYS_STATE.film, 'cutscene'],
    [SH_SYS_STATE.gameOver, 'cutscene'],
    [SH_SYS_STATE.loadMap, 'loading'],
    [SH_SYS_STATE.loadRoom, 'loading'],
    [SH_SYS_STATE.options, 'paused'],
    [SH_SYS_STATE.inventory, 'paused'],
    [SH_SYS_STATE.sheet, 'paused'],
    [SH_SYS_STATE.message, 'paused'],
    [SH_SYS_STATE.paused, 'paused'],
]);

const has = (word: number, bits: number): boolean => (word & bits) !== 0;

/** What the player is doing; null for a state the game doesn't have. */
export function shPhase(raw: Pick<ShRaw, 'gameState' | 'prevGameState' | 'sysState' | 'sysFlags'>): Phase | null {
    const { gameState } = raw;
    /* left alone at the title, the game plays a demo of itself: no one's game */
    if (has(raw.sysFlags, CONSTANTS.SysFlag_DemoActive)) return 'title';
    /* everything before the first loading screen: the logos, the films, the title and its menus */
    if (gameState >= 0 && gameState < SH_GAME_STATE.loading) return 'title';
    if (gameState === SH_GAME_STATE.options) return raw.prevGameState === SH_GAME_STATE.title ? 'title' : 'paused';
    if (gameState === SH_GAME_STATE.loading) return 'loading';
    if (PAUSED_BY.has(gameState)) return 'paused';
    if (SCENES.has(gameState)) return 'cutscene';
    if (gameState !== SH_GAME_STATE.play) return null;
    const during = DURING_PLAY.get(raw.sysState);
    if (during !== undefined) return during;
    return has(raw.sysFlags, CONSTANTS.SysFlag_CutsceneActive) ? 'cutscene' : 'in_stage';
}

/** Before the game has made him, his record is empty or somebody else's. */
const isThere = ({ player }: ShRaw): boolean => player.kind === CONSTANTS.Chara_Harry;

/** Living creatures; a person has the same kind of record, with a higher number for who it is. */
const isCreature = ({ kind, health }: ShCharacter): boolean => kind > CONSTANTS.Chara_Harry && kind <= CONSTANTS.CHARA_LAST_ENEMY_ID && health > 0;

function weaponCounters(raw: ShRaw): Record<string, number> {
    if (raw.weapon === CONSTANTS.InvItemId_Unequipped) return { weapon: raw.weapon };
    const weapon = shItemOf(raw.weapon);
    if (weapon === undefined) return {};
    const fires = SH_ROUNDS_FOR.get(weapon);
    if (fires === undefined) return { weapon: raw.weapon };
    return { weapon: raw.weapon, roundsLoaded: raw.rounds, roundsSpare: raw.items.get(shItemNumber(fires)) ?? 0 };
}

/** How many of each thing that is used up. */
function itemCounters(raw: ShRaw): Record<string, number> {
    const counted = [...raw.items].flatMap(([number, count]) => {
        const item = shItemOf(number);
        return item !== undefined && SH_ITEMS[item].counted ? [[shItemId(item), count] as const] : [];
    });
    return Object.fromEntries(counted);
}

const sheetsHeld = (raw: ShRaw): string[] =>
    SH_SHEETS.filter(({ first, last }) => Array.from({ length: last - first + 1 }, (_, i) => 1 << (first + i)).some(bit => has(raw.sheets, bit))).map(s => s.id);

const inventoryOf = (raw: ShRaw): string[] => [
    ...[...raw.items.keys()].flatMap(number => {
        const item = shItemOf(number);
        return item === undefined ? [] : [shItemId(item)];
    }),
    ...sheetsHeld(raw),
];

const DIFFICULTIES: ReadonlyMap<number, string> = new Map([[-1, 'easy'], [0, 'normal'], [1, 'hard']]);

function countersOf(raw: ShRaw, tracked: Tracked, isLoading: boolean): Record<string, number> {
    return {
        /* rounded up, so that he is never shown at 0 while he still stands */
        ...(tracked.has('health') && !isLoading && isThere(raw) ? { health: Math.max(0, Math.ceil(raw.player.health)) } : {}),
        ...(tracked.has('weapon') ? weaponCounters(raw) : {}),
        ...(tracked.has('items') ? itemCounters(raw) : {}),
        ...(tracked.has('enemies') && !isLoading ? { creaturesNear: raw.others.filter(isCreature).length } : {}),
        ...(tracked.has('playtime') ? { playtimeMs: Math.floor(raw.seconds * 1000) } : {}),
    };
}

function isMarked(raw: ShRaw, mark: number): boolean {
    const word = raw.eventFlags[mark >> 5];
    guardNotNull(word, 'a story mark past the end of the save');
    return has(word, 1 << (mark & 31));
}

function flagsOf(raw: ShRaw, tracked: Tracked): Record<string, boolean> {
    const story = Object.entries(SH_STORY_MARKS).map(([name, mark]) => [name, isMarked(raw, mark)] as const);
    const holds = (item: 'Flashlight' | 'PocketRadio'): boolean => raw.items.has(shItemNumber(item));
    return {
        ...(tracked.has('story') ? { ...Object.fromEntries(story), finishedBefore: raw.timesFinished > 0 } : {}),
        ...(tracked.has('light') && holds('Flashlight') ? { lightOn: !has(raw.toggles, CONSTANTS.ItemToggleFlag_FlashlightOff) } : {}),
        ...(tracked.has('light') && holds('PocketRadio') ? { radioOn: has(raw.toggles, CONSTANTS.ItemToggleFlag_RadioOn) } : {}),
        ...(tracked.has('gameOver') ? { gameOver: raw.sysState === SH_SYS_STATE.gameOver } : {}),
    };
}

/**
 * The state, or null when what is running isn't known, or isn't proven yet. `readSheets` gives what the
 * game's own program says of its maps; null from it is a failed read, and there is no state.
 */
export function shState(raw: ShRaw, asOf: number, readSheets: ShSheetReader, tracked: Tracked = SH_TRACKED): GameState | null {
    const phase = shPhase(raw);
    if (phase === null || !tracked.has('place')) return null;
    const provenance = { source: 'ram', asOf } as const;
    /* a door loads by the same number as a saved game, but is come to from play, and only then is the save the one being played */
    const isSaveLoading = raw.gameState === SH_GAME_STATE.loading && raw.prevGameState < SH_GAME_STATE.loading;
    if (phase === 'title' || isSaveLoading) {
        return { phase, provenance, locationId: SH_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: {} };
    }
    const locationId = shPlaceOf(raw.map);
    if (locationId === undefined) return null;
    /* through a door the save holds, but he and the creatures are the last room's or half made */
    const isLoading = phase === 'loading';
    const read = readSheets(isLoading ? null : raw.map);
    if (read === null) return null;
    const position = tracked.has('position') && !isLoading && isThere(raw) ? shPosition(raw, locationId, read) : null;
    const difficulty = DIFFICULTIES.get(raw.difficulty);
    /* one list: a thing left off it reads as "not held", so it is given only when every part of it is read */
    const hasBag = tracked.has('items') && tracked.has('sheets');
    return {
        phase,
        provenance,
        locationId,
        ...(tracked.has('difficulty') && difficulty !== undefined ? { difficulty } : {}),
        position,
        ...(hasBag ? { inventory: inventoryOf(raw) } : {}),
        objectives: {},
        flags: { ...flagsOf(raw, tracked), ...(tracked.has('sheets') ? shSheetFlags(raw, read) : {}), ...(position && read.placer ? shInFlags(raw, locationId, position) : {}), bagRead: hasBag },
        counters: countersOf(raw, tracked, isLoading),
    };
}

/** The source for a set of builds: with none, it supports none and nothing attaches. */
export const shSourceFor = (builds: readonly ShBuild[]): GamePlugin => ({
    gameId: SH_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'stats', 'objectives', 'chat_chips'],
    supportedBuildIds: new Map(builds.map(b => [b.id, { region: 'Silent Hill (US 1.1)' }])),
    executableHints: [],
    createSession: memory => {
        const readSheets = shSheetReader(memory);
        const withSquare = shSquareKeeper();
        return {
            poll: () => {
                const raw = readShRaw(memory);
                const state = raw && shState(raw, Date.now(), readSheets);
                return state && withSquare(state);
            },
            close: () => undefined,
        };
    },
});

export const shSource: GamePlugin = shSourceFor(SH_BUILDS);
