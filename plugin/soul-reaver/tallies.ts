import type { SrEvidenceGroup } from './evidence.js';
import { SR_GATES, SR_GLYPHS, SR_POWERS } from './marks.js';
import { srLevelNumber } from './places.js';
import type { SrRaw } from './raw.js';
import { SR_UPGRADES } from './upgrades.js';

/** How many of each list he has: what Inventory shows before the list is opened. */
export function srTallies({ abilities, found, lit }: Pick<SrRaw, 'abilities' | 'found' | 'lit'>, tracked: ReadonlySet<SrEvidenceGroup>): Record<string, number> {
    const held = (bits: readonly { bit: number }[]): number => bits.filter(({ bit }) => (abilities >>> bit) & 1).length;
    const taken = SR_UPGRADES.filter(({ kind, number }) => kind === 'glyph' && ((found[number >> 3] ?? 0) >> (number & 7)) & 1).length;
    return {
        ...(tracked.has('abilities') ? { powers: held(SR_POWERS), glyphs: held(SR_GLYPHS) } : {}),
        ...(tracked.has('found') ? { glyphUpgrades: taken } : {}),
        ...(tracked.has('been') ? { gatesLit: SR_GATES.filter(({ level }) => lit.includes(srLevelNumber(level))).length } : {}),
    };
}
