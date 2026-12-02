/* ==================== START ==================== */
/* Die sichtbare Höhe (ohne Tastatur) steuert das Layout über die CSS-Variable --vh. */
import { itemStore, uiState } from './core/state.js';
import { itemRepository, viewPreferences } from './infrastructure/storage.js';
import { renderApp } from './presentation/app-view.js';
import { bindEvents } from './application/events.js';

const visualViewportApi = window.visualViewport;
const syncViewportHeight = () =>
  document.documentElement.style.setProperty('--vh', `${visualViewportApi ? visualViewportApi.height : innerHeight}px`);

function startApp() {
  bindEvents();
  itemStore.items = itemRepository.load();
  Object.assign(uiState, viewPreferences.load());
  syncViewportHeight();
  addEventListener('resize', syncViewportHeight);
  if (visualViewportApi) {
    visualViewportApi.addEventListener('resize', syncViewportHeight);
    visualViewportApi.addEventListener('scroll', () => scrollTo(0, 0));
  }
  renderApp();
}
startApp();

export { startApp };
