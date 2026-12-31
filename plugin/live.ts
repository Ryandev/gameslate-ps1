import type { PluginModule } from '@mabelguide/sdk/plugin';
import { sotnPack } from './castlevania-sotn/pack.js';
import { sotnSource } from './castlevania-sotn/source.js';
import { ccPack } from './chrono-cross/pack.js';
import { ccSource } from './chrono-cross/source.js';
import { ctPack } from './chrono-trigger/pack.js';
import { ctSource } from './chrono-trigger/source.js';
import { ffivPack } from './final-fantasy-iv/pack.js';
import { ffivSource } from './final-fantasy-iv/source.js';
import { ff7Pack } from './final-fantasy-vii/pack.js';
import { ff7Source } from './final-fantasy-vii/source.js';
import { ff9Pack } from './final-fantasy-ix/pack.js';
import { ff9Source } from './final-fantasy-ix/source.js';
import { ff8Pack } from './final-fantasy-viii/pack.js';
import { ff8Source } from './final-fantasy-viii/source.js';
import { fftPack } from './final-fantasy-tactics/pack.js';
import { fftSource } from './final-fantasy-tactics/source.js';
import { mgsPack } from './metal-gear-solid/pack.js';
import { mgsSource } from './metal-gear-solid/source.js';
import { withNamedConditions } from './named-conditions.js';
import { lomPack } from './legend-of-mana/pack.js';
import { lomSource } from './legend-of-mana/source.js';
import { re1Pack } from './resident-evil-1/pack.js';
import { re1Source } from './resident-evil-1/source.js';
import { re2Pack } from './resident-evil-2/pack.js';
import { re2Source } from './resident-evil-2/source.js';
import { shPack } from './silent-hill/pack.js';
import { shSource } from './silent-hill/source.js';
import { srPack } from './soul-reaver/pack.js';
import { srSource } from './soul-reaver/source.js';
import { suikodenPack } from './suikoden/pack.js';
import { suikodenSource } from './suikoden/source.js';
import { spyro2Pack } from './spyro-2/pack.js';
import { spyro2Source } from './spyro-2/source.js';
import { spyro1Pack } from './spyro-the-dragon/pack.js';
import { spyro1Source } from './spyro-the-dragon/source.js';
import { suikoden2Pack } from './suikoden-ii/pack.js';
import { suikoden2Source } from './suikoden-ii/source.js';
import { vsPack } from './vagrant-story/pack.js';
import { vsSource } from './vagrant-story/source.js';
import { xenogearsPack } from './xenogears/pack.js';
import { xenogearsSource } from './xenogears/source.js';
import { bof4Pack } from './breath-of-fire-iv/pack.js';
import { bof4Source } from './breath-of-fire-iv/source.js';

const plugin: PluginModule = {
    id: 'ps1',
    packs: [ccPack, vsPack, lomPack, sotnPack, fftPack, ctPack, xenogearsPack, ff7Pack, shPack, re2Pack, ff9Pack, mgsPack, re1Pack, suikodenPack, ff8Pack, spyro1Pack, suikoden2Pack, ffivPack, spyro2Pack, srPack, bof4Pack].map(withNamedConditions),
    sources: [ccSource, vsSource, lomSource, sotnSource, fftSource, ctSource, xenogearsSource, ff7Source, shSource, re2Source, ff9Source, mgsSource, re1Source, suikodenSource, ff8Source, spyro1Source, suikoden2Source, ffivSource, spyro2Source, srSource, bof4Source],
};
export default plugin;
