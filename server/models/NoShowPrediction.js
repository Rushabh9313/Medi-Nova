const mongoose = require('mongoose');

const noShowPredictionSchema = new mongoose.Schema({
  appointmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Appointment',
    required: true,
    unique: true,
  },
  patientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Patient',
    required: true,
  },
  riskScore: {
    type: Number, // 0 to 1
    min: 0,
    max: 1,
    default: 0.15,
  },
  riskTier: {
    type: String,
    enum: ['Low', 'Medium', 'High'],
    default: 'Low',
  },
  reminderSent: {
    type: Boolean,
    default: false,
  },
  remindersDispatched: [
    {
      stage: { type: String, enum: ['T-2 Days', 'Day-Of', 'Manual'] },
      sentAt: { type: Date, default: Date.now },
      channel: { type: String, default: 'SMS' },
    },
  ],
  confirmationStatus: {
    type: String,
    enum: ['Confirmed', 'Cancelled', 'NoResponse'],
    default: 'NoResponse',
  },
  callOutcome: {
    type: String,
    enum: ['Pending', 'Confirmed', 'Cancelled', 'Unreachable'],
    default: 'Pending',
  },
  callNotes: {
    type: String,
  },
  calledBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  calledAt: {
    type: Date,
  },
  predictedOn: {
    type: Date,
    default: Date.now,
  },
}, { timestamps: true });

module.exports = mongoose.model('NoShowPrediction', noShowPredictionSchema);
