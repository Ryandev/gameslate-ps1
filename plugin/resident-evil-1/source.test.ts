import { GameStateSchema, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { readsThatDontAbort } from '../fake-psx.js';
import { re3AreaFlag, re3BeenFlag, re3HaveFlag, re3HereFlag, re3RoomNumber, re3ShownFlag } from '../resident-evil-3/places.js';
import { RE1_BEEN, RE1_BUILD, RE1_PLAYER, RE1_RAM, RE1_STATUS, RE1_SYSTEM, RE1_TITLE_STEPS } from './addresses.js';
import { HERE, LIFE, seedRe1Console, type Re1Console } from './console.fixtures.js';
import { RE1_ALL_GROUPS, RE1_EVIDENCE_GROUPS, RE1_TRACKED, type Re1EvidenceGroup } from './evidence.js';
import { readRe1Raw } from './raw.js';
import { RE1_AREAS } from './rooms-named.js';
import { re1Condition, RE1_MENUS_ID, re1Phase, re1Source, re1State } from './source.js';

const decode = (memory: Re1Console['memory'], tracked: ReadonlySet<Re1EvidenceGroup> = RE1_ALL_GROUPS): GameState | null => {
    const raw = readRe1Raw(memory);
    return raw && re1State(raw, 1, tracked);
};
/** The state, which must be there: a row on a field of a null state would pass for the wrong reason. */
const wholeState = (psx: Re1Console, tracked?: ReadonlySet<Re1EvidenceGroup>): GameState => {
    const state = decode(psx.memory, tracked);
    if (!state) throw new Error('no state');
    GameStateSchema.parse(state);
    return state;
};
const bitsOf = (state: GameState, set: string): number[] =>
    (state.flagSets?.[set] ?? []).flatMap((byte, i) => Array.from({ length: 8 }, (_, bit) => bit).filter(bit => (byte >> bit) & 1).map(bit => i * 8 + bit));

describe('Resident Evil: reading the console', () => {
    it('RE1-10: reads the one build, and refuses another', () => {
        expect([...re1Source.supportedBuildIds.keys()]).toEqual([RE1_BUILD]);
        expect(() => readRe1Raw({ ...seedRe1Console().memory, buildId: 'SLUS-00747.00000000' })).toThrow('not a build');
    });

    it('RE1-10: a read that fails gives no state, whichever it is', () => {
        const { reads, survivors } = readsThatDontAbort(seedRe1Console().memory, memory => decode(memory));
        expect(survivors).toEqual([]);
        expect([...reads].sort()).toEqual(Object.values(RE1_RAM).sort());
    });

    it('RE1-10: a picture that passes during every try gives no state', () => {
        const { memory, writeU32 } = seedRe1Console();
        let frame = 0;
        const moving = { ...memory, read: (address: bigint, n: number) => {
            if (Number(address) === RE1_RAM.frames) writeU32(RE1_RAM.frames, frame++);
            return memory.read(address, n);
        } };
        expect(readRe1Raw(moving)).toBeNull();
        expect(frame).toBeGreaterThan(2);
    });

    it('RE1-11: tells a player only what a run has shown', () => {
        expect(RE1_EVIDENCE_GROUPS.filter(g => !RE1_TRACKED.has(g))).toEqual([]);
        const told = re1Source.createSession(seedRe1Console().memory)?.poll();
        expect(told?.position).toEqual({ x: 10, y: 0, z: 20, headingDeg: 180, roomId: re3RoomNumber(HERE.sheet, HERE.place) });
        expect(told?.flags).toMatchObject({ fine: true, bagRead: true });
        expect(told?.flags).toMatchObject({ poisoned: false });
        expect(Object.keys(told?.flagSets ?? {}).sort()).toEqual(['doors-unlocked', 'picked-up', 'story-marks']);
        expect(decode(seedRe1Console().memory, new Set())).toBeNull();
    });

    it.each(RE1_EVIDENCE_GROUPS.filter(g => g !== 'place' && g !== 'maps'))('RE1-11: without %s its own values are left out, and nothing else', group => {
        const psx = seedRe1Console();
        const less = wholeState(psx, new Set(RE1_EVIDENCE_GROUPS.filter(g => g !== group)));
        const keysOf = ({ position, inventory, flags, flagSets, counters }: GameState): string[] => [
            ...(position ? ['position'] : []), ...(inventory ? ['inventory'] : []), ...(flags.bagRead ? ['bagRead'] : []),
            ...Object.keys(flags).map(f => (/^(room|area)_/.test(f) ? 'rooms' : f.startsWith('have_') ? 'have' : f)).filter(f => f !== 'bagRead'), ...Object.keys(flagSets ?? {}), ...Object.keys(counters ?? {}).map(c => (c.startsWith('box-') ? 'box' : 'counts')),
        ];
        const left = new Set(keysOf(less));
        const own = { position: ['position'], condition: ['caution', 'danger', 'fine', 'poisoned'], ill: ['poisoned'], bag: ['bagRead', 'counts', 'have', 'inventory'], box: ['box', 'have'], explored: ['rooms'], doors: ['doors-unlocked'], pickups: ['picked-up'], story: ['story-marks'], gameOver: ['gameOver'] };
        expect([...new Set(keysOf(wholeState(psx)))].filter(k => !left.has(k)).sort()).toEqual(own[group]);
    });
});

describe('Resident Evil: what the player is doing', () => {
    const row = (more: Partial<Parameters<typeof re1Phase>[0]>) => re1Phase({ system: 0, status: 0, isTitle: false, isInUse: true, life: LIFE.now, most: LIFE.most, ...more });
    it.each([
        ['play', {}, 'in_stage'],
        ['nobody there yet', { isInUse: false }, 'title'],
        ['nobody with any health yet', { most: 0 }, 'title'],
        ['the title, with the last game’s values beside it', { isTitle: true }, 'title'],
        ['the title’s demo', { status: RE1_STATUS.demo }, 'title'],
        ['a door', { system: RE1_SYSTEM.door }, 'loading'],
        ['the status screen', { system: 0x8000 }, 'paused'],
        ['the item box', { system: 0x1000 }, 'paused'],
        ['a screen over a picture that isn’t shown', { system: RE1_SYSTEM.dark | 0x8000 }, 'paused'],
        ['the list of saves at a typewriter, which the system’s word says nothing of', { status: RE1_STATUS.saving }, 'paused'],
        ['a game that begins, or a save that is read', { system: RE1_SYSTEM.dark }, 'loading'],
        ['the health run out', { life: -1 }, 'cutscene'],
        ['the end of a game', { system: RE1_SYSTEM.ended }, 'cutscene'],
        ['hardly any health', { life: 0 }, 'in_stage'],
    ] as const)('RE1-12: %s', (_what, more, phase) => {
        expect(row(more)).toBe(phase);
    });

    it('RE1-12: tells nothing of the last game on the title, and nothing of a room the game has not', () => {
        const psx = seedRe1Console();
        /* the game leaves the last game's values standing: only the title's own program is there instead of the room */
        for (const [offset, step] of RE1_TITLE_STEPS) psx.writeU32(RE1_RAM.titleProgram + offset, step);
        expect(decode(psx.memory)).toEqual({ phase: 'title', provenance: { source: 'ram', asOf: 1 }, locationId: RE1_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: {} });
        /* and a room which happens to have one of the two there isn't the title */
        for (const [offset, step] of RE1_TITLE_STEPS) {
            const other = seedRe1Console();
            other.writeU32(RE1_RAM.titleProgram + offset, step);
            expect(wholeState(other).phase).toBe('in_stage');
        }
        for (const [stage, room] of [[7, 0], [0, 0x20], [4, 0x18]] as const) {
            const other = seedRe1Console();
            other.setRoom(stage, room);
            expect(decode(other.memory), `${stage} ${room}`).toBeNull();
        }
    });
});

describe('Resident Evil: health', () => {
    it.each([
        [140, 140, 0, 'fine'], [106, 140, 0, 'fine'], [105, 140, 0, 'fine'], [71, 140, 0, 'fine'], [70, 140, 0, 'caution'], [36, 140, 0, 'caution'], [35, 140, 0, 'danger'], [0, 140, 0, 'danger'],
        [96, 96, 0, 'fine'], [49, 96, 0, 'fine'], [48, 96, 0, 'caution'], [24, 96, 0, 'danger'], [96, 96, 2, 'poison'], [96, 96, 0x20, 'poison'], [96, 96, 0xdd, 'fine'],
    ] as const)('RE1-13: %i of %i with marks %i is %s', (life, most, condition, word) => {
        expect(re1Condition({ life, most, condition })).toBe(word);
    });

    it('RE1-13: gives no word for a mark whose word hasn’t been seen, nor for the dead', () => {
        const psx = seedRe1Console();
        expect(wholeState(psx).flags).toMatchObject({ fine: true, caution: false, danger: false, poisoned: false, gameOver: false });
        psx.player(RE1_PLAYER.condition, 1, 2);
        expect(wholeState(psx).flags).toMatchObject({ fine: false, poisoned: true });
        expect(wholeState(psx, new Set(RE1_EVIDENCE_GROUPS.filter(g => g !== 'ill'))).flags).toMatchObject({ fine: false, caution: false, danger: false });
        psx.player(RE1_PLAYER.life, 2, -1);
        expect(wholeState(psx).flags).toMatchObject({ fine: false, poisoned: false, gameOver: true });
    });
});

describe('Resident Evil: what is carried', () => {
    it('RE1-14: the bag, the box, and of every thing whether it is had', () => {
        const state = wholeState(seedRe1Console());
        expect(state.inventory).toEqual(['beretta', 'clip', 'lockpick', 'first-aid-spray']);
        expect(state.counters).toEqual({ beretta: 15, clip: 42, lockpick: 1, 'first-aid-spray': 1, 'box-green-herb': 1, 'box-ink-ribbon': 3 });
        expect(Object.entries(state.flags).filter(([id, on]) => on && id.startsWith('have_')).map(([id]) => id).sort()).toEqual(['beretta', 'clip', 'first-aid-spray', 'green-herb', 'ink-ribbon', 'lockpick'].map(re3HaveFlag));
    });

    it('RE1-14: Jill has eight squares, and past the sixth of Chris is the bag of somebody else', () => {
        const psx = seedRe1Console();
        psx.setSlot('bag', 6, 3, 7);
        psx.setSlot('bag', 7, 52, 0);
        expect(wholeState(psx).inventory).toEqual(['beretta', 'clip', 'lockpick', 'first-aid-spray', 'shotgun', 'armor-key']);
        for (const who of [0, 4]) {
            psx.player(RE1_PLAYER.who, 1, who);
            expect(wholeState(psx).inventory, String(who)).toEqual(['beretta', 'clip', 'lockpick', 'first-aid-spray']);
        }
    });

    it('RE1-14: a key the game has no number for is one, and an empty gun is told as empty', () => {
        const psx = seedRe1Console();
        psx.setSlot('box', 1, 52, 0);
        psx.setSlot('box', 2, 3, 0);
        expect(wholeState(psx).counters).toMatchObject({ 'box-armor-key': 1, 'box-shotgun': 0 });
    });

    it('RE1-14: tells nothing of a bag that isn’t either of theirs', () => {
        const psx = seedRe1Console();
        psx.player(RE1_PLAYER.who, 1, 3);
        const state = wholeState(psx);
        expect(state.flags.bagRead).toBe(false);
        expect(state.inventory).toBeUndefined();
        expect(Object.keys(state.counters ?? {}).every(id => id.startsWith('box-'))).toBe(true);
    });
});

describe('Resident Evil: the marks', () => {
    it('RE1-15: a thing is taken once the game’s mark of it is gone, but for the two the player puts down', () => {
        const psx = seedRe1Console();
        expect(bitsOf(wholeState(psx), 'picked-up')).toEqual([2, 255]);
        psx.mark('left', 40, false);
        expect(bitsOf(wholeState(psx), 'picked-up')).toEqual([2, 40, 255]);
    });

    it('RE1-15: the locks and the story by the scripts’ own numbers', () => {
        const state = wholeState(seedRe1Console());
        expect([bitsOf(state, 'doors-unlocked'), bitsOf(state, 'story-marks')]).toEqual([[6, 63], [4, 127]]);
    });

    const shownIn = (psx: Re1Console): string[] => Object.entries(wholeState(psx).flags).filter(([id, on]) => on && /^room_\d+_\d+$/.test(id)).map(([id]) => id);
    it('RE1-16: a room comes up once been in, the one the player is in at once, and a floor whole with its map', () => {
        const psx = seedRe1Console();
        /* mark 0x25 is the sixth room of the second part, where the player is too */
        expect(shownIn(psx)).toEqual([re3ShownFlag(0, 0), re3ShownFlag(1, 5)]);
        const { flags } = wholeState(psx);
        expect([flags[re3BeenFlag(0, 0)], flags[re3HereFlag(0, 0)], flags[re3HereFlag(1, 5)]]).toEqual([true, false, true]);
        expect(RE1_AREAS.filter(area => flags[re3AreaFlag(area)])).toEqual(['mansion']);
        /* the third map is the courtyard's: its lower floor and the place on no map stay out */
        psx.mark('been', RE1_BEEN.maps + 2);
        expect(shownIn(psx).filter(id => id.startsWith('room_2_'))).toEqual([0, 1, 2, 4, 5].map(place => re3ShownFlag(2, place)));
        expect(wholeState(psx).flags[re3BeenFlag(2, 0)]).toBe(false);
    });

    it('RE1-16: the room of the return is the same room, and the spot is told within it', () => {
        const { position, locationId } = wholeState(seedRe1Console());
        expect(locationId).toBe('mansion');
        expect(position).toEqual({ x: 10, y: 0, z: 20, headingDeg: 180, roomId: re3RoomNumber(HERE.sheet, HERE.place) });
        const psx = seedRe1Console();
        psx.setSystem(RE1_SYSTEM.door);
        expect(wholeState(psx).position).toBeNull();
    });

    it.each([[0, 0, 'chris'], [1, 0, 'jill'], [5, 0, 'jill'], [3, 0, 'chris'], [0, RE1_STATUS.arrange, 'chris-arrange'], [1, RE1_STATUS.arrange, 'jill-arrange']])('RE1-17: who %i with status %i is the story %s', (who, status, variant) => {
        const psx = seedRe1Console();
        psx.player(RE1_PLAYER.who, 1, who);
        psx.setStatus(status);
        expect(wholeState(psx).variant).toBe(variant);
    });
});
