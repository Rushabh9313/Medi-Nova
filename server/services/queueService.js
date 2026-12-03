const mongoose = require('mongoose');
const { dayMs, hospitalMidnight } = require('./hospitalDate');
const Doctor = require('../models/Doctor');
const activeStatuses = ['Pending', 'Confirmed', 'NoResponse', 'CheckedIn', 'Completed'];
const pendingRefresh = new Map();

function parseShiftStart(shiftStartStr) {
  if (!shiftStartStr) return { hours: 9, minutes: 0 };
  const clean = shiftStartStr.toString().trim();
  if (clean.includes(':')) {
    const parts = clean.split(':');
    return {
      hours: Number.isNaN(parseInt(parts[0], 10)) ? 9 : parseInt(parts[0], 10),
      minutes: parseInt(parts[1], 10) || 0,
    };
  }
  const hours = parseInt(clean, 10);
  return {
    hours: isNaN(hours) ? 9 : hours,
    minutes: 0,
  };
}

function calculateEstimatedWindow(targetDate, shiftStartStr, avgMinutes, queuePosition) {
  const { hours, minutes } = parseShiftStart(shiftStartStr);
  const duration = typeof avgMinutes === 'number' && avgMinutes > 0 ? avgMinutes : 15;
  const offsetMinutes = Math.max(0, queuePosition - 1) * duration;

  const windowStart = new Date(+hospitalMidnight(targetDate) + (hours * 60 + minutes + offsetMinutes) * 60000);

  const windowEnd = new Date(windowStart.getTime() + duration * 60 * 1000);

  return { windowStart, windowEnd, avgMinutes: duration };
}

async function refresh(doctorId, start, end) {
  const Appointment = mongoose.model('Appointment');
  const doctor = await Doctor.findById(doctorId).lean();
  if (!doctor) return;
  const visits = await Appointment.find({
    doctorId, appointmentDate: { $gte: start, $lt: end }, status: { $in: activeStatuses },
  }).sort({ createdAt: 1, _id: 1 }).lean();
  const rank = a => a.status === 'Completed' ? 0 : a.status === 'CheckedIn' ? 1 : a.isEmergency || a.appointmentType === 'Emergency' ? 2 : 3;
  visits.sort((a, b) => rank(a) - rank(b));
  const samples = visits.filter(a => a.finishedAt > a.startedAt && a.finishedAt - a.startedAt <= 4 * 3600000);
  const duration = samples.length ? Math.max(1, Math.round(samples.reduce((sum, a) => sum + (a.finishedAt - a.startedAt) / 60000, 0) / samples.length)) : doctor.avgConsultationTime;
  let cursor = calculateEstimatedWindow(start, doctor.shiftStart, duration, 1).windowStart;
  const writes = [];
  for (const [index, visit] of visits.entries()) {
    // Historical corrections may be entered outside the appointment day.
    const beganToday = visit.startedAt >= start && visit.startedAt < end;
    const endedToday = visit.finishedAt >= start && visit.finishedAt < end;
    const windowStart = beganToday ? visit.startedAt : cursor;
    const windowEnd = endedToday && visit.finishedAt > windowStart ? visit.finishedAt : new Date(+windowStart + (duration || 15) * 60000);
    cursor = new Date(Math.max(+cursor, +windowEnd));
    const position = index + 1;
    if (visit.queuePosition === position && +visit.estimatedWindowStart === +windowStart && +visit.estimatedWindowEnd === +windowEnd) continue;
    const update = { queuePosition: position, estimatedWindowStart: windowStart, estimatedWindowEnd: windowEnd };
    if (visit.queuePosition && visit.queuePosition !== position) {
      update.queueShifted = true;
      update.shiftReason = 'Arrival window updated following a change in the queue.';
    }
    writes.push({ updateOne: { filter: { _id: visit._id, status: visit.status }, update: { $set: update } } });
  }
  if (writes.length) await Appointment.bulkWrite(writes);
}

function refreshQueue(doctorId, date) {
  const start = hospitalMidnight(date);
  const end = new Date(+start + dayMs);
  const key = doctorId + '/' + start.getTime();
  const job = (pendingRefresh.get(key) || Promise.resolve()).catch(() => {}).then(() => refresh(doctorId, start, end));
  pendingRefresh.set(key, job);
  return job.finally(() => { if (pendingRefresh.get(key) === job) pendingRefresh.delete(key); });
}
async function nextTicket(doctorId, day, floor) {
  const counters = mongoose.connection.collection('queue_ticket_counters');
  const result = await counters.findOneAndUpdate({ _id: doctorId + '/' + day.toISOString() }, [
    { $set: { value: { $max: [floor, { $add: [{ $ifNull: ['$value', 0] }, 1] }] } } },
  ], { upsert: true, returnDocument: 'after' });
  return result.value;
}
module.exports = { nextTicket, activeStatuses, calculateEstimatedWindow, refreshQueue };
