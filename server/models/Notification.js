const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  recipientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  message: {
    type: String,
    required: true,
  },
  type: {
    type: String,
    enum: [
      'DoctorLeave',
      'QueueShift',
      'AppointmentConfirmation',
      'PrescriptionIssued',
      'PRCSReminder',
      'General',
    ],
    default: 'General',
  },
  relatedAppointmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Appointment',
  },
  actionUrl: {
    type: String,
  },
  smsStatus: { type: String, enum: ['Pending', 'Sending', 'Accepted', 'NeedsReview'] },
  smsReplyCode: { type: String, index: true, sparse: true },
  smsRecipient: String,
  isRead: {
    type: Boolean,
    default: false,
  },
}, { timestamps: true });

module.exports = mongoose.model('Notification', notificationSchema);
