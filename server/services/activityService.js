const ActivityLog = require('../models/ActivityLog');
const Appointment = require('../models/Appointment');
const DoctorLeave = require('../models/DoctorLeave');
const Prescription = require('../models/Prescription');

/**
 * Activity Log Service
 * Tracks cross-role operational, clinical, and administrative events across MediNova.
 */
class ActivityService {
  async logActivity({
    userId,
    userName = 'System',
    userRole = 'System',
    action,
    category,
    description,
    metadata = {},
    req,
  }) {
    try {
      let ipAddress = '127.0.0.1';
      if (req) {
        ipAddress = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
        if (!userId && req.user) {
          userId = req.user._id;
          userName = req.user.name || req.user.email || 'Authorized User';
          userRole = req.user.role || 'Admin';
        }
      }

      const log = await ActivityLog.create({
        userId,
        userName,
        userRole,
        action,
        category,
        description,
        metadata,
        ipAddress,
      });

      return log;
    } catch (err) {
      console.error('Failed to write activity log:', err.message);
      return null;
    }
  }

  // Backfill recent events if empty
  async seedInitialActivities() {
    try {
      const count = await ActivityLog.countDocuments();
      if (count > 0) return;

      console.log('Seeding initial hospital activity log entries from historical records...');

      // 1. From appointments
      const recentAppts = await Appointment.find()
        .populate({ path: 'patientId', populate: { path: 'userId' } })
        .populate({ path: 'doctorId', populate: { path: 'userId' } })
        .sort({ createdAt: -1 })
        .limit(10);

      for (const appt of recentAppts) {
        const patientName = appt.patientId?.userId?.name || 'Patient';
        const docName = appt.doctorId?.userId?.name || 'Specialist';
        const time = appt.createdAt || new Date();

        if (appt.appointmentType === 'Emergency' || appt.isEmergency) {
          await ActivityLog.create({
            userName: 'Reception Desk',
            userRole: 'Admin',
            action: 'EMERGENCY_ESCALATION',
            category: 'Queue',
            description: `Emergency intake registered for ${patientName}. Queue prioritized ahead of non-urgent OPD cases.`,
            metadata: { appointmentId: appt._id, doctorName: docName, token: appt.queuePosition },
            createdAt: time,
          });
        } else if (appt.appointmentType === 'Walkin') {
          await ActivityLog.create({
            userName: 'Reception Desk',
            userRole: 'Admin',
            action: 'WALKIN_REGISTERED',
            category: 'Queue',
            description: `Walk-in patient ${patientName} issued token #${appt.walkinTicketNumber || appt.queuePosition}.`,
            metadata: { appointmentId: appt._id, doctorName: docName },
            createdAt: time,
          });
        } else {
          await ActivityLog.create({
            userName: patientName,
            userRole: 'Patient',
            action: 'APPOINTMENT_BOOKED',
            category: 'Clinical',
            description: `${patientName} booked OPD consultation with ${docName} (AI Urgency: ${appt.aiPriority || 'Normal'}).`,
            metadata: { appointmentId: appt._id, symptoms: appt.symptoms },
            createdAt: time,
          });
        }
      }

      // 2. From doctor leaves
      const leaves = await DoctorLeave.find()
        .populate({ path: 'doctorId', populate: { path: 'userId' } })
        .limit(5);

      for (const leave of leaves) {
        const docName = leave.doctorId?.userId?.name || 'Specialist';
        await ActivityLog.create({
          userName: docName,
          userRole: 'Doctor',
          action: 'LEAVE_SCHEDULED',
          category: 'Leave',
          description: `${docName} scheduled absence from ${new Date(leave.startDate).toLocaleDateString()} to ${new Date(leave.endDate).toLocaleDateString()} (Reason: ${leave.reason}).`,
          metadata: { leaveId: leave._id, doctorId: leave.doctorId?._id },
          createdAt: leave.createdAt || new Date(),
        });
      }

      // 3. System startup
      await ActivityLog.create({
        userName: 'MediNova Core',
        userRole: 'System',
        action: 'SYSTEM_BOOT',
        category: 'Administrative',
        description: 'Hospital Management & AI Clinical Engine initialized with multi-admin & PRCS subsystem.',
        metadata: { version: '2.4.0' },
        createdAt: new Date(),
      });

      console.log('Hospital activity log initialized.');
    } catch (err) {
      console.error('Error seeding initial activities:', err);
    }
  }
}

module.exports = new ActivityService();
