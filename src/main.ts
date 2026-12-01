// Polices embarquées (sous-ensemble latin) : jeu hors ligne et rendu identique partout.
import '@fontsource/cinzel/latin-500.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel/latin-900.css';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-800.css';
import './style.css';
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
