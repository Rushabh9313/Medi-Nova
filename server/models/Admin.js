const mongoose = require('mongoose');

const adminSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    adminId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    isSuperAdmin: {
      type: Boolean,
      default: false,
    },
    shift: {
      type: String,
      enum: ['Morning', 'Evening', 'Night', 'General'],
      default: 'General',
    },
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    createdById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Admin', adminSchema);
