import { guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../../psx-iso.js';
import { CONSTANTS } from '../decomp-addresses.js';
import { madeUpMap } from '../maps.fixtures.js';
import { madeUpDisc, MADE_UP_SHEETS, madeUpFiles, programBytes, timBytes, type Write } from '../sheets/sheets.fixtures.js';
import { openShWorld } from './block-sets.js';
import { madeUpBlock, madeUpPieces, room } from './world.fixtures.js';

/* the third letter stops at the nought, and what is after it isn't the name's */
const RECORD = 0x800a0000;
const NAMED: Write = [RECORD, [9, 9, 0x51, 0x52, 0, 0x53]];
const plain = (number: number, name: string, kind: number, contents: Uint8Array) => ({ number, folder: 2, name, kind, contents });
const disc = openPsxDisc(madeUpDisc([
    ...madeUpFiles(programBytes([...MADE_UP_SHEETS, NAMED])),
    plain(10, 'QR0102', 6, madeUpBlock(room(0, 0, 4, 4))),
    plain(11, 'QRFFFE', 6, madeUpBlock(room(0, 0, 8, 8))),
    plain(12, 'QRS0102', 6, madeUpBlock(room(0, 0, 9, 9))),
    plain(13, 'QR_GLB', 5, madeUpPieces({ materials: ['WALL'] })),
    plain(14, 'WALL', 0, timBytes(4, 8, 2, [0, 0x801f], () => 1)),
    { number: CONSTANTS.FILE_VIN_MAP0_S00_BIN + 3, folder: 9, name: 'MAP1_S00', kind: 2, contents: madeUpMap([], [], { record: RECORD }) },
]));
guardNotNull(disc, 'the made-up disc opens');

describe('the squares of Silent Hill’s maps', () => {
    it('SH1-27: finds a map’s squares by the name its own file leads to, and no other set’s', () => {
        const world = openShWorld(disc);
        const set = world.setOf(3);
        expect(set.name).toBe('QR');
        expect(set.squares).toEqual([{ x: 1, z: 2 }, { x: -1, z: -2 }]);
        expect(set.block({ x: -1, z: -2 }).edges[0]?.to).toEqual([8, 0]);
        expect(set.shared()?.materials).toEqual(['WALL']);
        expect(world.setOf(3)).toBe(set);
        expect(() => set.block({ x: 0, z: 0 })).toThrow('no square 0:0');
    });

    it('SH1-27: gives a picture by its name, and none for one the disc hasn’t', () => {
        const world = openShWorld(disc);
        expect(world.picture('WALL')?.length).toBeGreaterThan(0);
        expect(world.picture('NOWHERE')).toBeNull();
    });
});
