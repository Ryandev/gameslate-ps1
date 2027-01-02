import { isValidAssetOutput, type AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import plugin from '../assets.js';
import { peekPsxBuildId, type PsxDisc } from '../psx-iso.js';
import { FF7_BUILDS, type Ff7Build } from './addresses.js';
import { buildFf7Part, Ff7Discs, ff7ExtractorFor, ff7Parts } from './assets.js';
import { discImage } from './disc.fixtures.js';
import { fightsFile, madeEnemy, sceneOf } from './enemies.fixtures.js';
import { letters, madeDisc, packLzs, scriptBytes, triggerBytes } from './field.fixtures.js';
import { FF7_FIELDS } from './field-file.js';
import { MADE_FIGURE } from './figures.fixtures.js';
import { PICTURE_FILES } from './icons.fixtures.js';
import { FF7_STEP_GOALS } from './step-goals.js';
import { enterRow, MADE_TEXTURES, meshBytes, worldMapBytes, worldPicturesBytes, worldScriptsBytes, worldTableBytes } from './world.fixtures.js';

type Disc = Pick<PsxDisc, 'findFile' | 'listDir' | 'readRange'>;

/** `disc` with more files, each by its path; LBAs far past the made disc's own. */
function withFiles(disc: Disc, more: Record<string, Uint8Array>): Disc {
    const entries = Object.entries(more).map(([path, bytes], i) => ({ path, bytes, name: path.replace(/^.*\//, ''), lba: 9000 + i, size: bytes.length, isDirectory: false }));
    const folders = [...new Set([...entries.map(e => e.path.split('/')[0] ?? ''), 'FIELD'])];
    return {
        findFile: path => entries.find(e => e.path === path) ?? disc.findFile(path),
        listDir: path => (path === '' ? folders.map(name => ({ name, lba: 1, size: 0, isDirectory: true })) : [...disc.listDir(path), ...entries.filter(e => e.path.startsWith(`${path}/`))]),
        readRange: (lba, length) => entries.find(e => e.lba === lba)?.bytes.subarray(0, length) ?? disc.readRange(lba, length),
    };
}
const sea = { texture: MADE_TEXTURES.sea, walk: 3 };
/** The other ways in that steps of the guide go to: a World Map without one stops the build. */
const STEPS_INTO = Object.values(FF7_STEP_GOALS).flatMap(g => ('into' in g && g.into !== 335 ? [g.into] : []));
const world = worldMapBytes(() => meshBytes(sea));
const FILES = { ...PICTURE_FILES, 'WORLD/WM0.MAP': world, 'WORLD/WM0.TXZ': worldPicturesBytes(), 'WORLD/WM0.EV': worldScriptsBytes([{ mesh: 0, script: 4, orders: enterRow(1) }, ...STEPS_INTO.map((_, i) => ({ mesh: i + 1, script: 4, orders: enterRow(i + 2) }))]), 'WORLD/FIELD.TBL': worldTableBytes([335, ...STEPS_INTO]), 'BATTLE/SCENE.BIN': fightsFile([[sceneOf([madeEnemy('MP', 1)])]]), 'ENEMY1/ENEMY001.LZS': packLzs(MADE_FIGURE) };
const discs = (...all: readonly Disc[]): Ff7Discs => new Ff7Discs(all);
const only = (outputs: readonly AssetOutput[], kind: AssetOutput['kind']): AssetOutput => {
    const [found, more] = outputs.filter(o => o.kind === kind);
    if (!found || more) throw new Error(`not one ${kind}`);
    return found;
};

describe('Final Fantasy VII: the parts', () => {
    it('FF7-01: are in the plugin only once a disc is pinned', () => {
        const isIn = plugin.extractors.has('final-fantasy-vii');
        expect(isIn).toBe(FF7_BUILDS.length > 0);
        expect(ff7ExtractorFor(FF7_BUILDS).listAssets([], 'files')).toEqual({ assets: [], notes: ['No Final Fantasy VII disc found: choose the .bin or .iso files of your US discs.'] });
        expect(() => ff7ExtractorFor(FF7_BUILDS).buildAsset('world-map', [])).toThrow(/no Final Fantasy VII disc/);
    });

    it('come outlines first, each field alone and naming its place', () => {
        const parts = ff7Parts([4, 9]);
        expect(parts.map(p => p.id)).toEqual(['world-map', 'field-4', 'field-9', 'icons', 'enemies', 'picture-world-map', 'picture-field-4', 'picture-field-9', ...Array.from({ length: 16 }, (_, i) => `enemy-pictures-${i}`)]);
        expect(parts.filter(p => p.id.endsWith('field-9')).map(p => p.locations)).toEqual([['field-9'], ['field-9']]);
        expect(new Set(parts.map(p => p.label)).size).toBe(parts.length);
    });

    it('each give outputs the app takes', { timeout: 180_000 }, () => {
        const made = discs(withFiles(madeDisc(7), FILES));
        for (const { id } of ff7Parts(made.fields.keys())) {
            const outputs = buildFf7Part(id, made);
            /* there is one enemy, so the later shares of the pictures have nobody */
            if (!/^enemy-pictures-[1-9]/.test(id)) expect(outputs.length, id).toBeGreaterThan(0);
            expect(outputs.filter(o => !isValidAssetOutput(o)).map(o => o.kind), id).toEqual([]);
        }
        expect(() => buildFf7Part('field-x', made)).toThrow(/unknown/);
        expect(() => buildFf7Part('field-8', made)).toThrow(/no field 8/);
    });

    it('FF7-04: gives a field’s picture and outline one id, and the same place twice', () => {
        const made = discs(madeDisc(7));
        const [map, picture] = [buildFf7Part('field-7', made), buildFf7Part('picture-field-7', made)];
        expect(only(map, 'floorplan')).toMatchObject({ id: 'field-7' });
        expect(only(picture, 'image')).toMatchObject({ id: 'field-7', purpose: 'map' });
        expect(only(picture, 'location')).toEqual(only(map, 'location'));
    });

    it('FF7-07: names a place, and the door to it, as the game’s menu does', () => {
        const triggers = triggerBytes([{ slot: 3, line: [0, 200, 40, 100, 200, 40], toField: 112 }]);
        const here = madeDisc(7, { triggers });
        const there = madeDisc(112, { script: scriptBytes([0x43, 0], [letters('Other Town')]) });
        const doorOf = (made: Ff7Discs): unknown => {
            const place = only(buildFf7Part('field-7', made), 'location');
            if (place.kind !== 'location') throw new Error('no place');
            expect(place.location.name).toBe('Made Up Town');
            return place.location.map?.layers[0]?.landmarks.find(p => p.kind === 'exit');
        };
        expect(doorOf(discs(here, there))).toMatchObject({ label: 'To Other Town', area: 'field-112' });
        /* one that is on no disc, and one whose scripts can't be read, keep the number */
        expect(doorOf(discs(here))).toMatchObject({ label: 'To Field 112' });
        const broken = discs(here, madeDisc(112, { script: new Uint8Array(8) }));
        expect(doorOf(broken)).toMatchObject({ label: 'To Field 112' });
        expect(() => buildFf7Part('field-112', broken)).toThrow(/take 8 bytes/);
    });

    it('takes a field two discs have from the first of them', () => {
        const first = madeDisc(7, { script: scriptBytes([0x43, 0], [letters('First')]) });
        const second = madeDisc(7, { script: scriptBytes([0x43, 0], [letters('Second')]) });
        const place = only(buildFf7Part('field-7', discs(first, second)), 'location');
        expect(place.kind === 'location' && place.location.name).toBe('First');
        expect([...discs(madeDisc(FF7_FIELDS - 1), first).fields.keys()]).toEqual([7, FF7_FIELDS - 1]);
    });

    it('FF7-31: names a town on the World Map as its own place is named, on the outline and the picture', { timeout: 180_000 }, () => {
        const made = discs(withFiles(madeDisc(335), FILES));
        for (const part of ['world-map', 'picture-world-map']) {
            const place = only(buildFf7Part(part, made), 'location');
            expect(place.kind === 'location' && place.location.map?.layers[0]?.placeNames?.filter(n => n.area === 'field-335'), part).toEqual([{ label: 'Made Up Town', world: [4096, 0, -4096], area: 'field-335' }]);
        }
    });

    it('says which file is missing', () => {
        expect(() => buildFf7Part('world-map', discs(withFiles(madeDisc(7), {})))).toThrow(/no WM0.MAP/);
    });

    describe('from whole discs', () => {
        const [one, two] = [discImage('one.bin', 'SCUS_941.63', 7), discImage('two.bin', 'SCUS_941.64', 9)];
        const buildOf = (file: typeof one, disc: 1 | 2): Ff7Build => ({ id: peekPsxBuildId(file) ?? '', disc, sha1s: [] });
        const builds = [buildOf(one, 1), buildOf(two, 2)];

        it('builds from the discs that are pinned, whatever order they come in', () => {
            const extractor = ff7ExtractorFor(builds);
            const { assets, notes } = extractor.listAssets([two, one], 'files');
            expect(assets.map(a => a.id)).toEqual(ff7Parts([7, 9]).map(p => p.id));
            expect(notes).toEqual([]);
            expect(only(extractor.buildAsset('field-9', [two, one]), 'floorplan')).toMatchObject({ id: 'field-9' });
        });

        it('takes a field on two discs from the lower one, whatever order they come in', () => {
            const same = discImage('two.bin', 'SCUS_941.64', 7, { script: scriptBytes([0x43, 0], [letters('Second')]) });
            const place = only(ff7ExtractorFor([buildOf(one, 1), buildOf(same, 2)]).buildAsset('field-7', [same, one]), 'location');
            expect(place.kind === 'location' && place.location.name).toBe('Made Up Town');
        });

        it('builds what the disc that is there holds, and looks again when another comes', () => {
            const extractor = ff7ExtractorFor(builds);
            expect(extractor.listAssets([one], 'files')).toEqual({ assets: ff7Parts([7]), notes: [] });
            expect(() => extractor.buildAsset('field-9', [one])).toThrow(/no field 9/);
            expect(extractor.buildAsset('field-9', [one, two])).not.toEqual([]);
        });

        it('FF7-01: builds nothing from a disc that isn’t pinned, and says so', () => {
            expect(ff7ExtractorFor([]).listAssets([one], 'files')).toEqual({ assets: [], notes: [`one.bin is Final Fantasy VII ${builds[0]?.id}, which isn’t supported.`] });
        });
    });
});
