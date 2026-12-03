const mongoose = require('mongoose');

const billSchema = new mongoose.Schema({
  appointmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Appointment',
    required: true,
    unique: true,
  },
  amount: {
    type: Number,
    required: true,
  },
  paymentMethod: {
    type: String,
    enum: ['Cash', 'Card', 'UPI', 'Insurance'],
  },
  paymentStatus: {
    type: String,
    enum: ['Pending', 'Paid', 'Failed', 'Refunded'],
    default: 'Pending',
  },
  invoiceNumber: {
    type: String,
    required: true,
    unique: true,
  },
  paidAt: Date,
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  generatedAt: {
    type: Date,
    default: Date.now,
  },
}, { timestamps: true });

billSchema.index({ generatedAt: 1 });
billSchema.index({ paymentStatus: 1, paidAt: 1, updatedAt: 1 });

module.exports = mongoose.model('Bill', billSchema);
