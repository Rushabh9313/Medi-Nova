const express = require('express');
const { validateRequest, twiml } = require('twilio');
const Appointment = require('../models/Appointment');
const Notification = require('../models/Notification');
const NoShowPrediction = require('../models/NoShowPrediction');
const { twilioNumber } = require('../services/smsService');
const { refreshQueue } = require('../services/queueService');
const activityService = require('../services/activityService');

const router = express.Router();
function reply(res, message) {
  const response = new twiml.MessagingResponse();
  response.message(message);
  return res.type('text/xml').send(response.toString());
}

router.post('/reply', express.urlencoded({ extended: false, limit: '16kb' }), async (req, res, next) => {
  const { TWILIO_REPLY_WEBHOOK_URL: url, TWILIO_AUTH_TOKEN: token, TWILIO_FROM: sender,
    TWILIO_ACCOUNT_SID: account } = process.env;
  if (!url || !token || !account || !sender || process.env.SMS_PROVIDER !== 'twilio' || process.env.TWILIO_TRIAL_RECIPIENT) return res.sendStatus(404);
  const body = req.body;
  if (!req.is('application/x-www-form-urlencoded') || !body || !validateRequest(token, req.get('X-Twilio-Signature') || '', url, body)
      || body.AccountSid !== account || body.To !== sender) return res.sendStatus(403);
  if (!/^SM[0-9a-f]{32}$/i.test(body.MessageSid || '') || !/^\+[1-9]\d{7,14}$/.test(body.From || '')) return res.sendStatus(400);

  const command = /^([CR])\s+([0-9A-F]{8})$/i.exec(String(body.Body || '').trim());
  if (!command) return reply(res, 'MediNova: include the code from your reminder, for example C ABCD1234 to confirm or R ABCD1234 to request a new time.');
  try {
    const matches = await Notification.find({ smsReplyCode: command[2].toUpperCase(), smsRecipient: body.From,
      smsStatus: 'Accepted', type: 'PRCSReminder' }).limit(2).lean();
    const note = matches.length === 1 ? matches[0] : null;
    const visit = note && await Appointment.findById(note.relatedAppointmentId)
      .populate({ path: 'patientId', populate: { path: 'userId', select: 'name phone' } }).lean();
    const user = visit?.patientId?.userId;
    const now = new Date();
    // Legacy visits without an estimated window remain actionable through their hospital day.
    const offset = 330 * 60000;
    const today = new Date(Math.floor((+now + offset) / 86400000) * 86400000 - offset);
    if (!user || String(user._id) !== String(note.recipientId) || twilioNumber(user.phone) !== body.From ||
        visit.appointmentDate < today || (visit.estimatedWindowEnd && visit.estimatedWindowEnd <= now)) {
      return reply(res, 'This reminder is no longer available. Please check My Appointments in MediNova.');
    }
    const match = { _id: visit._id, patientId: visit.patientId._id, status: { $in: ['Pending', 'Confirmed', 'NoResponse'] } };
    const confirm = command[1].toUpperCase() === 'C';
    let changed;
    if (confirm) {
      const before = await Appointment.findOneAndUpdate(match, { $set: { status: 'Confirmed' } }).lean();
      if (!before) return reply(res, 'This visit is closed. Please check My Appointments in MediNova.');
      changed = before.status !== 'Confirmed';
      await NoShowPrediction.updateOne({ appointmentId: visit._id, confirmationStatus: { $ne: 'Cancelled' } },
        { $set: { confirmationStatus: 'Confirmed', callOutcome: 'Confirmed' } });
      if (changed) await refreshQueue(visit.doctorId, visit.appointmentDate);
    } else {
      // Keep the booked slot until the patient and reception agree on a replacement.
      const before = await Appointment.findOneAndUpdate({ ...match, rescheduleMessageSids: { $ne: body.MessageSid } },
        { $min: { rescheduleRequestedAt: now }, $addToSet: { rescheduleMessageSids: body.MessageSid } }).lean();
      if (!before) return reply(res, 'This reply has already been handled or the visit is closed. Check My Appointments in MediNova.');
      changed = !before.rescheduleRequestedAt;
    }
    if (changed) await activityService.logActivity({
      userId: user._id, userName: user.name, userRole: 'Patient', category: 'Clinical',
      action: confirm ? 'PATIENT_CONFIRMED' : 'RESCHEDULE_REQUESTED',
      description: confirm ? 'Patient confirmed attendance by SMS.' : 'Patient requested a new appointment time by SMS.',
      metadata: { appointmentId: visit._id },
    });
    return reply(res, confirm ? 'MediNova: your appointment is confirmed.'
      : 'MediNova: reception received your request for a new time. Your current booking stays in place until a new time is agreed.');
  } catch (err) { return next(err); }
});

module.exports = router;
