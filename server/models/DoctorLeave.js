const mongoose = require('mongoose');

const doctorLeaveSchema = new mongoose.Schema({
  doctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Doctor',
    required: true,
  },
  startDate: {
    type: Date,
    required: true,
  },
  endDate: {
    type: Date,
    required: true,
  },
  reason: {
    type: String,
    default: 'Personal Leave',
  },
  leaveType: {
    type: String,
    enum: ['SingleDay', 'MultiDay', 'Extended'],
    default: 'SingleDay',
  },
  isExtendedLeave: {
    type: Boolean,
    default: false,
  },
  status: {
    type: String,
    enum: ['Active', 'Cancelled'],
    default: 'Active',
  },
  affectedCount: {
    type: Number,
    default: 0,
  },
  affectedAppointmentIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Appointment',
  }],
  appliedByRole: {
    type: String,
    enum: ['Doctor', 'Admin'],
    default: 'Doctor',
  },
  appliedByUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
}, { timestamps: true });

module.exports = mongoose.model('DoctorLeave', doctorLeaveSchema);
