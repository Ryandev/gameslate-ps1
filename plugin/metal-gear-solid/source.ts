import { guardNotNull, type EnemyActor, type GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { MGS_ALERT, MGS_BUILDS, MGS_GAME_ID, MGS_KEPT, MGS_ON_RADAR, MGS_RADAR_OFF, MGS_STATUS, MGS_STOPS, type MgsBuild } from './addresses.js';
import { MGS_ITEMS, MGS_USED_UP, MGS_WEAPONS, mgsItemId } from './items.js';
import { MGS_CARD_LEVEL, MGS_KEY, MGS_ROOM, MGS_STORY, mgsFlagSets, mgsStoryIn } from './marks.js';
import { MGS_ELSEWHERE_ID, MGS_FLIGHT, MGS_MENUS_ID, MGS_TOWER, MGS_TOWER_STAGES, mgsFlightAt, mgsFlightNumber, mgsIsOfBase, mgsPlaceOf, mgsRoomOf, mgsSeenFlag } from './places.js';
import { readMgsRaw, type MgsOther, type MgsRaw, type MgsStanding } from './raw.js';

const has = (word: number, bits: number): boolean => (word & bits) !== 0;

export function mgsPhase({ stage, stops, status, loading, standing }: MgsRaw): GameState['phase'] {
    if (!mgsIsOfBase(stage)) return 'title';
    if (loading !== 0) return 'loading';
    if (has(status, MGS_STATUS.gameOver) || has(status, MGS_STATUS.scene) || has(status, MGS_STATUS.selfPlayed)) return 'cutscene';
    if (has(stops, MGS_STOPS.codec | MGS_STOPS.paused | MGS_STOPS.menu)) return 'paused';
    return standing === null ? 'loading' : 'in_stage';
}

const kept = (raw: MgsRaw, index: number): number => {
    const value = raw.kept[index];
    guardNotNull(value, 'a number past the end of those the game keeps');
    return value;
};

/** What he has, by name, with the game's number for it: -1 is "never found". */
function heldOf(raw: MgsRaw): Map<string, number> {
    const listed = [...MGS_WEAPONS.map((name, i) => [name, kept(raw, MGS_KEPT.weapons + i)] as const), ...MGS_ITEMS.map((name, i) => [name, kept(raw, MGS_KEPT.items + i)] as const)];
    return new Map(listed.filter(([name, count]) => (MGS_USED_UP.includes(name) ? count > 0 : count >= 0)));
}

/** As the corner of the game's screen has it: an alert, or else that the radar is jammed. */
function alertOf({ alert, status }: MgsRaw): number {
    if (alert !== MGS_ALERT.none && alert <= MGS_ALERT.most) return alert;
    return has(status, MGS_RADAR_OFF.jammed) ? MGS_ALERT.jammed : MGS_ALERT.none;
}

/** What he holds and the alert, each only while there is one: a tile that says "None" tells nothing. */
function nowOf(raw: MgsRaw, card: number): Record<string, number> {
    const [weapon, item, alert] = [kept(raw, MGS_KEPT.weaponInHand), kept(raw, MGS_KEPT.itemInHand), alertOf(raw)];
    return { ...(card > 0 ? { [MGS_CARD_LEVEL]: card } : {}), ...(weapon < 0 ? {} : { weapon }), ...(item < 0 ? {} : { item }), ...(alert === MGS_ALERT.none ? {} : { alert }) };
}

function countersOf(raw: MgsRaw, held: ReadonlyMap<string, number>): Record<string, number> {
    const rounds = MGS_WEAPONS.flatMap((name, i) => (held.has(name) ? [[mgsItemId(name), kept(raw, MGS_KEPT.weapons + i)], [`${mgsItemId(name)}Max`, kept(raw, MGS_KEPT.weaponsMax + i)]] as const : []));
    const supplies = MGS_USED_UP.flatMap((name, i) => [[mgsItemId(name), held.get(name) ?? 0], [`${mgsItemId(name)}Max`, kept(raw, MGS_KEPT.itemsMax + i)]] as const);
    return {
        ...Object.fromEntries([...rounds, ...supplies]),
        life: Math.max(0, kept(raw, MGS_KEPT.life)),
        lifeMax: kept(raw, MGS_KEPT.lifeMax),
        card: held.get('ID card') ?? 0,
        ...nowOf(raw, held.get('ID card') ?? 0),
        [MGS_FLIGHT]: flightOf(raw),
        [MGS_STORY]: mgsStoryIn(raw.marks),
        [MGS_ROOM]: mgsRoomOf(raw.stage),
        ...(held.has('PAL key') ? { [MGS_KEY]: kept(raw, MGS_KEPT.palKey) } : {}),
        playtimeMs: (kept(raw, MGS_KEPT.hours) * 3600 + kept(raw, MGS_KEPT.seconds)) * 1000,
    };
}

/** A tower's shaft is one here, and three parts in the game, each with heights of its own. */
const heightOf = (stage: string, floor: number, part: number): number => (MGS_TOWER_STAGES.includes(stage) ? floor + (part * MGS_TOWER.partMm) / 1000 : floor);
const flightOf = ({ stage, standing }: MgsRaw): number => (standing !== null && standing.floor !== null && MGS_TOWER_STAGES.includes(stage) ? mgsFlightNumber(stage, mgsFlightAt(heightOf(stage, standing.floor, standing.part))) : 0);

const placedIn = (stage: string, { x, floor, z, facingDeg, part }: MgsStanding) => (floor === null ? null : { x, y: heightOf(stage, floor, part), z, headingDeg: facingDeg, roomId: mgsRoomOf(stage) });
const positionOf = ({ stage, standing }: MgsRaw): GameState['position'] => (standing === null || mgsRoomOf(stage) < 0 ? null : placedIn(stage, standing));

const { seen, looks, everywhere, noise, camera } = MGS_ON_RADAR;
/** Whether the game has its radar on the screen, and working: the questions it asks itself. */
const isRadarOn = (raw: MgsRaw): boolean =>
    !has(raw.status, MGS_RADAR_OFF.status) &&
    alertOf(raw) === MGS_ALERT.none &&
    raw.radar.cornerTaken === 0 &&
    !has(raw.radar.doing, MGS_RADAR_OFF.crawling) &&
    !has(kept(raw, MGS_KEPT.settings), MGS_RADAR_OFF.never);
const isDrawn = ({ radar, part }: MgsOther, partsDrawn: number): boolean => has(radar, seen) && !has(radar, noise) && !has(radar, camera) && (has(radar, everywhere) || has(partsDrawn, 1 << part));

/**
 * Whoever the game's own radar has as a dot. Its ordinary guards are marked in one way; of anyone else it only says that
 * they are there, and so does this.
 */
function enemiesOf(raw: MgsRaw): EnemyActor[] {
    const { stage, others, radar } = raw;
    if (mgsRoomOf(stage) < 0 || !isRadarOn(raw)) return [];
    return others.filter(one => isDrawn(one, radar.partsDrawn)).flatMap(one => {
        const placed = placedIn(stage, one);
        return placed === null ? [] : [{ id: `other-${one.record.toString(16)}`, label: has(one.radar, looks) && has(one.radar, everywhere) ? 'Guard' : 'On the radar', ...placed }];
    });
}
/** They are shown while he is in play, or has stopped it. */
const IN_PLAY: readonly GameState['phase'][] = ['in_stage', 'paused'];

const DIFFICULTIES: ReadonlyMap<number, string> = new Map([[0, 'easy'], [1, 'normal'], [2, 'hard'], [3, 'extreme']]);

export function mgsState(raw: MgsRaw, asOf: number): GameState {
    const phase = mgsPhase(raw);
    const provenance = { source: 'ram', asOf } as const;
    /* on the title and in the training rooms the list is the last game's, or none's */
    if (phase === 'title') return { phase, provenance, locationId: MGS_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: { [MGS_FLIGHT]: 0, [MGS_ROOM]: -1 } };
    const held = heldOf(raw);
    const difficulty = DIFFICULTIES.get(kept(raw, MGS_KEPT.difficulty));
    return {
        phase,
        provenance,
        locationId: mgsPlaceOf(raw.stage) ?? MGS_ELSEWHERE_ID,
        ...(difficulty === undefined ? {} : { difficulty }),
        position: phase === 'loading' ? null : positionOf(raw),
        enemies: IN_PLAY.includes(phase) ? enemiesOf(raw) : [],
        inventory: [...held.keys()].map(mgsItemId),
        objectives: {},
        flags: { bagRead: true, [mgsSeenFlag(raw.stage)]: true, gameOver: has(raw.status, MGS_STATUS.gameOver) },
        counters: countersOf(raw, held),
        flagSets: mgsFlagSets(raw.marks, kept(raw, MGS_KEPT.difficulty)),
    };
}

/** The source for a set of builds: with none, it supports none and nothing attaches. */
export const mgsSourceFor = (builds: readonly MgsBuild[]): GamePlugin => ({
    gameId: MGS_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'stats', 'objectives', 'chat_chips'],
    supportedBuildIds: new Map(builds.map(b => [b.id, { region: 'Metal Gear Solid (US)' }])),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readMgsRaw(memory);
            return raw && mgsState(raw, Date.now());
        },
        close: () => undefined,
    }),
});

export const mgsSource: GamePlugin = mgsSourceFor(MGS_BUILDS);
