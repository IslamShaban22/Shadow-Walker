/**
 * main.js — entry point. Checks WebGL support, boots the Game and exposes a
 * small debug/test handle on window.__game (used by tests/run-tests.py).
 */
import { Game } from './Game.js';

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch {
    return false;
  }
}

const loading = document.getElementById('loading');
if (!webglAvailable()) {
  loading.querySelector('p').textContent = 'Sorry — Shadow Walker needs a browser with WebGL 2 enabled.';
} else {
  const game = new Game(document.getElementById('game-canvas'));
  window.__game = game;
  game.testMode = /[?&]test\b/.test(location.search) || navigator.webdriver === true;
  loading.classList.add('hidden');
  game.ui.showScreen('menu');
}
