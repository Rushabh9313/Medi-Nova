const mongoose = require('mongoose');

const medicineItemSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  form: {
    type: String,
    default: 'Tablet',
  },
  dosage: {
    type: String,
    default: '',
  },
  frequency: {
    type: String,
    default: '1-0-1',
  },
  duration: {
    type: String,
    default: '5 days',
  },
  instructions: {
    type: String,
    default: 'After meals',
  },
}, { _id: false });

const labTestItemSchema = new mongoose.Schema({
  testName: {
    type: String,
    required: true,
  },
  category: {
    type: String,
    default: 'General',
  },
  instructions: {
    type: String,
    default: '',
  },
  status: {
    type: String,
    enum: ['Ordered', 'SampleCollected', 'Completed'],
    default: 'Ordered',
  },
}, { _id: false });

const prescriptionSchema = new mongoose.Schema({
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
  doctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Doctor',
    required: true,
  },
  diagnosis: {
    type: String,
    required: true,
  },
  medicines: [medicineItemSchema],
  labTests: [labTestItemSchema],
  dosage: {
    type: String, // legacy string support
  },
  advice: {
    type: String,
    default: '',
  },
  recommendations: {
    type: String, // legacy alias for advice
  },
  followUpDate: {
    type: Date,
  },
}, { timestamps: true });

module.exports = mongoose.model('Prescription', prescriptionSchema);
