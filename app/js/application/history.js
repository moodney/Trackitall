/* ==================== INFRASTRUCTURE: Browser-Verlauf ====================
   Fenster und Zoom-Ebenen sind Einträge im Verlauf, damit die Zurück-Taste sie schließt. */
class HistoryNavigator {
  constructor(browserLocation, browserHistory) {
    this.location = browserLocation;
    this.history = browserHistory;
  }
  attempt(action) {
    try { action(); } catch (error) { /* Umgebung ohne Zugriff auf den Verlauf: Navigation bleibt wirkungslos */ }
  }
  markSheetOpen() {
    this.attempt(() => { if (this.location.hash !== '#item') this.location.hash = 'item'; });
  }
  markSheetClosed() {
    this.attempt(() => { if (this.location.hash === '#item') this.history.back(); });
  }
  markZoomDepth(depth) {
    this.attempt(() => { this.location.hash = `z${depth}`; });
  }
  stepBackFromZoom() {
    this.attempt(() => { if (/^#z\d+$/.test(this.location.hash)) this.history.back(); });
  }
  describePlace() {
    const hash = this.location.hash;
    const zoom = /^#z(\d+)$/.exec(hash);
    if (zoom) return { kind: 'zoom', depth: Number(zoom[1]) };
    return { kind: hash === '#item' ? 'sheet' : 'root' };
  }
}
const historyNavigator = new HistoryNavigator(location, history);

export { HistoryNavigator, historyNavigator };
