import { describe, expect, it } from 'vitest';
import { SOTN_STAGE_OVERLAY_ADDR } from './addresses.js';
import { LIST_AT, stageOverlay } from './layout.fixtures.js';
import { readSotnLayoutEntities, readSotnRoomHeaders } from './layout.js';

describe('SOTN-19: the entities a stage places, read from its layouts', () => {
    it("lists the rooms its header gives, passages too", () => {
        expect(readSotnRoomHeaders(stageOverlay(), 'TST').map(r => [r.left, r.top, r.right, r.bottom, r.tilesetId, r.objLayoutId])).toEqual([
            [2, 3, 3, 3, 1, 1],
            [4, 3, 4, 3, 0xff, 0],
            [5, 3, 5, 3, 2, 0xff],
        ]);
    });

    it("places each entity at its room's corner plus its own pixels, its id without the top bits", () => {
        const buf = stageOverlay({
            entries: [
                { px: 44, py: 172, entityId: 0x24, params: 0 },
                { px: 300, py: 8, entityId: 0x2d | 0x4000, params: 1 },
            ],
        });
        expect(readSotnLayoutEntities(buf, 'TST')).toEqual([
            { roomIndex: 0, entityId: 0x24, params: 0, castleX: 2 * 256 + 44, castleY: 3 * 256 + 172 },
            { roomIndex: 0, entityId: 0x2d, params: 1, castleX: 2 * 256 + 300, castleY: 3 * 256 + 8 },
        ]);
    });

    it("reads Castle Center's table where the US build keeps it, its header having none", () => {
        /* the made-up table isn't at 0x1EC, so CEN's read must land somewhere other than 0x200 */
        const buf = stageOverlay({ header: false, entries: [{ px: 1, py: 2, entityId: 0x16, params: 0 }] });
        expect(() => readSotnLayoutEntities(buf, 'TST')).toThrow('TST: no layout table');
        const cen = new Uint8Array(buf);
        /* its rooms' layout is the table's second entry */
        new DataView(cen.buffer).setUint32(0x1ec + 4, SOTN_STAGE_OVERLAY_ADDR + LIST_AT, true);
        expect(readSotnLayoutEntities(cen, 'CEN')).toEqual([
            { roomIndex: 0, entityId: 0x16, params: 0, castleX: 513, castleY: 770 },
        ]);
    });

    it('fails a layout without its start marker, or one running past the file', () => {
        expect(() => readSotnLayoutEntities(stageOverlay({ marker: 0 }), 'TST')).toThrow("doesn't start with its marker");
        expect(() => readSotnLayoutEntities(stageOverlay({ end: false }), 'TST')).toThrow("runs past the overlay's end");
    });
});
