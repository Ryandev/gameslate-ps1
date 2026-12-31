import type { PluginAssetsModule } from '@mabelguide/sdk/plugin';
import { sotnExtractor } from './castlevania-sotn/assets.js';
import { SOTN_GAME_ID } from './castlevania-sotn/source.js';
import { ccExtractor } from './chrono-cross/assets.js';
import { GAME_ID as CC_GAME_ID } from './chrono-cross/source.js';
import { ctExtractor } from './chrono-trigger/assets.js';
import { CT_GAME_ID } from './chrono-trigger/source.js';
import { ffivAssets } from './final-fantasy-iv/assets.js';
import { FFIV_GAME_ID } from './final-fantasy-iv/places.js';
import { fftExtractor } from './final-fantasy-tactics/assets.js';
import { FFT_GAME_ID } from './final-fantasy-tactics/source.js';
import { FF9_BUILDS } from './final-fantasy-ix/addresses.js';
import { ff9ExtractorFor } from './final-fantasy-ix/assets.js';
import { FF9_GAME_ID } from './final-fantasy-ix/places.js';
import { FF7_BUILDS, FF7_GAME_ID } from './final-fantasy-vii/addresses.js';
import { ff7ExtractorFor } from './final-fantasy-vii/assets.js';
import { MGS_GAME_ID } from './metal-gear-solid/addresses.js';
import { mgsExtractorFor } from './metal-gear-solid/assets.js';
import { FF8_BUILDS } from './final-fantasy-viii/addresses.js';
import { ff8ExtractorFor } from './final-fantasy-viii/assets.js';
import { FF8_GAME_ID } from './final-fantasy-viii/places.js';
import { lomExtractor } from './legend-of-mana/assets.js';
import { LOM_GAME_ID } from './legend-of-mana/source.js';
import { RE1_GAME_ID } from './resident-evil-1/addresses.js';
import { re1Extractor } from './resident-evil-1/assets.js';
import { RE2_GAME_ID } from './resident-evil-2/addresses.js';
import { re2ExtractorFor } from './resident-evil-2/assets.js';
import { SH_GAME_ID } from './silent-hill/addresses.js';
import { shExtractorFor } from './silent-hill/assets.js';
import { srAssets } from './soul-reaver/assets.js';
import { SR_GAME_ID } from './soul-reaver/places.js';
import { bof4Assets } from './breath-of-fire-iv/assets.js';
import { BOF4_GAME_ID } from './breath-of-fire-iv/places.js';
import { suikodenAssets } from './suikoden/assets.js';
import { SUIKODEN_GAME_ID } from './suikoden/places.js';
import { SPYRO2_GAME_ID } from './spyro-2/addresses.js';
import { spyro2ExtractorFor } from './spyro-2/assets.js';
import { SPYRO1_GAME_ID } from './spyro-the-dragon/addresses.js';
import { spyro1ExtractorFor } from './spyro-the-dragon/assets.js';
import { suikoden2Assets } from './suikoden-ii/assets.js';
import { SUIKODEN2_GAME_ID } from './suikoden-ii/places.js';
import { vsExtractor } from './vagrant-story/assets.js';
import { VS_GAME_ID } from './vagrant-story/source.js';
import { xgExtractor } from './xenogears/assets.js';
import { XG_GAME_ID } from './xenogears/source.js';

const assets: PluginAssetsModule = {
    id: 'ps1',
    extractors: new Map([
        [CC_GAME_ID, ccExtractor],
        [VS_GAME_ID, vsExtractor],
        [LOM_GAME_ID, lomExtractor],
        [SOTN_GAME_ID, sotnExtractor],
        [FFT_GAME_ID, fftExtractor],
        [CT_GAME_ID, ctExtractor],
        [XG_GAME_ID, xgExtractor],
        [FF7_GAME_ID, () => ff7ExtractorFor(FF7_BUILDS)],
        [FF8_GAME_ID, () => ff8ExtractorFor(FF8_BUILDS)],
        [SH_GAME_ID, () => shExtractorFor()],
        [RE2_GAME_ID, () => re2ExtractorFor()],
        [FF9_GAME_ID, () => ff9ExtractorFor(FF9_BUILDS)],
        [MGS_GAME_ID, () => mgsExtractorFor()],
        [RE1_GAME_ID, re1Extractor],
        [SUIKODEN_GAME_ID, () => suikodenAssets],
        [BOF4_GAME_ID, () => bof4Assets],
        [SPYRO1_GAME_ID, () => spyro1ExtractorFor()],
        [SUIKODEN2_GAME_ID, () => suikoden2Assets],
        [FFIV_GAME_ID, () => ffivAssets],
        [SPYRO2_GAME_ID, () => spyro2ExtractorFor()],
        [SR_GAME_ID, () => srAssets],
    ]),
};
export default assets;
