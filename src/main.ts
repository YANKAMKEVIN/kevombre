import './style.css';
import { App } from './app';
import { installDebugApi } from './debug';

const root = document.getElementById('app');
if (!root) throw new Error('#app introuvable');
const app = new App(root);
installDebugApi(app);
