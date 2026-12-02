import { uiState } from '../core/state.js';
import { viewPreferences } from '../infrastructure/storage.js';

const saveViewPreferences = () => viewPreferences.save({
  showPaused: uiState.showPaused, showCompleted: uiState.showCompleted, activeView: uiState.activeView,
});

export { saveViewPreferences };
