// Polices embarquées (sous-ensemble latin) : jeu hors ligne et rendu identique partout.
import './ui/calque/polices.css';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-800.css';
import './style.css';
import './ui/calque/calque.css';
import './ui/calque/plan.css';
import './ui/hud.css';
import './ui/compact.css';
import './ui/grille.css';
import { App } from './app';
import { installDebugApi } from './debug';
import { initNatif } from './native/natif';

const root = document.getElementById('app');
if (!root) throw new Error('#app introuvable');
const app = new App(root);
installDebugApi(app);
initNatif(app);
