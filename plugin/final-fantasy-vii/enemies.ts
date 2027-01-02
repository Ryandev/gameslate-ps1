import { guardNotNull, type ActorFacts, type ActorNotesFile, type AssetOutput } from '@mabelguide/sdk';
import { FF7_ENEMY, FF7_SCENE } from './addresses.js';
import { FF7_ELEMENTS, ff7EnemyKey } from './enemy-names.js';
import { ff7EnemyMet, ff7EnemyOrder, type Ff7EnemyMet } from './enemy-places.js';
import { ff7EnemyTip, ff7EnemyWon } from './enemy-tips.js';
import { gunzip } from './gunzip.js';
import { readFf7Text } from './text.js';
import { FF7_ITEMS } from './things.js';

/*
 * What the game's own record says of each kind of enemy, for the card of one on the Map: read off the
 * player's disc, never committed. The fights' file is blocks of packed scenes, each with up to three kinds.
 */
export const FF7_ENEMIES_ASSET = 'enemies';
export const FF7_ENEMY_NOTES_FILE = `notes/${FF7_ENEMIES_ASSET}.json`;
export const FF7_FIGHTS_FILE = 'SCENE.BIN';

const BLOCK_BYTES = 0x2000;
const SCENES_IN_BLOCK = 16;
const NO_SCENE = 0xffffffff;

export interface Ff7EnemyRecord {
    readonly name: string;
    readonly level: number;
    readonly hp: number;
    /** The number of its shape on the disc. */
    readonly model: number;
    /** An element or a state beside how it counts for this enemy. */
    readonly affinities: readonly { readonly what: number; readonly how: number }[];
    /** The things it leaves behind, has to steal, or becomes, by the game's numbers. */
    readonly drops: readonly number[];
    readonly steals: readonly number[];
    readonly morphs: readonly number[];
}

/** One of the three kinds a scene has room for. The numbers of their shapes stand at its start. */
function recordAt(scene: Uint8Array, kind: number): Ff7EnemyRecord | null {
    const at = FF7_SCENE.enemies + kind * FF7_ENEMY.bytes;
    const view = new DataView(scene.buffer, scene.byteOffset + at, FF7_ENEMY.bytes);
    const name = readFf7Text(scene.subarray(at, at + FF7_ENEMY.nameBytes));
    if (!name) return null;
    const affinities = Array.from({ length: FF7_ENEMY.affinityCount }, (_, i) => ({
        what: view.getUint8(FF7_ENEMY.affinities + i),
        how: view.getUint8(FF7_ENEMY.affinityKinds + i),
    }));
    const carried = Array.from({ length: FF7_ENEMY.carriedCount }, (_, i) => ({
        thing: view.getUint16(FF7_ENEMY.carried + 2 * i, true),
        isStolen: (view.getUint8(FF7_ENEMY.carriedChances + i) & FF7_ENEMY.stolen) !== 0,
    })).filter(({ thing }) => thing !== FF7_ENEMY.nothing);
    const morph = view.getUint16(FF7_ENEMY.morph, true);
    return {
        name,
        level: view.getUint8(FF7_ENEMY.level),
        hp: view.getUint32(FF7_ENEMY.hp, true),
        model: new DataView(scene.buffer, scene.byteOffset).getUint16(FF7_SCENE.models + 2 * kind, true),
        affinities,
        drops: carried.filter(c => !c.isStolen).map(c => c.thing),
        steals: carried.filter(c => c.isStolen).map(c => c.thing),
        morphs: morph === FF7_ENEMY.nothing ? [] : [morph],
    };
}

/** Each scene of the file, unpacked, in its order: a fight's number is four times its scene's, and which of the scene's four line-ups. */
export function readFf7Scenes(file: Uint8Array): Uint8Array[] {
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    const scenes: Uint8Array[] = [];
    for (let block = 0; block + BLOCK_BYTES <= file.length; block += BLOCK_BYTES) {
        for (let i = 0; i < SCENES_IN_BLOCK; i++) {
            const word = view.getUint32(block + 4 * i, true);
            if (word === NO_SCENE) break;
            scenes.push(gunzip(file.subarray(block + 4 * word, block + BLOCK_BYTES)));
        }
    }
    return scenes;
}

/** Every kind of enemy in every fight of the disc. One that is in several fights comes as often. */
export const readFf7Enemies = (file: Uint8Array): Ff7EnemyRecord[] =>
    readFf7Scenes(file).flatMap(scene => Array.from({ length: FF7_ENEMY.kinds }, (_, kind) => recordAt(scene, kind) ?? []).flat());

const elements = ({ affinities }: Ff7EnemyRecord, how: number): string[] =>
    FF7_ELEMENTS.filter((_, what) => affinities.some(a => a.what === what && a.how === how));

const LINES = { resists: FF7_ENEMY.half, immuneTo: FF7_ENEMY.none, absorbs: FF7_ENEMY.absorbs } as const;
const LINE_KEYS = ['resists', 'immuneTo', 'absorbs'] as const;

const thingId = (thing: number): string => `item_${thing}`;
const NAMES = new Map(FF7_ITEMS.map(({ id, label }) => [id, label]));
/** A number the game has no thing for would be a wrong reading, and a player's build stops there rather than name another. */
function thingName(thing: number): string {
    const name = NAMES.get(thingId(thing));
    guardNotNull(name, `an enemy carries ${thing}, which is no thing of the game`);
    return name;
}

const CARRIED_LINES = [['steals', 'To steal'], ['morphs', 'By Morph']] as const;

/** What each of these records carries alike, each thing once. */
function carriedBy(same: readonly Ff7EnemyRecord[], how: 'drops' | 'steals' | 'morphs'): number[] {
    return [...new Set(same[0]?.[how])].filter(thing => same.every(record => record[how].includes(thing)));
}

/** The one shape on the disc with nothing in it to draw: an eye that is part of a greater enemy. */
const UNDRAWN = 15;

/** The cards, by name and level. Where two records share both, a card says only what holds for each. */
export function ff7EnemyNotes(records: readonly Ff7EnemyRecord[], metAt: (name: string, level: number) => Partial<Ff7EnemyMet> | null = ff7EnemyMet): ActorNotesFile {
    const byKey = new Map<string, Ff7EnemyRecord[]>();
    for (const record of records) {
        const key = ff7EnemyKey(record.name, record.level);
        byKey.set(key, [...(byKey.get(key) ?? []), record]);
    }
    const actors: Record<string, ActorFacts> = {};
    const order = ([, [first]]: readonly [string, readonly Ff7EnemyRecord[]]): number => (first ? ff7EnemyOrder(first.name, first.level) : 0);
    const inOrder = [...byKey].sort((a, b) => order(a) - order(b) || (a[1][0]?.level ?? 0) - (b[1][0]?.level ?? 0));
    for (const [key, same] of inOrder) {
        const [first] = same;
        if (!first) continue;
        /* a few of the disc's records are met nowhere, some of them left over from the Japanese game */
        const met = metAt(first.name, first.level);
        if (met === null) continue;
        const carried = CARRIED_LINES.flatMap(([how, label]) => {
            const things = carriedBy(same, how).map(thingName);
            return things.length === 0 ? [] : [{ label, value: things.join(', ') }];
        });
        const weakTo = elements(first, FF7_ENEMY.weak).filter(word => same.every(record => elements(record, FF7_ENEMY.weak).includes(word)));
        const none = same.every(record => elements(record, FF7_ENEMY.weak).length === 0) ? [{ label: 'Weak to', value: 'No element' }] : [];
        const tip = ff7EnemyTip(first.name, first.level);
        const won = ff7EnemyWon(first.name, first.level);
        const seen = won === undefined || met.seenWhen === undefined ? {} : { seenWhen: { all: [met.seenWhen, won] } };
        const facts: ActorFacts = { name: first.name, ...(first.model === UNDRAWN ? {} : { picture: key }), ...met, ...seen, ...(tip === undefined ? {} : { tip }), stats: [{ label: 'Level', value: String(first.level) }, ...none, ...carried] };
        if (weakTo.length > 0) facts.weakTo = weakTo;
        const drops = carriedBy(same, 'drops').map(thing => ({ item: thingName(thing), itemId: thingId(thing) }));
        if (drops.length > 0) facts.drops = drops;
        for (const line of LINE_KEYS) {
            const words = elements(first, LINES[line]).filter(word => same.every(record => elements(record, LINES[line]).includes(word)));
            if (words.length > 0) facts[line] = words;
        }
        if (same.every(record => record.hp === first.hp)) facts.hp = first.hp;
        actors[key] = facts;
    }
    return { actors };
}

export const ff7EnemyCards = (file: Uint8Array): AssetOutput[] => [
    { kind: 'notes', id: FF7_ENEMIES_ASSET, json: JSON.stringify(ff7EnemyNotes(readFf7Enemies(file))) },
];
