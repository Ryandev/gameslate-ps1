import { guardNotNull } from '@mabelguide/sdk';
import { bof4MapId, type Bof4MapKind } from './map-number.ts';

/*
 * The places of the game, each with the game's own files for it. A name is the one the game's World Map gives it; where
 * that has none, the place says which one it is near. A file is a map of the game's, by its kind (M a town, S inside, D
 * the wilds, E on the way) and number, and a section of it a room. Where the game has a place twice, as it is at one time
 * and at another, each is a place of its own, so that the later one's name stays back until it is come to.
 */
export const BOF4_GAME_ID = 'breath-of-fire-iv';
/** The title, with no game played. */
export const BOF4_MENUS_ID = 'menus';
/** Anywhere the Map has nothing for: a scene nobody walks in. */
export const BOF4_ELSEWHERE_ID = 'elsewhere';
export const BOF4_WORLD = { id: 'world-map', name: 'On the World Map', file: 'E005' } as const;

export interface Bof4Place {
    readonly id: string;
    readonly name: string;
    readonly files: readonly string[];
}
const place = (id: string, name: string, files: string): Bof4Place => ({ id, name, files: files.split(' ') });

/* in the order of the World Map's points, one part of the world after another */
export const BOF4_PLACES: readonly Bof4Place[] = [
    place('crash', 'Crash', 'E015 E016 E017'),
    place('cliff', 'Cliff', 'D020'),
    place('sarai', 'Sarai', 'M000 S001 S004'),
    place('valley', 'Valley', 'D028 D029 S009'),
    place('near-valley', 'Near Valley', 'D110'),
    place('fishspot-valley', 'FishSpot near Valley', 'E006'),
    place('chamba', 'Chamba', 'M003 S007 S008'),
    place('north-chamba', 'N.Chamba', 'D074 D012 D051 D042 D075 E004'),
    place('kurok', 'Kurok', 'D086'),
    place('dam', 'Dam', 'D000 D004 D005'),
    place('near-dam', 'Near Dam', 'D033'),
    place('kyria', 'Kyria', 'M001 S005 S006 D032 D008 D017 D009 D007'),
    place('woods', 'Woods', 'D019 D021 D006 D022 D023 D025'),

    place('synesta', 'Synesta', 'M002 S011 D069 D070 D071 M041 S046'),
    place('near-crash', 'Near Crash', 'D013'),
    place('wharf', 'Wharf', 'M007 S014'),
    place('near-wharf', 'Near Wharf', 'D144'),
    place('hideout', 'Hideout', 'D114'),
    place('fishspot-hideout', 'FishSpot near Hideout', 'E019'),
    place('kyoin', 'Kyoin', 'M012 D076 S049 D098 D099 D100 M035 M016'),
    place('shyde', 'Shyde', 'M033 M032 S034'),
    place('near-shyde', 'Near Shyde', 'E042'),

    place('west-gate', 'WestGate', 'M028 D095 D096 D097 M034 M011'),
    place('aqueduct', 'Aqueduct', 'D011'),
    place('astana', 'Astana', 'M010 M013 S021 S022 S023 S024 D015 D016 D106 D058 S032 S033'),
    place('astana-first', 'Astana (at first)', 'D138 D139'),
    place('astana-later', 'Astana (later)', 'E068 E069 E070'),

    place('ludia', 'Ludia', 'M022 M015 S038 S045 D119 D120 E029'),
    place('ludia-night', 'Ludia (at night)', 'M044 M045 S047 D141 D142 E040'),
    place('fishspot-ludia', 'FishSpot near Ludia', 'E000'),
    place('wychwood', 'Wychwood', 'D064 D065 D131'),

    place('worent', 'Worent', 'M006 S015 S016 S020'),
    place('plains', 'Plains', 'M047 E035 E044 E018 S030'),
    place('plains-night', 'Plains (at night)', 'M026 M038 M046'),
    place('faeries', 'Faerie village', 'E024 E025 E026 E027 E028 S041 S042'),
    place('camp', 'Camp near Plains', 'M042 E001 E002'),
    place('mt-glom', 'Mt. Glom', 'D087 D034 D036 D035 S013 D150'),
    place('shrine', 'Shrine', 'M043 D044 D047 D048'),
    place('ahm-fen', 'Ahm Fen', 'D045 D046 D049'),
    place('near-ahm-fen', 'Near Ahm Fen', 'E007 S055'),

    place('wyndia', 'Wyndia', 'M009 M008 S002 S017 S018 S019 S026 S027 S028 S039 D123 D124'),
    place('fishspot-kasq', 'FishSpot near Kasq Wds', 'E013'),
    place('pungtap', 'Pung\'tap', 'M023 D091 D083 D082 D092 M024'),
    place('kasq-woods', 'Kasq Wds', 'D062 D010 D063 D137 S048'),

    place('sonne', 'Sonne', 'M030 M052 S035 D147'),
    place('mt-yogy', 'Mt. Yogy', 'D105 D104'),
    place('near-mt-yogy', 'Near Mt. Yogy', 'D118'),
    place('highway', 'Highway', 'D148'),
    place('sanctum', 'Sanctum', 'D108 D090 D107'),
    place('soma', 'Soma', 'D101 D102 D125'),
    place('chedo', 'Chedo', 'M037 M050 M051 S043 D135'),
    place('castle', 'Castle', 'M049 M039'),
    place('castle-inside', 'Inside the Castle', 'M040 D153 D154 D158 D159 D160 D161 D162 D163 D164 D165 D167 D169 D173 D174 D175 S003'),
    place('castle-later', 'Castle (later)', 'D157 D166 D172 D002 D168 S000 D152'),

    place('hut', 'Hut', 'D115 D116 S040'),
    place('near-hut', 'Near Hut', 'S060'),
    place('fishspot-hut', 'FishSpot near Hut', 'E003'),
    place('kwanso', 'Kwanso', 'M036'),
    place('mukto', 'Mukto', 'D078 D126 D127 D003'),
    place('tomb', 'Tomb', 'D018 D117 D037 D038 D039 D040 D041 D043'),
    place('tomb-first', 'Tomb (at first)', 'D057 D014 D026'),
    place('near-tomb', 'Near Tomb', 'D030 D031 D060'),
    place('near-tomb-first', 'Near Tomb (at first)', 'D024 D027 D059'),
    place('fishspot-tomb', 'FishSpot near Tomb', 'E014'),
    place('pauk', 'Pauk', 'M018 S029'),
    place('near-pauk', 'Near Pauk', 'E067'),
    place('river', 'River', 'D072 D073 M021'),
    place('near-river', 'Near River', 'E039'),
    place('chiqua', 'Chiqua', 'M025'),
    place('fishspot-chiqua', 'FishSpot near Chiqua', 'E022'),

    place('shan-river', 'Shan Rvr', 'D052 D061'),
    place('koshka', 'Koshka', 'M029 S050'),
    place('en-jhou', 'En Jhou', 'M014 D053 D054 D055 D056'),

    place('saldine', 'Saldine', 'D145 D146 E041 E074 M053'),
    place('near-saldine', 'Near Saldine', 'E075'),
    place('pabpab', 'Pabpab', 'M005 S012 S010'),
    place('near-pabpab', 'Near Pabpab', 'D132 D133 D093'),
    place('jungle', 'Jungle', 'D079 D080 D081'),
    place('fishspot-jungle', 'FishSpot near Jungle', 'E021'),
    place('lyp', 'Lyp', 'M017'),
    place('near-lyp', 'Near Lyp', 'E048'),
    place('cove', 'Cove', 'D111 D112 D113'),
    place('fishspot-cove', 'FishSpot near Cove', 'E049'),
    place('aboard', 'Aboard ship', 'E031 S044'),
    place('at-sea', 'At sea', 'E033 S056'),

    place('shikk', 'Shikk', 'M027 S025 S031'),
    place('near-shikk', 'Near Shikk', 'E073'),
    place('checkpoint', 'Chkpoint', 'M031 S037'),
    place('near-checkpoint', 'Near Chkpoint', 'E038'),
    place('mt-giga', 'Mt. Giga', 'D050'),
    place('near-mt-giga', 'Near Mt. Giga', 'E050 E046'),
    place('fane', 'Fane', 'D170 D171'),

    place('ice-peak', 'Ice Peak', 'D088 D066 D089'),
    place('near-ice-peak', 'Near Ice Peak', 'D121'),
    place('chek', 'Chek', 'M020 S036'),
    place('chek-night', 'Chek (at night)', 'M048'),
    place('chek-later', 'Chek (later)', 'M054'),
    place('beyond-chek', 'Beyond Chek', 'D134 D140 D149 S054'),
    place('near-chek', 'Near Chek', 'D156'),
    place('empty-village', 'Abandoned village', 'D155'),
    place('empty-village-later', 'Abandoned village (later)', 'M055 E076'),
    place('sinchon', 'Sinchon', 'D077 D128 D129 D130'),
    place('near-sinchon', 'Near Sinchon', 'D151'),
    place('mt-ryft', 'Mt. Ryft', 'D085 D084 D067 D109'),

    place('road', 'On the road', 'E008 E009 E010 E011 E012 E020 E051 E052 E053 E054 E055 E056 E057 E058 E059 E060 E061 E062 E063 E064 E065 E066 E071 E072 S057 S058 S059'),
];

/** Maps that are another of the same place at another time: the same rooms, with other people or by another light. */
export const BOF4_AGAIN: Readonly<Record<string, string>> = {
    E016: 'E015', E017: 'E015', D029: 'D028', E018: 'M047', M038: 'M026', M046: 'M026', E001: 'M042', D102: 'D101', D002: 'D172', D026: 'D057', M053: 'E041', E046: 'E050', E076: 'M055', M041: 'M002', S046: 'S011',
    E025: 'E024', E026: 'E024', E027: 'E024', E028: 'E024',
};

/** Maps of the disc that are in no place: scenes nobody walks in, and what no way of the game's leads to. */
export const BOF4_NO_PLACE: readonly string[] = (
    'M004 M019 S051 S052 S053 D001 D068 D094 D103 D122 D136 D143 E023 E030 E032 E034 E036 E037 E043 E045 E047 E077 E078 E079 E080'
).split(' ');

/** Sections a file has that are of no use: nothing leads to them, and their lists point outside the file or there is next to nothing to see. */
export const BOF4_LEFT_OUT: ReadonlySet<string> = new Set(['D021:5', 'D021:6', 'D021:7', 'D083:7', 'D140:1', 'D140:2', 'D140:3', 'E031:1', 'E031:2', 'S007:0']);

const BY_FILE: ReadonlyMap<string, Bof4Place> = new Map(BOF4_PLACES.flatMap(p => p.files.map((file): [string, Bof4Place] => [file, p])));
export const bof4PlaceOf = (file: string | null): Bof4Place | undefined => (file === null ? undefined : BY_FILE.get(file));

const KINDS: Readonly<Record<string, Bof4MapKind>> = { M: 'M', S: 'S', D: 'D', E: 'E' };
/** A file's number in the game: `M000` is 0x1000. */
export function bof4IdOf(file: string): number {
    const kind = KINDS[file.charAt(0)];
    guardNotNull(kind, () => `${file} is no map`);
    return bof4MapId(kind, Number(file.slice(1)));
}

const FLOORS_A_MAP = 256;
/** A floor's number for the Map: the state says it, and each layer has the ones it draws. */
export const bof4Room = (map: number, floor: number): number => map * FLOORS_A_MAP + floor;
