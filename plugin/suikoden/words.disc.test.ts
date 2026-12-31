import { describe, expect, it } from 'vitest';
import { ROM, openRom, suikodenLetters, wholeGame } from './disc.fixtures.js';
import { suikodenAreaPath, SuikodenDisc, suikodenWorldPath } from './disc.js';
import { SUIKODEN_HOW_TO } from './how-to.js';
import { SUIKODEN_PLACES, SUIKODEN_WORLDS } from './places.js';
import { SUIKODEN_RECRUITS } from './recruits.js';
import { readSuikodenEvents } from './script.js';
import { SUIKODEN_STARS_SET } from './stars.js';
import { SUIKODEN_STORY } from './story.js';
import { treasuresOf } from './ways.js';

/* What the texts name, held to this release's own words: a guide can use another's. */
const bytesOf = (path: string): Uint8Array => {
    const disc = openRom();
    const file = disc.findFile(path);
    return file ? disc.readRange(file.lba, file.size) : new Uint8Array();
};
/** A duel's own words are in a file of its own. */
const DUEL = 'DATA/12_IKKI/SHU_KWA.BIN';
const spaced = (text: string): string => text.replace(/[^A-Za-z]+/g, ' ');
const plain = (text: string): string => spaced(text).toLowerCase();

interface Name {
    readonly name: string;
    /** The first word of a sentence has a capital too, so it may be none of the name. */
    readonly isFirst: boolean;
}
/** Each run of words with a capital, whole. */
function namesIn(text: string): Name[] {
    return [...text.matchAll(/[A-Z][\w’'-]*(?: (?:of (?:the )?)?[A-Z][\w’'-]*)*/g)].map(({ 0: name, index }) => ({ name, isFirst: index === 0 || /[.:?!] $/.test(text.slice(0, index)) }));
}

/** Words with a capital that are the app's, or ordinary ones the game has no use for. */
const OURS: ReadonlySet<string> = new Set(['World Map', 'Heal', 'Fetch', 'Steer', 'Allies', 'Cancel', 'Pause', 'Tavern']);

const TEXTS = [
    ...SUIKODEN_STORY.flatMap(c => [c.title, ...c.steps.flatMap(s => [s.title, s.text])]),
    ...SUIKODEN_RECRUITS.flatMap(r => [r.spot, r.how]),
    ...(SUIKODEN_STARS_SET.entries ?? []).map(e => e.where ?? ''),
    ...SUIKODEN_PLACES.flatMap(p => Object.values(p.rooms ?? {})),
    ...SUIKODEN_HOW_TO.entries.flatMap(e => [...(e.notes ?? []), ...(e.rows ?? []).map(r => r.label)]),
];

interface Enemy {
    readonly name: string;
    readonly drops: readonly number[];
}
/** The enemies of a file: a name of 16 signs, then its numbers, three places in memory, the potch it gives and what it drops. */
function enemiesIn(bytes: Uint8Array): Enemy[] {
    const [NAME, POINTERS, DROPS, MEMORY] = [16, [43, 47, 51], [54, 56, 58], 0x80];
    const found: Enemy[] = [];
    for (let at = 0; at + 100 <= bytes.length; at += 4) {
        const name = bytes.subarray(at, at + NAME);
        const end = name.indexOf(0);
        if (end < 3 || name.subarray(end).some(b => b !== 0) || POINTERS.some(p => bytes[at + p] !== MEMORY)) continue;
        found.push({ name: suikodenLetters(name.subarray(0, end)).trim(), drops: DROPS.map(d => bytes[at + d] ?? 0).filter(item => item !== 0) });
    }
    return found;
}

describe('what Suikoden’s texts name, on the disc', () => {
    it.runIf(ROM)('SUIKO-15: is in the game’s own words, in this release', () => {
        const files = ['MAIN.EXE', DUEL, ...SUIKODEN_PLACES.flatMap(p => p.files).map(suikodenAreaPath), ...SUIKODEN_WORLDS.map(w => suikodenWorldPath(w.letter))];
        const asWritten = files.map(path => ` ${spaced(suikodenLetters(bytesOf(path)))} `).join('|');
        const words = asWritten.toLowerCase();
        const isSaid = ({ name, isFirst }: Name): boolean => {
            const all = plain(name).trim();
            /* a word the game writes small is an ordinary one, and no part of a name */
            const isOrdinary = isFirst && asWritten.includes(` ${all.split(' ')[0]} `);
            const parts = isOrdinary ? [all, all.replace(/^\S+ /, '')] : [all];
            return parts.flatMap(n => [n, n.replace(/ s$/, ''), n.replace(/s$/, ''), n.replace(/ies$/, 'y')]).some(n => words.includes(` ${n} `));
        };
        const inAll = (text: string): string[] => namesIn(text).filter(name => !isSaid(name) && !OURS.has(name.name)).map(n => n.name);
        expect(inAll('Give somebody a Fire Orb. Holly Masters drop it, and the Fire Crystal.')).toEqual(['Fire Orb', 'Holly Masters']);
        expect([...new Set(TEXTS.flatMap(inAll))]).toEqual([]);
    }, wholeGame);

    it.runIf(ROM)('SUIKO-15: is where the words say: what an enemy drops, and what lies in a chest', () => {
        const drops = (path: string, item: number): string[] => [...new Set(enemiesIn(bytesOf(path)).filter(e => e.drops.includes(item)).map(e => e.name))];
        expect({ urn: drops(suikodenWorldPath('D'), 154), opal: drops(suikodenAreaPath('VD5'), 155) }).toEqual({ urn: ['Holly Fairy'], opal: ['Nightmare'] });
        const disc = new SuikodenDisc(openRom());
        const lies = (file: string): number[] => {
            const area = disc.area(file);
            return area.screens().flatMap(s => treasuresOf(readSuikodenEvents(area, s.number))).flatMap(t => t.gifts).flatMap(g => ('item' in g ? [g.item] : []));
        };
        expect(lies('VE2')).toEqual(expect.arrayContaining([172, 173]));
        expect(lies('VG2')).toContain(171);
    }, wholeGame);
});
