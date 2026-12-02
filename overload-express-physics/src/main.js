import { GameApplication } from './app/game_application.js';

const application = new GameApplication({ canvas: document.getElementById('stage') });
application.start();
