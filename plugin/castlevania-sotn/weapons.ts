import { guard, guardNotNull, type Condition, type ReferenceEntry, type ReferenceRow, type ReferenceSection } from '@mabelguide/sdk';
import { SOTN_BAG_ITEMS, SOTN_TWO_HANDED } from './equipment.js';
import { inSecondCastle, SOTN_KEY_GEAR } from './items.js';
import { equipOwned } from './shop.js';
import { SECOND_CASTLE_OPEN } from './story.js';

/*
 * Ref's Weapons (SOTN-85, SOTN-86): what each weapon, shield and thrown item does, in our own
 * words. Facts, not code, from sotn-decomp (AGPL-3.0): which def names a move, the motion each of
 * its two move fields waits for, and what a weapon's own overlay does once it's out. No number and
 * no element: those are the game's table, read on the player's PC. `weapons.test.ts` holds every
 * motion, MP cost and pair to the player's disc.
 */

export const SOTN_WEAPONS_SECTION_ID = 'weapons';

/** what a piece is, from its def's `itemCategory` and whether a use spends it */
export type SotnWeaponKind = 'light' | 'sword' | 'two_hands' | 'fist' | 'club' | 'flying' | 'shield' | 'thrown';

const KIND_LINE: Record<SotnWeaponKind, string> = {
    light: 'A light blade for one hand.',
    sword: 'A sword for one hand.',
    two_hands: 'Takes both hands.',
    fist: 'Worn on the fist. Takes one hand.',
    club: 'A club or rod for one hand.',
    flying: 'Takes one hand, and leaves it to strike.',
    shield: 'Hold its button to raise it.',
    thrown: 'Each use spends one.',
};
/** the order the grid runs in */
const KINDS: readonly SotnWeaponKind[] = ['light', 'sword', 'two_hands', 'fist', 'club', 'flying', 'shield', 'thrown'];

const LIGHT: ReadonlySet<number> = new Set([18, 19, 20, 22, 23, 28, 109, 114, 136]);
const FISTS: ReadonlySet<number> = new Set([85, 97, 102, 120, 137]);
const CLUBS: ReadonlySet<number> = new Set([4, 128, 129, 130, 131, 132]);
const FLYING: ReadonlySet<number> = new Set([119, 133, 143]);

/** forward's quarter circle, on the ground (`specialMove`) */
const ROLL = '↓ ↘ → + attack';
/** back, then forward (`unk17`) */
const BACK_FORWARD = '← → + attack';
const BOTH = 'Square + Circle';
export const SOTN_MOTIONS = { roll: ROLL, backForward: BACK_FORWARD, both: BOTH } as const;

interface SotnWeaponMove {
    readonly how: string;
    readonly does: string;
    readonly costsMp?: true;
}
interface SotnWeaponNotes {
    /** what it does with a plain press, or by being held */
    readonly note?: string;
    readonly moves?: readonly SotnWeaponMove[];
}

const roll = (does: string, costsMp?: true): SotnWeaponMove => ({ how: ROLL, does, ...(costsMp ? { costsMp } : {}) });
const backForward = (does: string, costsMp?: true): SotnWeaponMove => ({
    how: BACK_FORWARD,
    does,
    ...(costsMp ? { costsMp } : {}),
});

const LUNGE = 'He lunges, and the cut flies on a little ahead of the blade.';
const DASH_CUT = 'He darts ahead, cuts, and is back where he stood.';
const STABS = 'A burst of quick stabs, all on the same spot.';
const FLURRY = 'He stands still and throws punch after punch.';
const FLIES_BACK = 'It flies out ahead, then comes back to him.';
const TURNS_BACK = 'It flies out ahead, then turns back the way it came.';
const WHOLE_SCREEN = 'Hits every enemy on the screen at once.';
const RAISED_HURTS = 'Raised, it hurts what it touches.';
const KEEPS_WALKING = 'It doesn’t stop him: strike while walking or jumping.';
const LUCKY_SET = 'Luck goes up while the sword, shield and mail of this name are all worn together.';

/** by the item's index in `g_EquipDefs`; one with nothing of its own isn't listed */
export const SOTN_WEAPON_NOTES: ReadonlyMap<number, SotnWeaponNotes> = new Map<number, SotnWeaponNotes>([
    [4, {
        note: 'With a shield held too it hits harder and guards better.',
        moves: [
            { how: BOTH, does: 'With a shield held too, calls up that shield’s own spell. The shield’s card says what it does.', costsMp: true },
            backForward('Leaves a small star hanging in the air for a few seconds. It doesn’t hurt enemies, but it can stop a shot as a shield does.'),
        ],
    }],
    [9, { note: 'Catching some attacks on it gives a heart.' }],
    [7, { note: 'When it catches something it throws off a spark, and for a moment nothing can hurt him.' }],
    [10, { note: RAISED_HURTS }],
    [13, { note: `${RAISED_HURTS} While it’s equipped he can’t be turned to stone.` }],
    [15, { note: 'While it’s equipped fire can’t hurt him.' }],
    [17, { moves: [roll('Calls a warrior up out of the ground to fight for him. Now and then a whole troop comes.', true)] }],
    [18, { moves: [backForward('A different, harder thrust.')] }],
    [20, { moves: [{ how: 'attack, attack', does: 'A second press before the first cut is over follows it with a lighter one.' }] }],
    [21, { note: 'Each press strikes twice.' }],
    [22, { moves: [roll(STABS)] }],
    [23, { moves: [roll(STABS)] }],
    [24, { note: 'It lands on heads or tails. Tails brings lightning down on the coin. Heads fills the screen with light that draws life out of the enemies for him.' }],
    [26, { note: 'Now and then a swing fails and he flinches instead.' }],
    [28, { moves: [roll('Throws it spinning ahead, and it comes back. Until it does he only has his fist.')] }],
    [71, { note: WHOLE_SCREEN }],
    [72, { note: WHOLE_SCREEN }],
    [73, { note: WHOLE_SCREEN }],
    [74, { note: WHOLE_SCREEN }],
    [81, { note: TURNS_BACK }],
    [82, { note: 'Flies in an arc, dropping as it goes.' }],
    [95, { note: 'Each thrust carries him forward a step.' }],
    [98, { moves: [backForward(LUNGE, true)] }],
    [100, { moves: [roll('A harder cut from where he stands.')] }],
    [101, { moves: [backForward(LUNGE, true)] }],
    [102, { moves: [roll(FLURRY)] }],
    [103, { moves: [backForward(LUNGE, true)] }],
    [107, { moves: [backForward(LUNGE, true)] }],
    [109, {
        note: 'When an enemy it finishes drops something, it’s a gem.',
        moves: [roll('The cut shakes loose a coin or two to pick up, and now and then more.', true)],
    }],
    [111, { moves: [roll('Flames circle the raised blade, then the cut comes down burning.', true)] }],
    [112, { moves: [roll('Lightning strikes the raised blade, then runs along the cut.', true)] }],
    [113, { moves: [roll('Cold bursts out around the raised blade before the cut.', true)] }],
    [114, { note: 'Most enemies it hits stand still for about a second.' }],
    [115, { moves: [roll('Light bursts around the raised blade before the cut.', true)] }],
    [117, { moves: [roll('Flames spread out around him before the cut.', true)] }],
    [119, {
        note: `${FLIES_BACK} ${KEEPS_WALKING}`,
        moves: [{ how: BOTH, does: 'With one in each hand, the pair circle up, then sweep right across the screen.', costsMp: true }],
    }],
    [120, { moves: [backForward(FLURRY), roll('Throws a ball of fire.')] }],
    [121, { note: 'It hits twice as hard while a spell has enemies’ blood healing him.', moves: [roll('A harder cut, and for a moment enemies’ blood heals him.')] }],
    [122, { note: 'Each hit draws out a soul, which flies to him and gives a little HP.' }],
    [123, { moves: [roll('He darts ahead, cuts there and back, and ends where he stood.', true)] }],
    [124, { moves: [{ how: BOTH, does: 'With a shield held too, calls up that shield’s own spell. The shield’s card says what it does.', costsMp: true }] }],
    [125, { note: 'It gets stronger with every hour on the save’s clock.' }],
    [126, { note: 'It gets stronger with the level of the familiar it’s named after.' }],
    [130, { moves: [backForward('A different, harder swing.')] }],
    [131, { moves: [backForward('A different, harder swing.')] }],
    [132, { moves: [roll('Lets loose spinning blades that drift back, then fly ahead.', true)] }],
    [133, { note: `${FLIES_BACK} Two can be out at once. ${KEEPS_WALKING}` }],
    [134, { note: TURNS_BACK }],
    [135, { note: 'Bounces where it lands, then rolls.' }],
    [136, { note: `An upward cut. ${KEEPS_WALKING}` }],
    [137, { note: `An upward blow. ${KEEPS_WALKING}` }],
    [139, { moves: [backForward('A harder cut from where he stands.'), roll(DASH_CUT)] }],
    [140, { moves: [roll(DASH_CUT)] }],
    [141, { note: 'The blood it draws heals him, and the more it drinks the harder it hits, for good. While his attack with it is still low, a swing now and then fails and he flinches.' }],
    [143, { note: `${FLIES_BACK} ${KEEPS_WALKING}` }],
    [163, { note: KEEPS_WALKING }],
    [164, { note: KEEPS_WALKING }],
    [165, { note: KEEPS_WALKING }],
    [167, { note: LUCKY_SET }],
    [168, { note: LUCKY_SET }],
]);

const ABOUT_A_MINUTE = 'for about a minute';
/** what each shield's spell does, by the shield's index in `g_EquipDefs` */
export const SOTN_SHIELD_SPELLS: ReadonlyMap<number, string> = new Map([
    [5, `Defence goes up ${ABOUT_A_MINUTE}.`],
    [6, `Attack goes up ${ABOUT_A_MINUTE}.`],
    [7, 'Two great swords fly about the screen, cutting what they touch.'],
    [8, 'An axe lord charges ahead until he hits an enemy or a wall.'],
    [9, `Fire and lightning hurt less ${ABOUT_A_MINUTE}.`],
    [10, 'The ground shakes, and rocks rise up the screen through anything in their way.'],
    [11, `Dark attacks hurt less ${ABOUT_A_MINUTE}.`],
    [12, `Intelligence goes up ${ABOUT_A_MINUTE}.`],
    [13, 'Beams of light bend towards the enemies.'],
    [14, 'A great beam reaches to the edge of the screen.'],
    [15, 'Dragons of fire curl out across the screen.'],
    [16, 'For a while the raised shield hurts what it touches, and each touch gives HP and a heart and keeps him from harm a moment. MP runs down until it ends.'],
    [167, 'Nothing at all, but it still takes the MP.'],
]);

/** what wakes a shield's spell from the other hand, best known first (`comboMain`) */
export const SOTN_SHIELD_PARTNERS = [
    { tableIndex: 4, label: 'Shield Rod' },
    { tableIndex: 124, label: 'Mablung Sword' },
] as const;

export interface SotnWeapon {
    readonly tableIndex: number;
    readonly label: string;
    readonly iconId: string;
    readonly kind: SotnWeaponKind;
}

function kindOf(tableIndex: number, group: string): SotnWeaponKind {
    if (group === 'shield' || group === 'thrown') return group;
    if (SOTN_TWO_HANDED.has(tableIndex)) return 'two_hands';
    if (LIGHT.has(tableIndex)) return 'light';
    if (FISTS.has(tableIndex)) return 'fist';
    if (CLUBS.has(tableIndex)) return 'club';
    return FLYING.has(tableIndex) ? 'flying' : 'sword';
}

const ALUCARD_SHIELD = 16;
const WEAPON_GROUPS: ReadonlySet<string> = new Set(['weapon', 'shield', 'thrown']);

/** every hand item that isn't eaten or drunk, the key gear's among them, in the grid's order */
export const SOTN_WEAPONS: readonly SotnWeapon[] = [
    ...SOTN_KEY_GEAR.filter(g => g.kind === 'hand').map(g => ({
        ...g,
        group: g.tableIndex === ALUCARD_SHIELD ? 'shield' : 'weapon',
    })),
    ...SOTN_BAG_ITEMS.filter(b => b.kind === 'hand' && WEAPON_GROUPS.has(b.group)),
]
    .map(({ tableIndex, label, iconId, group }) => ({ tableIndex, label, iconId, kind: kindOf(tableIndex, group) }))
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.tableIndex - b.tableIndex);

/** a save is read: the title screen and an unread game have no level */
export const SOTN_SAVE_READ: Condition = { counter: 'level', gte: 1 };
/* a key piece's name waits as its own count's does (pack.ts); held, it's drawn all the same (`done`) */
const KEY_GEAR_REVEAL: ReadonlyMap<number, Condition> = new Map(
    SOTN_KEY_GEAR.filter(g => g.kind === 'hand').map(g => [
        g.tableIndex,
        inSecondCastle(g.locationId) ? SECOND_CASTLE_OPEN : { has: g.id },
    ]),
);

/* `equipHandCount`: held in a hand counts too */
const owned = (tableIndex: number): Condition => equipOwned(0, tableIndex);

const moveRow = (m: SotnWeaponMove) => ({ label: m.how, detail: m.costsMp ? `${m.does} Costs MP.` : m.does });

/** what a piece does, as its card says it in Ref and in Items (SOTN-140) */
export interface SotnPieceText {
    readonly summary: string;
    readonly notes?: string[];
    readonly rows?: ReferenceRow[];
}

function weaponText(w: SotnWeapon): SotnPieceText {
    const notes = SOTN_WEAPON_NOTES.get(w.tableIndex);
    const rows = [...(notes?.moves ?? []).map(moveRow), ...(w.kind === 'shield' ? shieldSpells(w) : [])];
    return {
        summary: KIND_LINE[w.kind],
        ...(notes?.note ? { notes: [notes.note] } : {}),
        ...(rows.length > 0 ? { rows } : {}),
    };
}

export function getWeaponText(tableIndex: number): SotnPieceText {
    const w = SOTN_WEAPONS.find(x => x.tableIndex === tableIndex);
    guardNotNull(w, `no weapon ${tableIndex}`);
    return weaponText(w);
}

function entry(w: SotnWeapon): ReferenceEntry {
    const held = owned(w.tableIndex);
    return {
        id: `weapon_${w.tableIndex}`,
        title: w.label,
        icon: w.iconId,
        ...weaponText(w),
        /* `when` keeps one he hasn't got off the grid at every spoiler level, so nothing says how
         * many there are; `revealWhen` keeps the names back while no save is read. Not `held`
         * there too: a name held back masks other text it stands in, and these names are common
         * words of the guide */
        when: held,
        done: held,
        revealWhen: KEY_GEAR_REVEAL.get(w.tableIndex) ?? SOTN_SAVE_READ,
    };
}

/*
 * A shield's card says its spell only once he owns something that wakes it, so the card doesn't
 * name a weapon he hasn't found: a row for each, of which one at most is drawn. Rows, not a card for
 * each case: where nothing is read every one of those cards would be drawn (SOTN-120).
 */
function shieldSpells(w: SotnWeapon): ReferenceRow[] {
    const does = SOTN_SHIELD_SPELLS.get(w.tableIndex);
    guardNotNull(does, `no spell for ${w.label}`);
    const partners = SOTN_SHIELD_PARTNERS.map(p => owned(p.tableIndex));
    return SOTN_SHIELD_PARTNERS.map((p, i) => ({
        ...moveRow({ how: BOTH, does: `With the ${p.label} in the other hand: ${does}`, costsMp: true }),
        revealWhen: { all: [owned(p.tableIndex), ...partners.slice(0, i).map(not => ({ not }))] },
    }));
}

export function sotnWeaponsSection(): ReferenceSection {
    const known = new Set(SOTN_WEAPONS.map(w => w.tableIndex));
    for (const id of [...SOTN_WEAPON_NOTES.keys(), ...SOTN_SHIELD_SPELLS.keys()])
        guard(known.has(id), () => `weapon notes for hand item ${id}, which isn't a weapon`);
    return {
        id: SOTN_WEAPONS_SECTION_ID,
        title: 'Weapons',
        intro: 'What you have now, and what each can do. Motions are for facing right: turn them round when you face left. The ones that start with ↓ need the ground, and with too little MP you get the plain attack.',
        /* the grid's own count would only ever be all of what's drawn */
        badge: '',
        /* four: at five a phone splits "Broadsword" */
        slots: { columns: 4 },
        entries: SOTN_WEAPONS.map(entry),
    };
}
