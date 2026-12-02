/* ==================== DOMAIN: Zeit ====================
   Clock kapselt Date. Regeln fragen die Uhr, statt Date selbst aufzurufen. */
function toIsoDate(date) {
  const pad = number => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
class Clock {
  now() { return new Date(); }
  todayIsoDate() { return toIsoDate(this.now()); }
}
const clock = new Clock();
function addDays(dayCount, baseIsoDate) {
  const date = baseIsoDate ? new Date(`${baseIsoDate}T00:00:00`) : clock.now();
  date.setDate(date.getDate() + dayCount);
  return toIsoDate(date);
}
const formatTimestamp = timestamp => {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
};
const isoDateOfTimestamp = timestamp => toIsoDate(new Date(timestamp));
const MS_PER_DAY = 86400000;

export { toIsoDate, Clock, clock, addDays, formatTimestamp, isoDateOfTimestamp, MS_PER_DAY };
