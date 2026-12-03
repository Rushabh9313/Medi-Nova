const mongoose = require('mongoose');

const appointmentSchema = new mongoose.Schema({
  patientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Patient',
    required: true,
  },
  doctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Doctor',
    required: true,
  },
  appointmentDate: {
    type: Date,
    required: true,
  },
  symptoms: {
    type: String,
  },
  aiDepartment: {
    type: String,
  },
  aiPriority: {
    type: String,
    enum: ['Low', 'Medium', 'High', 'Emergency'],
  },
  aiRecommendation: {
    type: String,
  },
  appointmentType: {
    type: String,
    enum: ['Normal', 'Emergency', 'Walkin'],
    default: 'Normal',
  },
  queuePosition: {
    type: Number,
  },
  estimatedWindowStart: {
    type: Date,
  },
  estimatedWindowEnd: {
    type: Date,
  },
  startedAt: Date,
  finishedAt: Date,
  checkedIn: {
    type: Boolean,
    default: false,
  },
  status: {
    type: String,
    enum: [
      'Pending',
      'Confirmed',
      'CancelledByPatient',
      'CancelledByAdmin',
      'CancelledDueToDoctorLeave',
      'Cancelled',
      'NoResponse',
      'NoShow',
      'CheckedIn',
      'Completed',
    ],
    default: 'Pending',
  },
  cancellationReason: {
    type: String,
  },
  rescheduleRequestedAt: Date,
  rescheduleMessageSids: { type: [String], select: false, default: undefined },
  isEmergency: {
    type: Boolean,
    default: false,
  },
  queueShifted: {
    type: Boolean,
    default: false,
  },
  shiftReason: {
    type: String,
  },
  walkinTicketNumber: {
    type: String,
  },
}, { timestamps: true });

appointmentSchema.pre('save', function () {
  this.$locals.refresh = this.isNew || this.isModified('status') || this.isModified('isEmergency');
  if (this.isModified('status') && this.status === 'CheckedIn' && !this.startedAt) this.startedAt = new Date();
  if (this.isModified('status') && this.status === 'Completed' && !this.finishedAt) this.finishedAt = new Date();
});

appointmentSchema.post('save', async function () {
  if (!this.$locals.refresh) return;
  if (this.status === 'Completed') await require('../services/billingService').ensureBill(this);
  await require('../services/queueService').refreshQueue(this.doctorId, this.appointmentDate);
});

module.exports = mongoose.model('Appointment', appointmentSchema);
