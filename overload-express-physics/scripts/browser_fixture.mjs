// Test-only entry: never imported by src/main.js or included in the release build.
import { GameApplication } from '../src/app/game_application.js';
import { createGameConfig } from '../src/config.js';

const config = createGameConfig({
  controls: { drive: ['KeyL'], brake: ['KeyJ'], commands: { KeyF: 'hold', KeyC: null } },
  view: { hud: { top: { quotaWidth: 200, trackX: 240 } } },
  tires: { rubber: { wheelR: 30 } },
});
const application = new GameApplication({ canvas: document.getElementById('stage'), config });
window.qaApplication = application;
application.start();
