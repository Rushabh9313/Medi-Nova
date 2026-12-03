const { doctorScope, isReception, availableDoctor } = require('../services/doctorRoster');
const DoctorLeave = require('../models/DoctorLeave');
const Doctor = require('../models/Doctor');
const Appointment = require('../models/Appointment');
const { createHash } = require('node:crypto');
const Notification = require('../models/Notification');
const activityService = require('../services/activityService');
const { dispatchLeaveCancellations } = require('../services/reminderService');

const { dayMs, hospitalMidnight } = require('../services/hospitalDate');

function normalizeDateRange(startDateStr, endDateStr) {
  const start = hospitalMidnight(startDateStr);
  const lastDay = hospitalMidnight(endDateStr || startDateStr);
  const end = new Date(+lastDay + dayMs - 1);
  const durationDays = (+lastDay - +start) / dayMs + 1;
  const isExtendedLeave = durationDays >= (Number(process.env.EXTENDED_LEAVE_DAYS) || 7);
  const leaveType = durationDays === 1 ? 'SingleDay' : (isExtendedLeave ? 'Extended' : 'MultiDay');

  return { start, end, durationDays, isExtendedLeave, leaveType };
}

function withLeaveDuration(leave) {
  const { durationDays, isExtendedLeave, leaveType } = normalizeDateRange(leave.startDate, leave.endDate);
  return { ...leave, durationDays, isExtendedLeave, leaveType };
}

// POST /api/leave/preview-impact
// Previews how many appointments and patients are affected before applying leave
exports.previewLeaveImpact = async (req, res) => {
  try {
    let { doctorId, startDate, endDate } = req.body;

    if (req.user.role === 'Doctor') {
      const doc = await Doctor.findOne({ userId: req.user._id });
      if (!doc) {
        return res.status(404).json({
          success: false,
          message: 'Doctor profile not found for authenticated user',
          data: null,
        });
      }
      doctorId = doc._id;
    }

    if (doctorId && isReception(req.user) && !(await availableDoctor(req.user,doctorId))) return res.status(403).json({message:'Doctor outside your shift'});
    if (!doctorId || !startDate) {
      return res.status(400).json({
        success: false,
        message: 'Doctor and Start Date are required to preview impact',
        data: null,
      });
    }

    const { start, end, durationDays, isExtendedLeave, leaveType } = normalizeDateRange(startDate, endDate);

    if (!Number.isFinite(durationDays) || end < start) {
      return res.status(400).json({
        success: false,
        message: 'Choose valid leave dates with the end on or after the start.',
        data: null,
      });
    }

    // Check existing active leave collisions
    const existingLeave = await DoctorLeave.findOne({
      doctorId,
      status: 'Active',
      $or: [
        { startDate: { $lte: end }, endDate: { $gte: start } },
      ],
    });

    const affectedAppointments = await Appointment.find({
      doctorId,
      appointmentDate: { $gte: start, $lte: end },
      status: { $in: ['Pending', 'Confirmed', 'CheckedIn', 'NoResponse'] },
    })
      .populate({
        path: 'patientId',
        select: 'gender age contact',
        populate: { path: 'userId', select: 'name email phone' },
      })
      .lean();

    return res.status(200).json({
      success: true,
      message: 'Leave impact preview generated successfully',
      data: {
        durationDays,
        isExtendedLeave,
        leaveType,
        hasCollision: !!existingLeave,
        collisionLeave: existingLeave,
        affectedCount: affectedAppointments.length,
        affectedAppointments: affectedAppointments.map((appt) => ({
          _id: appt._id,
          date: appt.appointmentDate,
          symptoms: appt.symptoms,
          ticketNumber: appt.walkinTicketNumber,
          queuePosition: appt.queuePosition,
          status: appt.status,
          patientName: appt.patientId?.userId?.name || 'Registered Patient',
          patientPhone: appt.patientId?.userId?.phone || appt.patientId?.contact || 'N/A',
        })),
      },
    });
  } catch (error) {
    console.error('Error in previewLeaveImpact:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error generating leave impact preview',
      data: null,
    });
  }
};

// POST /api/leave/apply
// Applies leave, auto-cancels affected appointments, and generates patient notifications
exports.applyLeave = async (req, res) => {
  try {
    let { doctorId, startDate, endDate, reason } = req.body;

    if (req.user.role === 'Doctor') {
      const doc = await Doctor.findOne({ userId: req.user._id });
      if (!doc) {
        return res.status(404).json({
          success: false,
          message: 'Doctor profile not found for authenticated user',
          data: null,
        });
      }
      doctorId = doc._id;
    }

    if (doctorId && isReception(req.user) && !(await availableDoctor(req.user,doctorId))) return res.status(403).json({message:'Doctor outside your shift'});
    if (!doctorId || !startDate) {
      return res.status(400).json({
        success: false,
        message: 'Doctor and Start Date are required',
        data: null,
      });
    }

    const doctor = await Doctor.findById(doctorId).populate('userId', 'name');
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found',
        data: null,
      });
    }

    const { start, end, durationDays, isExtendedLeave, leaveType } = normalizeDateRange(startDate, endDate);

    if (!Number.isFinite(durationDays) || end < start) {
      return res.status(400).json({
        success: false,
        message: 'Choose valid leave dates with the end on or after the start.',
        data: null,
      });
    }

    // Check for collision with active leave
    const existingLeave = await DoctorLeave.findOne({
      doctorId,
      status: 'Active',
      $or: [
        { startDate: { $lte: end }, endDate: { $gte: start } },
      ],
    });

    if (existingLeave) {
      return res.status(400).json({
        success: false,
        message: `Doctor already has an active leave scheduled from ${existingLeave.startDate.toLocaleDateString()} to ${existingLeave.endDate.toLocaleDateString()}`,
        data: null,
      });
    }

    // Find and cancel affected appointments
    const affectedAppointments = await Appointment.find({
      doctorId,
      appointmentDate: { $gte: start, $lte: end },
      status: { $in: ['Pending', 'Confirmed', 'CheckedIn', 'NoResponse'] },
    }).populate('patientId');

    const doctorName = doctor.userId?.name || 'Your Doctor';
    const cleanReason = (reason && reason.trim()) ? reason.trim() : 'Scheduled Clinical Leave';

    const cancellationNotices = [];
    for (const appt of affectedAppointments) {
      appt.status = 'CancelledDueToDoctorLeave';
      appt.cancellationReason = `Doctor on leave: ${cleanReason}`;
      await appt.save();

      // Create notification for patient
      const patientUserId = appt.patientId?.userId;
      if (patientUserId) {
        const apptDateStr = new Date(appt.appointmentDate).toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });

        const noticeId = createHash('sha256').update(appt._id + '/DoctorLeave').digest('hex').slice(0, 24);
        await Notification.updateOne({ _id: noticeId }, { $setOnInsert: {
          recipientId: patientUserId,
          title: 'Appointment Cancelled — Doctor on Leave',
          message: `Your appointment with ${doctorName} on ${apptDateStr} has been cancelled because the doctor is on ${cleanReason}. Please reschedule your consultation at your convenience.`,
          type: 'DoctorLeave',
          smsStatus: 'Pending',
          relatedAppointmentId: appt._id,
          actionUrl: '/patient/book',
        } }, { upsert: true });
        cancellationNotices.push(noticeId);
      }
    }

    // Create DoctorLeave record
    const leaveRecord = await DoctorLeave.create({
      doctorId,
      startDate: start,
      endDate: end,
      reason: cleanReason,
      leaveType,
      isExtendedLeave,
      status: 'Active',
      affectedCount: affectedAppointments.length,
      affectedAppointmentIds: affectedAppointments.map((a) => a._id),
      appliedByRole: req.user.role,
      appliedByUserId: req.user._id,
    });

    // Each queued notice is durable before contacting the provider. The scheduler also drains the queue.
    if (cancellationNotices.length) {
      dispatchLeaveCancellations(cancellationNotices).catch(error => console.error('Leave SMS dispatch failed:', error.message));
    }

    // Log hospital activity
    const operatorName = req.user.name || doctorName;
    activityService.logActivity({
      userId: req.user._id,
      userName: operatorName,
      userRole: req.user.role,
      action: 'LEAVE_SCHEDULED',
      category: 'Leave',
      description: `${operatorName} scheduled leave for Dr. ${doctorName} (${start.toLocaleDateString()} → ${end.toLocaleDateString()}, ${durationDays} days). ${affectedAppointments.length} appointments cancelled.`,
      metadata: { leaveId: leaveRecord._id, doctorId, affectedCount: affectedAppointments.length, durationDays },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Doctor leave registered successfully. ${affectedAppointments.length} affected patient appointment(s) have been cancelled and notified.`,
      data: leaveRecord,
    });
  } catch (error) {
    console.error('Error applying leave:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while applying doctor leave',
      data: null,
    });
  }
};

// GET /api/leave/my
// Returns all leave applications for the authenticated doctor
exports.getMyLeaves = async (req, res) => {
  try {
    const doc = await Doctor.findOne({ userId: req.user._id });
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Doctor profile not found for authenticated user',
        data: [],
      });
    }

    const leaves = await DoctorLeave.find({ doctorId: doc._id })
      .sort({ startDate: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      message: 'Leaves fetched successfully',
      data: leaves.map(withLeaveDuration),
    });
  } catch (error) {
    console.error('Error in getMyLeaves:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error fetching leaves',
      data: [],
    });
  }
};

// GET /api/leave/all
// Admin overview of all doctor leaves hospital-wide
exports.getAllLeaves = async (req, res) => {
  try {
    const leaves = await DoctorLeave.find(await doctorScope(req.user))
      .populate({
        path: 'doctorId',
        populate: [
          { path: 'userId', select: 'name email phone' },
          { path: 'departmentId', select: 'departmentName' },
        ],
      })
      .populate('appliedByUserId', 'name role')
      .sort({ startDate: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      message: 'All hospital doctor leaves fetched successfully',
      data: leaves.map(withLeaveDuration),
    });
  } catch (error) {
    console.error('Error in getAllLeaves:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error fetching hospital leaves',
      data: [],
    });
  }
};

// PATCH /api/leave/:id/cancel
// Revokes/cancels a scheduled doctor leave
exports.cancelLeave = async (req, res) => {
  try {
    const leave = await DoctorLeave.findById(req.params.id);
    if (!leave) {
      return res.status(404).json({
        success: false,
        message: 'Leave record not found',
        data: null,
      });
    }

    if (isReception(req.user) && !(await availableDoctor(req.user,leave.doctorId))) return res.status(403).json({message:'Doctor outside your shift'});
    // Authorization check: Admin or the doctor who applied
    if (req.user.role === 'Doctor') {
      const doc = await Doctor.findOne({ userId: req.user._id });
      if (!doc || !leave.doctorId.equals(doc._id)) {
        return res.status(403).json({
          success: false,
          message: 'You can only cancel your own leaves',
          data: null,
        });
      }
    }

    leave.status = 'Cancelled';
    await leave.save();

    // Log hospital activity
    const operatorName = req.user.name || 'Authorized Staff';
    activityService.logActivity({
      userId: req.user._id,
      userName: operatorName,
      userRole: req.user.role,
      action: 'LEAVE_REVOKED',
      category: 'Leave',
      description: `${operatorName} revoked doctor leave for period ${new Date(leave.startDate).toLocaleDateString()} → ${new Date(leave.endDate).toLocaleDateString()}. Specialist schedule reactivated.`,
      metadata: { leaveId: leave._id, doctorId: leave.doctorId },
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Doctor leave revoked successfully',
      data: leave,
    });
  } catch (error) {
    console.error('Error cancelling leave:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error cancelling leave',
      data: null,
    });
  }
};

// GET /api/leave/doctor/:doctorId/active
// Public/Patient route: Returns active upcoming leave ranges for a doctor
exports.getDoctorActiveLeaves = async (req, res) => {
  try {
    const { doctorId } = req.params;
    const startOfToday = hospitalMidnight(new Date());

    const leaves = await DoctorLeave.find({
      doctorId,
      status: 'Active',
      endDate: { $gte: startOfToday },
    })
      .sort({ startDate: 1 })
      .lean();

    const formatted = leaves.map(withLeaveDuration).map((l) => ({
      _id: l._id,
      startDate: l.startDate,
      endDate: l.endDate,
      reason: l.reason,
      leaveType: l.leaveType,
      isExtendedLeave: l.isExtendedLeave,
      durationDays: l.durationDays,
    }));

    // Check if any active leave is an extended leave (>= 7 days)
    const hasExtendedLeave = formatted.some((l) => l.isExtendedLeave);
    const activeExtendedLeave = formatted.find((l) => l.isExtendedLeave) || null;

    return res.status(200).json({
      success: true,
      message: 'Active doctor leaves fetched',
      data: {
        leaves: formatted,
        hasExtendedLeave,
        activeExtendedLeave,
      },
    });
  } catch (error) {
    console.error('Error in getDoctorActiveLeaves:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error fetching doctor leave calendar',
      data: { leaves: [], hasExtendedLeave: false, activeExtendedLeave: null },
    });
  }
};
