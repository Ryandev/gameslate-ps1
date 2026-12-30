import fs from 'node:fs';
import { ActorNotesFileSchema, CollectibleEntrySchema, type AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { FF9_BUILDS } from './addresses.js';
import { FF9_FOLDER, FF9_PART, firstOf, openFf9Archive, readFf9Place, type Ff9File } from './archive.js';
import { buildFf9Part, Ff9Discs, ff9DiscsOf, ff9Parts } from './assets.js';
import { ff9BuriedPin } from './buried.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { FF9_FOES_ASSET } from './foe-notes.js';
import { FF9_ELEMENTS } from './foes.js';
import { ff9Finds } from './finds.js';
import { FF9_GEAR_ASSET } from './gear.js';
import { FF9_ICONS_ASSET } from './icons.js';
import { FF9_KEY_ITEM_NAMES, FF9_PEOPLE } from './names.js';
import { FF9_WORLD_ID, ff9WayInPinId } from './places.js';
import { FF9_ORDER, readFf9Script } from './script.js';
import { FF9_CHOCOGRAPHS } from './side-quests.js';
import { FF9_STEPS } from './steps.js';
import { ff9WaysIn } from './world-places.js';
import { FF9_WORLDS } from './world-times.js';

/*
 * Every place of a player's own discs through the readers. Expectations come from the disc itself: that each file
 * reads to its end, and that what one part of a field says fits what another does.
 */
const DISCS = [process.env.FF9_CD1_ROM, process.env.FF9_CD2_ROM, process.env.FF9_CD3_ROM, process.env.FF9_CD4_ROM].flatMap((path, i) => (path === undefined ? [] : [{ number: i + 1, path }]));
const SWEEP_MS = 900_000;
const MOST_OF_THEM = 0.8;

function openDisc(path: string): PsxDisc {
    const fd = fs.openSync(path, 'r');
    const disc = openPsxDisc({
        name: 'disc.bin', size: fs.fstatSync(fd).size,
        read: (offset, length) => {
            const bytes = new Uint8Array(length);
            fs.readSync(fd, bytes, 0, length, offset);
            return bytes;
        },
    });
    if (!disc) throw new Error('not a PlayStation disc');
    return disc;
}

describe.each(DISCS)('Final Fantasy IX: a real disc $number', ({ number, path }) => {
    const disc = openDisc(path);

    it('FF9-01: is a build we know, by its boot program', () => {
        expect(FF9_BUILDS.find(b => b.id === disc.buildId)?.disc).toBe(number);
    });

    it('FF9-04, FF9-06, FF9-07: reads every field to its end, most say where they are, and what lies about is on the picture', { timeout: SWEEP_MS }, () => {
        const discs = new Ff9Discs([openFf9Archive(disc)]);
        const failed: string[] = [];
        const outputs: AssetOutput[] = [];
        for (const { id } of ff9Parts(discs.fields.keys(), discs.worlds).filter(p => p.id.startsWith('field-') || p.id.startsWith(FF9_WORLD_ID)))
            try {
                outputs.push(...buildFf9Part(id, discs));
            } catch (e) {
                /* collected, so one run names every field that doesn't fit; the list must be empty */
                failed.push(`${id}: ${String(e)}`);
            }
        expect(failed).toEqual([]);
        const places = outputs.flatMap(o => (o.kind === 'location' ? [o.location] : []));
        /* every way into a place on this disc's World Map is one the disc has a name for */
        const worlds = outputs.flatMap(o => (o.kind === 'location' && o.id.startsWith(FF9_WORLD_ID) ? [o.location] : []));
        expect(worlds).toHaveLength(number === 4 ? 1 : 2);
        for (const { map } of worlds) expect(map?.layers[0]?.landmarks.filter(l => l.kind === 'exit').length).toBeGreaterThan(20);
        for (const { map } of worlds) expect(map?.layers[0]?.landmarks.filter(l => l.category === PIN_CATEGORIES.buried).map(l => l.id)).toEqual(FF9_CHOCOGRAPHS.map((_, n) => ff9BuriedPin(n + 1)));
        /* FF9-25: each step's way in is on the World Map of that point of the story */
        for (const { id, from, to } of FF9_WORLDS.filter(w => w.id.endsWith('-last') === (number === 4))) {
            const ways = outputs.flatMap(o => (o.kind === 'location' && o.id === id ? (o.location.map?.layers[0]?.landmarks ?? []) : [])).map(l => l.id);
            expect(FF9_STEPS.filter(s => s.way !== undefined && s.until > from && s.until <= to && !ways.includes(ff9WayInPinId(s.way))).map(s => s.id), id).toEqual([]);
        }
        const named = places.filter(p => !/^Field \d+$/.test(p.name));
        const pins = places.flatMap(p => p.map?.layers[0]?.landmarks ?? []);
        const items = pins.filter(p => p.category === 'items');
        expect(named.length / places.length).toBeGreaterThan(MOST_OF_THEM);
        /* each thing has the game's own name once it is taken */
        expect(items.length).toBeGreaterThan(0);
        expect(items.filter(p => p.id.endsWith('_taken') && !p.label.startsWith('Item: ')).map(p => p.id)).toEqual([]);
    });
});

const KEY_ITEMS_FROM = 256;
/** Where the old man who wants coffee lives. */
const SHACK = 457;
/* Coins stay open in Missions to the end; the coffees don't, for the man who wants them lives where no way goes any more. */
describe.skipIf(DISCS.length < 4)('Final Fantasy IX: what the last disc still lets one do', () => {
    it('FF9-15: every coin lies in a field that the last World Map has a way to, and the shack on the mountain is in none', { timeout: SWEEP_MS }, () => {
        const archive = openFf9Archive(openDisc(DISCS[3]?.path ?? ''));
        const scriptOf = (file: Ff9File) => readFf9Script(firstOf(readFf9Place(archive.read(file)), FF9_PART.script));
        const fields = new Map(archive.filesIn(FF9_FOLDER.fields).filter(f => f.sectors > 0).map(f => [f.id, f]));
        const LAST = 11_100;
        const ways = archive.filesIn(FF9_FOLDER.worlds).filter(f => f.sectors > 0).flatMap(f => ff9WaysIn(scriptOf(f), LAST));
        const reached = new Set(ways.map(w => w.field));
        const given = new Set<string>();
        /* a set takes what is added while it is gone through */
        for (const field of reached) {
            const file = fields.get(field);
            if (!file) continue;
            const script = scriptOf(file);
            const orders = script.things.flatMap(t => t.parts.flatMap(p => p.orders));
            for (const [to] of orders.filter(o => o.order === FF9_ORDER.goToField).map(o => o.given)) if (to != null) reached.add(to);
            for (const [thing] of orders.filter(o => o.order === FF9_ORDER.giveItem).map(o => o.given)) if (thing != null) given.add(FF9_KEY_ITEM_NAMES[thing - KEY_ITEMS_FROM] ?? '');
            for (const { gift } of ff9Finds(script)) if (gift.kind === 'key') given.add(FF9_KEY_ITEM_NAMES[gift.amount] ?? '');
        }
        const first = FF9_KEY_ITEM_NAMES.indexOf('Aries');
        const coins = FF9_KEY_ITEM_NAMES.slice(first, first + 13);
        expect(coins.at(-1)).toBe('Ophiuchus');
        expect(coins.filter(name => !given.has(name))).toEqual([]);
        expect([reached.has(SHACK), fields.has(SHACK)]).toEqual([false, false]);
    });
});

/** `story = n`, as the scripts write it. */
const setsStory = (n: number): Buffer => Buffer.from([0xdc, 0x00, 0x7d, n & 0xff, n >> 8, 0x2c]);
describe.skipIf(DISCS.length < 4)('Final Fantasy IX: the four discs together', () => {
    it('FF9-13: some script sets the story to each number that ends a step', { timeout: SWEEP_MS }, () => {
        const left = new Set(FF9_STEPS.map(s => s.until));
        for (const { path } of DISCS) {
            const archive = openFf9Archive(openDisc(path));
            for (const folder of [FF9_FOLDER.fields, FF9_FOLDER.worlds])
                for (const file of archive.filesIn(folder)) {
                    const bytes = Buffer.from(archive.read(file));
                    for (const n of left) if (bytes.includes(setsStory(n))) left.delete(n);
                }
        }
        expect([...left]).toEqual([]);
    });
});
describe.skipIf(DISCS.length < 4)('FF9-17, FF9-18, FF9-21: the four discs’ enemies and gear', () => {
    const discs = ff9DiscsOf(DISCS.map(d => openDisc(d.path)));
    const jsonOf = (id: string): unknown => {
        const [built] = buildFf9Part(id, discs);
        return built?.kind === 'notes' ? JSON.parse(built.json) : null;
    };
    it('names every enemy the steps speak of, and is held back no longer than its fight', { timeout: SWEEP_MS }, () => {
        const { actors } = ActorNotesFileSchema.parse(jsonOf(FF9_FOES_ASSET));
        const drawn = new Set(Array.from({ length: 12 }, (_, i) => buildFf9Part(`foe-pictures-${i}`, discs)).flat().flatMap(o => (o.kind === 'image' ? [o.id] : [])));
        expect(Object.values(actors).filter(a => a.picture === undefined || !drawn.has(a.picture)).map(a => a.name)).toEqual([]);
        const listed = Object.values(actors).map(a => (a.name ?? '').split(',')[0]);
        expect(listed.length).toBeGreaterThan(100);
        const spoken = FF9_STEPS.flatMap(s => (s.fight ? s.fight.name.replaceAll('No. ', '').split(/, | and /) : []));
        expect(spoken.filter(name => !listed.includes(name))).toEqual([]);
        /* what a tip says it is weak to is what the disc says of one of that name */
        const wrong = FF9_STEPS.flatMap(({ fight }) => {
            const said = /[Ii]s weak to ([^.:]*)/.exec(fight?.tip ?? '')?.[1];
            const [name = ''] = fight?.name.replaceAll('No. ', '').split(/, | and /).slice(fight.tip.startsWith('The beast') ? 1 : 0) ?? [];
            const weak = Object.values(actors).filter(a => (a.name ?? '').split(',')[0] === name).flatMap(a => a.weakTo ?? []);
            const elements = FF9_ELEMENTS.filter(e => said?.split(',')[0] !== undefined && new RegExp(`\\b${e}\\b`, 'i').test(said.replace(/, and (wind|water|fire|ice|earth|thunder) .*$/, '')));
            return elements.filter(e => !weak.includes(e)).map(e => `${name}: ${e}`);
        });
        expect(wrong).toEqual([]);
    });
    it('gives everybody gear, and most of it teaches something', { timeout: SWEEP_MS }, () => {
        const list = CollectibleEntrySchema.array().parse(Object(jsonOf(FF9_GEAR_ASSET)).gear);
        const drawn = new Set(buildFf9Part(FF9_ICONS_ASSET, discs).flatMap(o => (o.kind === 'image' ? [o.id] : [])));
        expect(list.filter(e => e.icon === undefined || !drawn.has(e.icon)).map(e => e.name)).toEqual([]);
        expect(FF9_PEOPLE.filter(who => !list.some(e => e.needs?.some(n => n[0] === who)))).toEqual([]);
        expect(list.filter(e => e.reward).length / list.length).toBeGreaterThan(MOST_OF_THEM);
        expect(list.filter(e => JSON.stringify(e).includes('Ability ') && /Ability \d/.test(JSON.stringify(e)))).toEqual([]);
    });
});
describe.skipIf(DISCS.length > 0)('Final Fantasy IX: a real disc', () => {
    it.skip('needs FF9_CD1_ROM to FF9_CD4_ROM (.env.local.example)', () => undefined);
});
