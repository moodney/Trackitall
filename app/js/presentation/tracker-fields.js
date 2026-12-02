const TRACKER_TYPES = [['num', 'Zahl'], ['text', 'Text'], ['enum', 'Auswahl'], ['bool', 'Ja/Nein']];
const TRACKER_TYPE_LABELS = Object.fromEntries(TRACKER_TYPES);
const parseChoiceOptions = item => (item.trackerOptions || '').split(',').map(option => option.trim()).filter(Boolean);

export { TRACKER_TYPES, TRACKER_TYPE_LABELS, parseChoiceOptions };
