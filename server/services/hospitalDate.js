const dayMs = 86400000;
const indiaOffsetMs = 330 * 60000;

function hospitalMidnight(value) {
  if (typeof value !== 'string' && !(value instanceof Date)) return new Date(NaN);
  const instant = new Date(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
      (!Number.isFinite(+instant) || instant.toISOString().slice(0, 10) !== value)) return new Date(NaN);
  return new Date(Math.floor((+instant + indiaOffsetMs) / dayMs) * dayMs - indiaOffsetMs);
}

function hospitalDayRange(value) {
  const startOfDay = hospitalMidnight(value);
  return { startOfDay, endOfDay: new Date(+startOfDay + dayMs - 1) };
}

function hospitalDateKey(value) {
  return new Date(+new Date(value) + indiaOffsetMs).toISOString().slice(0, 10);
}

module.exports = { dayMs, hospitalMidnight, hospitalDayRange, hospitalDateKey };
