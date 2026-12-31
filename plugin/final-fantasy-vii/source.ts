import { append, guardNotNull, type GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { FF7_ASKED, FF7_BATTLE, FF7_BUILDS, FF7_EMPTY, FF7_GAME_ID, FF7_GROUND, FF7_MARKS, FF7_MODE, type Ff7Build } from './addresses.js';
import { FF7_BOSSES, FF7_ELEMENTS, FF7_ENEMY_NAMES, ff7EnemyKey } from './enemy-names.js';
import { FF7_TRACKED, type Ff7EvidenceGroup } from './evidence.js';
import { ff7FieldLocation, FF7_LEARNED, FF7_LEARNED_SET, FF7_MARKS_SET, FF7_MENUS_ID, FF7_SEABED_ID, FF7_SNOWFIELD_ID, FF7_WORLD_ID } from './places.js';
import { withFf7Hunts } from './hunts.js';
import { withFf7Next } from './next-flag.js';
import { FF7_STORY_POINTS } from './story.js';
import { readFf7Raw, type Ff7Character, type Ff7EnemyKind, type Ff7Fighter, type Ff7Raw } from './raw.js';


type Tracked = ReadonlySet<Ff7EvidenceGroup>;
type Phase = GameState['phase'];

const MOVIES: ReadonlySet<number> = new Set([FF7_ASKED.loadMovie, FF7_ASKED.playMovie, FF7_ASKED.endingMovie]);

/** The programs that aren't a field, a battle, the World Map or a menu are the minigames. */
const isMinigame = (mode: number): boolean =>
    (mode >= FF7_MODE.firstMinigame && mode < FF7_MODE.changeDisc) || mode === FF7_MODE.snowboard2;

const isBattle = (mode: number): boolean => mode === FF7_MODE.battle || mode === FF7_MODE.battleLoader;

/** What the player is doing; null for a program number the game doesn't have. */
export function ff7Phase(raw: Pick<Ff7Raw, 'disc' | 'mode' | 'asked'>): Phase | null {
    /* the game clears the disc number before the title screen, and New Game or a save sets it */
    if (raw.disc === 0) return 'title';
    if (raw.mode === FF7_MODE.field) {
        if (raw.asked === FF7_ASKED.titleScreen) return 'title';
        if (raw.asked === FF7_ASKED.changeField) return 'loading';
        return MOVIES.has(raw.asked) || raw.asked === FF7_ASKED.gameOver ? 'cutscene' : 'in_stage';
    }
    if (raw.mode === FF7_MODE.world || isBattle(raw.mode) || isMinigame(raw.mode)) return 'in_stage';
    if (raw.mode === FF7_MODE.menu || raw.mode === FF7_MODE.menuCommand) return 'paused';
    /* 0 is what it holds from the title screen until a loaded save has set it */
    return raw.mode === 0 || raw.mode === FF7_MODE.changeDisc || raw.mode === FF7_MODE.loadSounds ? 'loading' : null;
}

/** On the World Map, or in a battle met there: the field's number is an old one then. */
const isOnWorldMap = (raw: Ff7Raw): boolean =>
    raw.mode === FF7_MODE.world || (isBattle(raw.mode) && raw.prevMode === FF7_MODE.world);

const groundOf = (raw: Ff7Raw): number | null => (raw.mode === FF7_MODE.world ? raw.ground : raw.savedGround);

/** Where on the World Map: over it, under the sea, or in the snowfield. The save has the ground a fight was met on. */
function worldPlaceOf(raw: Ff7Raw): string {
    const ground = groundOf(raw);
    if (ground === FF7_GROUND.seabed) return FF7_SEABED_ID;
    return ground === FF7_GROUND.snowfield ? FF7_SNOWFIELD_ID : FF7_WORLD_ID;
}

function positionOf(raw: Ff7Raw, tracked: Tracked): GameState['position'] {
    if (raw.player === null) return null;
    const { x, y, height, facingDeg } = raw.player;
    /* while a place loads, the game has cleared the player and not placed them yet */
    if (x === 0 && y === 0 && height === 0) return null;
    if (isOnWorldMap(raw)) {
        /* the World Map's heights run down and its z runs south: both turned, so that north is up in z as it
         * is in a field */
        return tracked.has('worldMap') && groundOf(raw) === FF7_GROUND.overworld ? { x, y: 0 - height, z: 0 - y, headingDeg: facingDeg } : null;
    }
    return tracked.has('position') ? { x, y: height, z: y, headingDeg: facingDeg, roomId: raw.field } : null;
}

/** The records of the three in the party, in their order. The game finds each by the id it holds. */
const partyOf = (raw: Ff7Raw): (Ff7Character | null)[] =>
    raw.party.map(id => (id === FF7_EMPTY.partySlot ? null : (raw.characters.find(c => c.id === id) ?? null)));

/** The fight's own numbers for a party slot: the save's stand still until it's over. */
function fighterOf(raw: Ff7Raw, slot: number): Ff7Fighter | undefined {
    const fighter = raw.fighters.find(f => f.slot === slot);
    return fighter && fighter.who === raw.party[slot] && fighter.maxHp > 0 ? fighter : undefined;
}

/** Who is in each place of the party, by the game's number for them. */
export const FF7_WHO_COUNTERS = ['who', 'member2Who', 'member3Who'] as const;
type Vital = 'hp' | 'maxHp' | 'mp' | 'maxMp';

/** A person's own counter, so that the page can say whose it is: a counter has one label. */
export const ff7PersonCounter = (who: number, key: Vital | 'level' | 'limit' | 'expToNext'): string => `person${who}_${key}`;
/** The one who leads has their HP and MP here: the page draws these as bars, and everyone else's as cards. */
export const ff7LeaderCounter = (who: number, key: Vital): string => `leader${who}_${key}`;

function partyCounters(raw: Ff7Raw, tracked: Tracked): Record<string, number> {
    const counters: Record<string, number> = {};
    for (const [slot, member] of partyOf(raw).entries()) {
        /* a record the game hasn't filled in yet has no vitals */
        if (member === null || member.maxHp === 0) continue;
        const place = FF7_WHO_COUNTERS[slot];
        guardNotNull(place, 'a party of more than three');
        counters[place] = member.id;
        for (const key of ['level', 'limit', 'expToNext'] as const) counters[ff7PersonCounter(member.id, key)] = member[key];
        /* the page's "to level 11" is the leader's */
        if (slot === 0) Object.assign(counters, { level: member.level, expToNext: member.expToNext });
        const inBattle = isBattle(raw.mode);
        const live = tracked.has('battle') ? fighterOf(raw, slot) : undefined;
        /* in a battle that can't be read, the save's HP is an old one: none is shown */
        if (inBattle && live === undefined) continue;
        const vital = slot === 0 ? ff7LeaderCounter : ff7PersonCounter;
        for (const key of ['hp', 'maxHp', 'mp', 'maxMp'] as const) counters[vital(member.id, key)] = (live ?? member)[key];
    }
    return counters;
}

const isPresent = (raw: Ff7Raw, { slot }: Ff7Fighter): boolean => (raw.presentMask & (1 << slot)) !== 0;

/** The enemies there, and the beaten ones; one that ran away keeps its HP in memory, so it is left out. */
const enemiesOf = (raw: Ff7Raw): Ff7Fighter[] =>
    raw.fighters.filter(
        f => f.slot >= FF7_BATTLE.firstEnemy && (raw.enemyMask & (1 << f.slot)) !== 0 && f.who !== -1 && f.maxHp > 0 && (f.hp === 0 || isPresent(raw, f)),
    );

/** An enemy's kind, once the battle's own list has it under a name the game has; its level tells an old list from this one's. */
function kindOf(raw: Ff7Raw, enemy: Ff7Fighter): (Ff7EnemyKind & { readonly name: string }) | undefined {
    const kind = raw.enemyKinds[enemy.who];
    if (!kind || kind.name === null || kind.level !== enemy.level || !FF7_ENEMY_NAMES.includes(kind.name)) return undefined;
    return { ...kind, name: kind.name };
}

/** One bit for each element that does it twice the harm; the game's other numbers are states, like sleep. */
const weakMask = ({ weakTo }: Ff7EnemyKind): number => FF7_ELEMENTS.reduce((mask, _, i) => (weakTo.includes(i) ? mask | (1 << i) : mask), 0);

type Position = NonNullable<GameState['position']>;

/** How far from the player the enemies of a fight are drawn: a few steps, on the ground they are on. */
const STEPS_OFF = { field: 0.35, world: 12_000 } as const;

/**
 * The enemies of a fight on the Map, each with its name and its bar. The game fights on a ground of its own and
 * says only where the fight began, so they are drawn in a ring round the player there: that they are here is
 * the game's, and how they stand is ours (README).
 */
function enemiesOnMap(raw: Ff7Raw, position: Position | null): NonNullable<GameState['enemies']> {
    if (raw.presentMask === 0 || position === null) return [];
    const enemies = enemiesOf(raw);
    const radius = isOnWorldMap(raw) ? STEPS_OFF.world : STEPS_OFF.field * raw.fieldScale;
    return enemies.flatMap((enemy, i) => {
        const name = kindOf(raw, enemy)?.name;
        if (name === undefined || enemy.hp === 0) return [];
        const turn = (2 * Math.PI * (i + 0.5)) / enemies.length;
        return [{
            id: `enemy_${enemy.slot}`,
            label: name,
            notes: ff7EnemyKey(name, enemy.level),
            x: position.x + radius * Math.cos(turn),
            y: position.y,
            z: position.z + radius * Math.sin(turn),
            ...(position.roomId === undefined ? {} : { roomId: position.roomId }),
            health: { left: enemy.hp, full: enemy.maxHp },
            ...(FF7_BOSSES.has(name) ? { boss: true as const } : {}),
        }];
    });
}

function battleCounters(raw: Ff7Raw): Record<string, number> {
    /* nobody there, not even the party: the battle is still being set up, so how many there are isn't known */
    if (raw.presentMask === 0 || raw.enemyMask === 0) return {};
    const enemies = enemiesOf(raw);
    const counters: Record<string, number> = { enemiesLeft: enemies.filter(e => e.hp > 0).length };
    for (const enemy of enemies) {
        const n = enemy.slot - FF7_BATTLE.firstEnemy + 1;
        counters[`enemy${n}Hp`] = enemy.hp;
        counters[`enemy${n}MaxHp`] = enemy.maxHp;
        counters[`enemy${n}Level`] = enemy.level;
        const kind = kindOf(raw, enemy);
        if (!kind) continue;
        counters[`enemy${n}Who`] = FF7_ENEMY_NAMES.indexOf(kind.name);
        const weak = weakMask(kind);
        if (weak !== 0) counters[`enemy${n}Weak`] = weak;
    }
    return counters;
}

const keyItemIds = (raw: Ff7Raw): number[] =>
    raw.keyItems.flatMap((byte, i) => Array.from({ length: 8 }, (_, bit) => bit).filter(bit => (byte & (1 << bit)) !== 0).map(bit => 8 * i + bit));

const tally = (ids: readonly number[]): Map<number, number> => {
    const counts = new Map<number, number>();
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    return counts;
};

/** Everyone who has joined keeps what they wear, in the party or not; a record is there before they do. */
const wearersOf = (raw: Ff7Raw): readonly Ff7Character[] => raw.characters.filter(c => raw.party.includes(c.id) || (raw.joined & (1 << c.id)) !== 0);

/** What is held, as ids (`item_0`, `materia_49`, `key_38`, `char_5` for who has joined) and how many of each. */
function heldOf(raw: Ff7Raw, tracked: Tracked): { inventory?: string[]; counters: Record<string, number> } {
    const counters: Record<string, number> = {};
    const wearers = wearersOf(raw);
    const inventory: string[] = [];
    const add = (id: string, count: number): void => {
        inventory.push(id);
        counters[id] = count;
    };
    if (tracked.has('items')) {
        /* what is worn is held too, though the game keeps it out of the bag */
        const worn = tally(wearers.flatMap(c => c.worn));
        for (const id of new Set([...raw.items.keys(), ...worn.keys()])) {
            add(`item_${id}`, (raw.items.get(id) ?? 0) + (worn.get(id) ?? 0));
        }
    }
    if (tracked.has('materia')) {
        for (const [id, count] of tally([...raw.materia, ...wearers.flatMap(c => c.materia)])) add(`materia_${id}`, count);
    }
    if (tracked.has('keyItems')) append(inventory, keyItemIds(raw).map(id => `key_${id}`));
    /* one list: an item left off reads as "not held", so it's given only when every part of it is read */
    const whole = (['items', 'materia', 'keyItems', 'party'] as const).every(g => tracked.has(g));
    if (!whole) return { counters };
    const kinds = (prefix: string): number => inventory.filter(id => id.startsWith(prefix)).length;
    Object.assign(counters, { itemsHeld: kinds('item_'), materiaHeld: kinds('materia_'), keyItemsHeld: kinds('key_') });
    append(inventory, wearers.map(c => `char_${c.id}`));
    return { inventory, counters };
}

/** By `FF7_LEARNED`, a bit for each. */
function learnedOf(raw: Ff7Raw): number[] {
    const known = [
        ...Array.from({ length: FF7_LEARNED.lastLimits }, (_, skill) => wearersOf(raw).some(({ skills }) => skills & (1 << skill)) || (raw.skills & (1 << skill)) !== 0),
        ...Array.from({ length: 8 * FF7_LEARNED.bytes - FF7_LEARNED.lastLimits }, (_, id) => raw.characters.some(c => c.id === id && c.knowsLastLimit)),
    ];
    return Array.from({ length: FF7_LEARNED.bytes }, (_, byte) => known.slice(8 * byte, 8 * byte + 8).reduce((bits, isKnown, bit) => bits | (isKnown ? 1 << bit : 0), 0));
}

function countersOf(raw: Ff7Raw, tracked: Tracked): Record<string, number> {
    return {
        ...(tracked.has('gil') ? { gil: raw.gil } : {}),
        ...(tracked.has('playtime') ? { playtimeMs: raw.seconds * 1000 } : {}),
        ...(tracked.has('disc') ? { disc: raw.disc } : {}),
        ...(tracked.has('story') && FF7_STORY_POINTS.has(raw.story) ? { storyProgress: raw.story } : {}),
        ...(tracked.has('party') ? partyCounters(raw, tracked) : {}),
        ...(tracked.has('battle') && isBattle(raw.mode) ? battleCounters(raw) : {}),
    };
}

/** The state, or null when what is running isn't known, or isn't proven yet. */
export function ff7State(raw: Ff7Raw, asOf: number, tracked: Tracked = FF7_TRACKED): GameState | null {
    const phase = ff7Phase(raw);
    if (phase === null || !tracked.has('place')) return null;
    const provenance = { source: 'ram', asOf } as const;
    if (phase === 'title' || phase === 'loading') {
        return { phase, provenance, locationId: FF7_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: {} };
    }
    const onWorldMap = isOnWorldMap(raw);
    const held = heldOf(raw, tracked);
    const position = positionOf(raw, tracked);
    const isMarked = (mark: keyof typeof FF7_MARKS): boolean => ((raw.banks[FF7_MARKS[mark].index] ?? 0) & (1 << FF7_MARKS[mark].bit)) !== 0;
    return withFf7Hunts(withFf7Next({
        phase,
        provenance,
        locationId: onWorldMap ? worldPlaceOf(raw) : ff7FieldLocation(raw.field),
        position,
        ...(tracked.has('battle') && isBattle(raw.mode) ? { enemies: enemiesOnMap(raw, position) } : {}),
        ...(held.inventory ? { inventory: held.inventory } : {}),
        flagSets: {
            ...(tracked.has('finds') ? { [FF7_MARKS_SET]: [...raw.banks] } : {}),
            ...(tracked.has('learned') ? { [FF7_LEARNED_SET]: learnedOf(raw) } : {}),
        },
        objectives: {},
        flags: {
            /* the pack draws a slot for a thing held only while this is so */
            bagRead: held.inventory !== undefined,
            inBattle: isBattle(raw.mode),
            onWorldMap,
            inMinigame: isMinigame(raw.mode),
            nibelGuardBeaten: isMarked('nibelGuardBeaten'),
            planeGone: isMarked('planeGone'),
            paradeOver: isMarked('paradeOver'),
            captainHeard: isMarked('captainHeard'),
            ...(tracked.has('gameOver')
                ? { gameOver: raw.mode === FF7_MODE.field && raw.asked === FF7_ASKED.gameOver }
                : {}),
        },
        counters: { ...countersOf(raw, tracked), ...held.counters },
    }));
}

/** The source for a set of builds: with none, it supports none and nothing attaches. */
export const ff7SourceFor = (builds: readonly Ff7Build[]): GamePlugin => ({
    gameId: FF7_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'stats', 'objectives', 'chat_chips'],
    supportedBuildIds: new Map(builds.map(b => [b.id, { region: `Final Fantasy VII (US Disc ${b.disc})` }])),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readFf7Raw(memory);
            return raw ? ff7State(raw, Date.now()) : null;
        },
        close: () => undefined,
    }),
});

export const ff7Source: GamePlugin = ff7SourceFor(FF7_BUILDS);
