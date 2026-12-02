class SwipeGestureDetector {
  constructor(onSwipe, thresholdPx = 44, axisRatio = 1.3) {
    this.onSwipe = onSwipe;
    this.thresholdPx = thresholdPx;
    this.axisRatio = axisRatio;
    this.itemId = null;
    this.startX = 0;
    this.startY = 0;
    this.suppressNextClick = false;
  }
  begin(event, row) {
    this.itemId = row.dataset.id;
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.suppressNextClick = false;
  }
  move(event) {
    if (!this.itemId) return;
    const deltaX = event.clientX - this.startX;
    const deltaY = event.clientY - this.startY;
    if (Math.abs(deltaY) >= this.thresholdPx && Math.abs(deltaY) > Math.abs(deltaX) * this.axisRatio) {
      this.itemId = null;
      return;
    }
    if (Math.abs(deltaX) < this.thresholdPx || Math.abs(deltaX) < Math.abs(deltaY) * this.axisRatio) return;
    const itemId = this.itemId;
    const mode = deltaX < 0 ? 'postpone' : 'due';
    this.itemId = null;
    this.suppressNextClick = true;
    this.onSwipe(itemId, mode);
  }
  cancel() {
    this.itemId = null;
    this.suppressNextClick = false;
  }
  consumeClick() {
    const wasSwipe = this.suppressNextClick;
    this.suppressNextClick = false;
    return wasSwipe;
  }
}

export { SwipeGestureDetector };
