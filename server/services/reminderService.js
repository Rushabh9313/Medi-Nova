const { createHash } = require('crypto');
const cron = require('node-cron');
const Appointment = require('../models/Appointment');
const Notification = require('../models/Notification');
const NoShowPrediction = require('../models/NoShowPrediction');

const { configuredProvider, sendReminderSms, twilioNumber } = require('./smsService');

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true,
});

function appointmentDetails(visit) {
  const name = visit.patientId?.userId?.name;
  const doctorName = visit.doctorId?.userId?.name;
  const doctor = doctorName ? (/^dr\.?\s/i.test(doctorName) ? doctorName : 'Dr. ' + doctorName) : 'your doctor';
  const start = visit.estimatedWindowStart;
  const end = visit.estimatedWindowEnd;
  let when = dateFormat.format(start || visit.appointmentDate);
  if (start) {
    when += ', ' + timeFormat.format(start);
    if (end && end > start) {
      when += ' - ' + (dateFormat.format(end) === dateFormat.format(start) ? '' : dateFormat.format(end) + ', ') + timeFormat.format(end);
    }
    when += ' IST (estimated)';
  } else {
    when += ' (time to be confirmed)';
  }
  return (name ? 'Hi ' + name + ', your' : 'Your') + ' appointment with ' + doctor + ' is on ' + when + '.';
}

function appointmentReminder(visit, replyCode) {
  const action = replyCode
    ? 'Reply C ' + replyCode + ' to confirm or R ' + replyCode + ' to request a new time.'
    : 'Open My Appointments in MediNova to confirm, or contact reception to reschedule.';
  return 'MediNova appointment reminder. ' + appointmentDetails(visit) + ' ' + action;
}

async function deliverSms(key, provider, user, visit, text, replyCode, templateId, expectedStatus = { $exists: false }) {
  const claim = { smsStatus: 'Sending' };
  if (replyCode) Object.assign(claim, { smsReplyCode: replyCode, smsRecipient: twilioNumber(user.phone) });
  const claimed = await Notification.updateOne({ _id: key, smsStatus: expectedStatus }, { $set: claim });
  if (!claimed.modifiedCount) return false;
  try {
    const date = visit.appointmentDate.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
    await sendReminderSms(provider, user.phone, text, date, templateId);
  } catch (error) {
    await Notification.updateOne({ _id: key }, { smsStatus: 'NeedsReview' });
    console.error('SMS delivery needs review for notification', key, error.message);
    return false;
  }
  await Notification.updateOne({ _id: key }, { smsStatus: 'Accepted' });
  return true;
}

async function notifyBooking(visit) {
  const user = visit.patientId.userId;
  const key = createHash('sha256').update(visit._id + '/Booking').digest('hex').slice(0, 24);
  const text = 'MediNova booking confirmation. ' + appointmentDetails(visit) +
    (visit.queuePosition ? ' Queue token #' + visit.queuePosition + '.' : '');
  await Notification.updateOne({ _id: key }, { $setOnInsert: {
    recipientId: user._id, relatedAppointmentId: visit._id, type: 'AppointmentConfirmation',
    title: 'Appointment booked', message: text, actionUrl: '/patient/appointments',
  } }, { upsert: true });
  const provider = configuredProvider(process.env, user.phone);
  const templateId = process.env.MSG91_BOOKING_TEMPLATE_ID;
  if (user.phone && provider && (provider !== 'msg91' || templateId)) {
    await deliverSms(key, provider, user, visit, text, undefined, templateId);
  }
}

async function dispatchLeaveCancellations(notificationIds) {
  const template = process.env.MSG91_CANCELLATION_TEMPLATE_ID;
  const provider = configuredProvider(process.env, undefined, template || '');
  // The trial sender substitutes a sample appointment reminder for every message body.
  if (!provider || (provider === 'twilio' && process.env.TWILIO_TRIAL_RECIPIENT?.trim())) return;
  const query = { type: 'DoctorLeave', smsStatus: 'Pending' };
  if (notificationIds) query._id = { $in: notificationIds };
  const notices = Notification.find(query)
    .populate('recipientId', 'phone')
    .populate({ path: 'relatedAppointmentId', select: 'appointmentDate doctorId status',
      populate: { path: 'doctorId', select: 'userId', populate: { path: 'userId', select: 'name' } } })
    .lean().cursor();
  for await (const notice of notices) {
    const user = notice.recipientId;
    const visit = notice.relatedAppointmentId;
    if (!user?.phone || !configuredProvider(process.env, user.phone, template || '') ||
        visit?.status !== 'CancelledDueToDoctorLeave') continue;
    const doctor = visit.doctorId?.userId?.name || 'your doctor';
    const text = 'MediNova: Your appointment with ' + doctor + ' on ' + dateFormat.format(visit.appointmentDate) +
      ' has been cancelled because your doctor is on leave. Please rebook in MediNova or contact reception.';
    await deliverSms(notice._id, provider, user, visit, text, undefined, template, 'Pending');
  }
}

async function dispatch(now = new Date(), scope = {}) {
  const day = 86400000;
  const istOffset = 330 * 60000;
  const today = new Date(Math.floor((+now + istOffset) / day) * day - istOffset);
  const tomorrow = new Date(+today + day);
  const end = new Date(+today + 3 * day);
  const visits = await Appointment.find({ ...scope, appointmentDate: { $gte: today, $lt: end }, status: { $in: ['Pending','NoResponse'] } })
    .populate({ path: 'patientId', populate: { path: 'userId', select: 'name phone' } })
    .populate({ path: 'doctorId', populate: { path: 'userId', select: 'name' } }).lean();
  let dispatchedCount = 0;
  for (const visit of visits) {
    const user = visit.patientId?.userId;
    if (!user) continue;
    const stage = visit.appointmentDate < tomorrow ? 'Day-Of' : 'T-2 Days';
    const text = appointmentReminder(visit);
    const key = createHash('sha256').update(visit._id + '/' + stage).digest('hex').slice(0,24);
    const existing = await NoShowPrediction.findOne({ appointmentId: visit._id }).lean();
    if (existing?.remindersDispatched?.some(r => r.stage === stage) && !(await Notification.exists({ _id: key }))) continue;
    const result = await Notification.updateOne({ _id: key }, { $set: { message: text }, $setOnInsert: {
      recipientId: user._id, title: 'Appointment reminder (' + stage + ')', type: 'PRCSReminder',
      relatedAppointmentId: visit._id, actionUrl: '/patient/appointments',
    } }, { upsert: true });
    await NoShowPrediction.updateOne({ appointmentId: visit._id }, {
      $setOnInsert: { patientId: visit.patientId._id },
    }, { upsert: true });
    await NoShowPrediction.updateOne({ appointmentId: visit._id, 'remindersDispatched.stage': { $ne: stage } }, {
      $set: { reminderSent: true }, $push: { remindersDispatched: { stage, channel: 'In-App', sentAt: now } },
    });
    if (result.upsertedCount) dispatchedCount++;
    const provider = configuredProvider(process.env, user.phone);
    if (provider && user.phone) {
      const replyCode = provider === 'twilio' && !process.env.TWILIO_TRIAL_RECIPIENT && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_REPLY_WEBHOOK_URL
        ? key.slice(-8).toUpperCase() : undefined;
      if (await deliverSms(key, provider, user, visit, replyCode ? appointmentReminder(visit, replyCode) : text, replyCode)) {
        await NoShowPrediction.updateOne({ appointmentId: visit._id, 'remindersDispatched.stage': stage }, { $set: { 'remindersDispatched.$.channel': 'SMS + In-App' } });
      }
    }
  }
  return dispatchedCount;
}

function startScheduler() {
  let running = false;
  cron.schedule('*/15 * * * *', async () => {
    if (running) return;
    running = true;
    try { await dispatchLeaveCancellations(); await dispatch(); } catch (error) { console.error('Reminder dispatch failed:', error.message); }
    finally { running = false; }
  });
}
module.exports = { dispatch, startScheduler, appointmentReminder, notifyBooking, dispatchLeaveCancellations };
