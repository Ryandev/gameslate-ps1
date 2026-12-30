import fs from 'node:fs';
import { evaluate, type GameState, type MapLandmark } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { describe, expect, it } from 'vitest';
import { ctExtractor } from './chrono-trigger/assets.js';
import { parseCtDiscMetadata } from './chrono-trigger/terrain.js';
import { ccExtractor, readLootNameTables } from './chrono-cross/assets.js';
import { openCcDiscFs } from './chrono-cross/disc-fs.js';
import { FF7_BUILDS } from './final-fantasy-vii/addresses.js';
import { Ff7Discs, ff7ExtractorFor } from './final-fantasy-vii/assets.js';
import { FF7_KERNEL_FILE, ff7NameLists, readFf7Kernel } from './final-fantasy-vii/kernel.js';
import { openPsxDisc, type PsxDisc } from './psx-iso.js';
import { isTakenPin } from './treasure-pins.js';
import { lomExtractor } from './legend-of-mana/assets.js';
import { readLomItemNames } from './legend-of-mana/skmap.js';
import { openXgDiscFs } from './xenogears/addresses.js';
import { xgExtractor } from './xenogears/assets.js';
import { readXgItemNameTables } from './xenogears/walkmesh.js';

/*
 * Every pin these games' maps are built with, held against the names in the disc's own item
 * table: none says what an unfound thing is, and the one that takes its place once found does.
 */
interface Game {
    readonly id: string;
    readonly files: readonly (string | undefined)[];
    readonly extractor: () => AssetExtractor;
    readonly itemNames: (disc: PsxDisc) => readonly string[];
    /** at least so many things on the disc */
    readonly atLeast: number;
    /** and so many names, over 200 unless said */
    readonly names?: number;
}
const env = process.env;
const GAMES: readonly Game[] = [
    { id: 'CT-19', files: [env['CT_ROM']], extractor: ctExtractor, itemNames: d => parseCtDiscMetadata(d).itemNames, atLeast: 290 },
    {
        id: 'XG-15',
        files: [env['XG_CD1_ROM'], env['XG_CD2_ROM']],
        extractor: xgExtractor,
        itemNames: d => Object.values<readonly string[]>({ ...readXgItemNameTables(openXgDiscFs(d)) }).flat(),
        atLeast: 230,
    },
    {
        id: 'CC-15',
        files: [env['CC_CD1_ROM'], env['CC_CD2_ROM']],
        extractor: ccExtractor,
        itemNames: d => {
            const { equipAndMats, elements, keyItems } = readLootNameTables(d, openCcDiscFs(d));
            return [equipAndMats, elements, keyItems].flat();
        },
        atLeast: 260,
    },
    { id: 'LOM-24', files: [env['LOM_ROM']], extractor: lomExtractor, itemNames: readLomItemNames, atLeast: 160, names: 180 },
    {
        id: 'FF7-18',
        files: [env['FF7_CD1_ROM']],
        extractor: () => ff7ExtractorFor(FF7_BUILDS),
        itemNames: d => Object.values(ff7NameLists(readFf7Kernel(new Ff7Discs([d]).file(FF7_KERNEL_FILE)))).flatMap(list => list.map(({ name }) => name)),
        atLeast: 260,
    },
];

const inputOf = (fd: number) => ({
    name: 'disc.bin',
    size: fs.fstatSync(fd).size,
    read(offset: number, length: number) {
        const bytes = new Uint8Array(length);
        return bytes.subarray(0, fs.readSync(fd, bytes, 0, length, offset));
    },
});

/* every flag set reads as all clear, or all set */
const stateOf = (byte: number): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId: 'place',
    position: null,
    objectives: {},
    flags: {},
    flagSets: new Proxy({}, { get: () => new Array<number>(0x500).fill(byte) }),
});

describe.each(GAMES)('CT-19, XG-15, CC-15, FF7-18, LOM-24: what a treasure holds, on the disc: $id', ({ files, extractor, itemNames, atLeast, names: atLeastNames = 200 }) => {
    it.runIf(files.every(f => f))(
        'no pin of an unfound thing names an item, and a found one still says what it held',
        () => {
            const fds = files.map(f => fs.openSync(f ?? '', 'r'));
            try {
                const inputs = fds.map(inputOf);
                const names = new Set(
                    inputs.flatMap(input => {
                        const disc = openPsxDisc(input);
                        if (!disc) throw new Error('not a PlayStation disc');
                        return itemNames(disc);
                    }).filter(name => name.trim() !== ''),
                );
                expect(names.size).toBeGreaterThan(atLeastNames);
                const built = extractor();
                const pins: MapLandmark[] = built
                    .listAssets(inputs, 'folder')
                    .assets.filter(a => !a.id.startsWith('picture-') && !a.id.includes('icons'))
                    .flatMap(a => built.buildAsset(a.id, inputs))
                    .flatMap(out => (out.kind === 'location' ? (out.location.map?.layers ?? []) : []))
                    .flatMap(layer => layer.landmarks);
                const byId = new Map<string, MapLandmark>(pins.map(p => [p.id, p]));

                const nameAnItem = (p: MapLandmark) =>
                    [...names].some(name => ` ${p.label.replace(/[^\w']+/g, ' ')} `.includes(` ${name.replace(/[^\w']+/g, ' ').trim()} `));
                const unfound = pins.filter(p => !isTakenPin(p));
                /* places and Memory Cubes, which hold nothing, share their names with an item or two */
                const isPlace = (p: MapLandmark) => p.kind === 'exit' || p.label === 'Memory Cube (Save Point)';
                expect(unfound.filter(p => !isPlace(p) && nameAnItem(p)).map(p => p.label)).toEqual([]);

                const treasures = unfound.filter(p => p.contextRevealWhen ?? p.links?.some(l => l.label === 'What it holds'));
                expect(treasures.length).toBeGreaterThanOrEqual(atLeast);
                const [clear, set] = [stateOf(0), stateOf(0xff)];
                let named = 0;
                for (const pin of treasures) {
                    if (pin.contextRevealWhen) expect(evaluate(pin.contextRevealWhen, clear), pin.id).not.toBe('met');
                    if (!pin.collectedBy) continue;
                    const taken = byId.get(`${pin.id}_taken`);
                    if (!taken?.revealWhen || !taken.hiddenWhen) throw new Error(`${pin.id} says nothing once taken`);
                    expect(evaluate(taken.revealWhen, clear), pin.id).toBe('unmet');
                    expect(evaluate(taken.hiddenWhen, clear), pin.id).toBe('met');
                    expect(evaluate(taken.revealWhen, set), pin.id).toBe('met');
                    if (!pin.links) expect(pin.context, pin.id).toBe(`Holds ${taken.label.slice(pin.label.length + 2)}.`);
                    if (nameAnItem(taken)) named++;
                }
                expect(named).toBeGreaterThan(treasures.length / 2);
            } finally {
                for (const fd of fds) fs.closeSync(fd);
            }
        },
        /* not a budget: it builds every map of the five games */
        600_000,
    );
});
