const Appointment = require('../models/Appointment');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const DoctorLeave = require('../models/DoctorLeave');
const User = require('../models/User');
const bcrypt = require('bcryptjs');
const activityService = require('../services/activityService');

const sanitize = (str) => {
  if (typeof str !== 'string') return str;
  return str.trim().replace(/[<>]/g, '');
};

function parseShiftStart(shiftStartStr) {
  if (!shiftStartStr) return { hours: 9, minutes: 0 };
  const clean = shiftStartStr.toString().trim();
  if (clean.includes(':')) {
    const parts = clean.split(':');
    return {
      hours: parseInt(parts[0], 10) || 9,
      minutes: parseInt(parts[1], 10) || 0,
    };
  }
  const hours = parseInt(clean, 10);
  return {
    hours: isNaN(hours) ? 9 : hours,
    minutes: 0,
  };
}

function calculateEstimatedWindow(targetDate, shiftStartStr, avgMinutes, queuePosition) {
  const { hours, minutes } = parseShiftStart(shiftStartStr);
  const duration = typeof avgMinutes === 'number' && avgMinutes > 0 ? avgMinutes : 15;
  const offsetMinutes = Math.max(0, queuePosition - 1) * duration;

  const windowStart = new Date(targetDate);
  windowStart.setHours(hours, minutes + offsetMinutes, 0, 0);

  const windowEnd = new Date(windowStart.getTime() + duration * 60 * 1000);

  return { windowStart, windowEnd, avgMinutes: duration };
}

// Recalculates and shifts queue when an emergency appointment is inserted or escalated
async function shiftQueueForEmergency(doctorId, targetDate, emergencyAppointmentId) {
  const doctor = await Doctor.findById(doctorId);
  if (!doctor) return;

  const startOfDay = new Date(targetDate);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(targetDate);
  endOfDay.setHours(23, 59, 59, 999);

  const allActive = await Appointment.find({
    doctorId,
    appointmentDate: { $gte: startOfDay, $lte: endOfDay },
    status: { $ne: 'CancelledByPatient' },
  }).sort({ queuePosition: 1, createdAt: 1 });

  const completed = allActive.filter((a) => a.status === 'Completed');
  const checkedIn = allActive.filter(
    (a) => a.status === 'CheckedIn' && !a._id.equals(emergencyAppointmentId)
  );
  const emergencyAppts = allActive.filter(
    (a) =>
      (a.appointmentType === 'Emergency' || a.isEmergency || a._id.equals(emergencyAppointmentId)) &&
      a.status !== 'Completed' &&
      a.status !== 'CheckedIn'
  );
  const regularAppts = allActive.filter(
    (a) =>
      a.appointmentType !== 'Emergency' &&
      !a.isEmergency &&
      !a._id.equals(emergencyAppointmentId) &&
      a.status !== 'Completed' &&
      a.status !== 'CheckedIn'
  );

  // Reorder uncompleted appointments:
  // 1. Any currently CheckedIn patients stay in consultation slot
  // 2. All Emergency patients (including the newly inserted emergency)
  // 3. Regular and Walk-in patients (preserving sequential order)
  const orderedUncompleted = [...checkedIn, ...emergencyAppts, ...regularAppts];

  const baseOffset = completed.length;
  for (let i = 0; i < orderedUncompleted.length; i++) {
    const appt = orderedUncompleted[i];
    const newPos = baseOffset + i + 1;
    const oldPos = appt.queuePosition;

    const { windowStart, windowEnd } = calculateEstimatedWindow(
      startOfDay,
      doctor.shiftStart,
      doctor.avgConsultationTime,
      newPos
    );

    const isShifted = oldPos !== undefined && oldPos !== null && oldPos < newPos;

    appt.queuePosition = newPos;
    appt.estimatedWindowStart = windowStart;
    appt.estimatedWindowEnd = windowEnd;

    if (isShifted) {
      appt.queueShifted = true;
      appt.shiftReason = 'Arrival window adjusted (+15m) due to urgent emergency clinical intake';
    }

    if (appt._id.equals(emergencyAppointmentId)) {
      appt.isEmergency = true;
      appt.appointmentType = 'Emergency';
      if (!appt.walkinTicketNumber) {
        appt.walkinTicketNumber = `EMG-${newPos < 10 ? '0' + newPos : newPos}`;
      }
    }

    await appt.save();
  }
}

// GET /api/appointments/queue-preview?doctorId=...&date=...
exports.getQueuePreview = async (req, res) => {
  try {
    const { doctorId, date } = req.query;

    if (!doctorId || !date) {
      return res.status(400).json({
        success: false,
        message: 'Please provide doctorId and date query parameters',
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

    const targetDate = new Date(date);
    if (isNaN(targetDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date parameter',
        data: null,
      });
    }

    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    // Check if doctor is on active leave on requested date
    const activeLeave = await DoctorLeave.findOne({
      doctorId,
      status: 'Active',
      startDate: { $lte: endOfDay },
      endDate: { $gte: startOfDay },
    });

    if (activeLeave) {
      return res.status(200).json({
        success: true,
        message: 'Doctor is on scheduled leave on this date',
        data: {
          doctorId: doctor._id,
          doctorName: doctor.userId ? doctor.userId.name : 'Medical Specialist',
          isOnLeave: true,
          leaveReason: activeLeave.reason,
          leaveStartDate: activeLeave.startDate,
          leaveEndDate: activeLeave.endDate,
          isExtendedLeave: activeLeave.isExtendedLeave,
          shiftStart: doctor.shiftStart,
          shiftEnd: doctor.shiftEnd,
          avgConsultationTime: doctor.avgConsultationTime,
          currentBookings: 0,
          nextQueuePosition: 0,
          estimatedWindowStart: null,
          estimatedWindowEnd: null,
        },
      });
    }

    const count = await Appointment.countDocuments({
      doctorId,
      appointmentDate: { $gte: startOfDay, $lte: endOfDay },
      status: { $ne: 'CancelledByPatient' },
    });

    const nextQueuePosition = count + 1;
    const { windowStart, windowEnd, avgMinutes } = calculateEstimatedWindow(
      startOfDay,
      doctor.shiftStart,
      doctor.avgConsultationTime,
      nextQueuePosition
    );

    return res.status(200).json({
      success: true,
      message: 'Queue preview calculated successfully',
      data: {
        doctorId: doctor._id,
        doctorName: doctor.userId ? doctor.userId.name : 'Medical Specialist',
        shiftStart: doctor.shiftStart,
        shiftEnd: doctor.shiftEnd,
        avgConsultationTime: avgMinutes,
        currentBookings: count,
        nextQueuePosition,
        estimatedWindowStart: windowStart,
        estimatedWindowEnd: windowEnd,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error calculating queue preview',
      data: null,
    });
  }
};

// POST /api/appointments
exports.bookAppointment = async (req, res) => {
  try {
    const {
      doctorId,
      appointmentDate,
      symptoms,
      aiDepartment,
      aiPriority,
      aiRecommendation,
      appointmentType = 'Normal',
    } = req.body;

    if (!doctorId || !appointmentDate) {
      return res.status(400).json({
        success: false,
        message: 'Please provide doctorId and appointmentDate',
        data: null,
      });
    }

    const doctor = await Doctor.findById(doctorId).populate('userId', 'name');
    if (!doctor) {
      return res.status(400).json({
        success: false,
        message: 'Invalid doctorId — doctor does not exist',
        data: null,
      });
    }

    const date = new Date(appointmentDate);
    if (isNaN(date.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid appointmentDate',
        data: null,
      });
    }

    // Ensure appointment is not in the past (allow today onwards)
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (date < startOfToday) {
      return res.status(400).json({
        success: false,
        message: 'appointmentDate cannot be in the past',
        data: null,
      });
    }

    // Resolve or create patient profile for logged-in user
    const userId = req.user && (req.user._id || req.user.id);
    let patient = await Patient.findOne({ userId });
    if (!patient) {
      // Auto-provision patient record if missing
      const approxDob = new Date();
      approxDob.setFullYear(approxDob.getFullYear() - 30);
      patient = await Patient.create({
        userId,
        dob: approxDob,
        gender: 'Other',
        bloodGroup: 'Unknown',
      });
    }

    // Calculate dynamic queue position & window
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    // Reject booking if doctor is on scheduled leave
    const activeLeave = await DoctorLeave.findOne({
      doctorId,
      status: 'Active',
      startDate: { $lte: endOfDay },
      endDate: { $gte: startOfDay },
    });

    if (activeLeave) {
      return res.status(400).json({
        success: false,
        message: `Dr. ${doctor.userId?.name || 'Specialist'} is on scheduled leave (${activeLeave.reason}) on this date. Please choose an alternate date.`,
        data: null,
      });
    }

    const activeCount = await Appointment.countDocuments({
      doctorId,
      appointmentDate: { $gte: startOfDay, $lte: endOfDay },
      status: { $ne: 'CancelledByPatient' },
    });

    const queuePosition = activeCount + 1;
    const { windowStart, windowEnd } = calculateEstimatedWindow(
      startOfDay,
      doctor.shiftStart,
      doctor.avgConsultationTime,
      queuePosition
    );

    const isEmergency = appointmentType === 'Emergency' || aiPriority === 'Emergency';
    const appointment = await Appointment.create({
      patientId: patient._id,
      doctorId,
      appointmentDate: date,
      symptoms: sanitize(symptoms || ''),
      aiDepartment: aiDepartment ? sanitize(aiDepartment) : undefined,
      aiPriority: ['Low', 'Medium', 'High', 'Emergency'].includes(aiPriority) ? aiPriority : 'Low',
      aiRecommendation: aiRecommendation ? sanitize(aiRecommendation) : undefined,
      appointmentType: isEmergency ? 'Emergency' : appointmentType,
      isEmergency,
      walkinTicketNumber: isEmergency ? `EMG-${queuePosition < 10 ? '0' + queuePosition : queuePosition}` : undefined,
      queuePosition,
      estimatedWindowStart: windowStart,
      estimatedWindowEnd: windowEnd,
      status: 'Pending',
    });

    if (isEmergency) {
      await shiftQueueForEmergency(doctorId, date, appointment._id);
    }

    const populated = await Appointment.findById(appointment._id)
      .populate({
        path: 'doctorId',
        populate: [
          { path: 'userId', select: 'name email phone' },
          { path: 'departmentId', select: 'departmentName description' },
        ],
      })
      .populate({
        path: 'patientId',
        populate: { path: 'userId', select: 'name email phone' },
      });

    // Log hospital activity
    activityService.logActivity({
      userId: req.user?._id,
      userName: req.user?.name || populated?.patientId?.userId?.name || 'Patient',
      userRole: req.user?.role || 'Patient',
      action: isEmergency ? 'EMERGENCY_ESCALATION' : 'APPOINTMENT_BOOKED',
      category: isEmergency ? 'Queue' : 'Clinical',
      description: `${req.user?.name || populated?.patientId?.userId?.name || 'Patient'} booked OPD appointment with Dr. ${doctor.userId?.name || 'Specialist'} (Token #${queuePosition}, Priority: ${appointment.aiPriority}).`,
      metadata: { appointmentId: appointment._id, token: queuePosition, urgency: appointment.aiPriority },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Appointment booked successfully! Your Queue Token is #${populated.queuePosition}`,
      data: {
        appointment: populated,
        queuePosition: populated.queuePosition,
        estimatedWindowStart: populated.estimatedWindowStart,
        estimatedWindowEnd: populated.estimatedWindowEnd,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error during appointment booking: ' + error.message,
      data: null,
    });
  }
};

// GET /api/appointments/my
exports.getMyAppointments = async (req, res) => {
  try {
    const userId = req.user && (req.user._id || req.user.id);
    const patient = await Patient.findOne({ userId });
    if (!patient) {
      return res.status(200).json({ success: true, message: 'Fetched appointments', data: [] });
    }

    const appointments = await Appointment.find({ patientId: patient._id })
      .sort({ appointmentDate: -1, queuePosition: 1 })
      .populate({
        path: 'doctorId',
        populate: [
          { path: 'userId', select: 'name email phone' },
          { path: 'departmentId', select: 'departmentName description' },
        ],
      })
      .lean();

    return res.status(200).json({
      success: true,
      message: 'Fetched appointments',
      data: appointments,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error fetching appointments',
      data: null,
    });
  }
};

// GET /api/appointments/doctor
exports.getDoctorAppointments = async (req, res) => {
  try {
    const userId = req.user && (req.user._id || req.user.id);
    const doctor = await Doctor.findOne({ userId });
    if (!doctor) {
      return res.status(200).json({ success: true, message: 'Fetched appointments', data: [] });
    }

    const { date } = req.query;
    let query = { doctorId: doctor._id };

    if (date) {
      const targetDate = new Date(date);
      const startOfDay = new Date(targetDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(targetDate);
      endOfDay.setHours(23, 59, 59, 999);
      query.appointmentDate = { $gte: startOfDay, $lte: endOfDay };
    }

    const appointments = await Appointment.find(query)
      .sort({ appointmentDate: 1, queuePosition: 1 })
      .populate({
        path: 'patientId',
        populate: { path: 'userId', select: 'name email phone' },
      })
      .lean();

    return res.status(200).json({
      success: true,
      message: 'Fetched doctor appointments',
      data: appointments,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error fetching doctor appointments',
      data: null,
    });
  }
};

// PATCH /api/appointments/:id/cancel
exports.cancelAppointment = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user && (req.user._id || req.user.id);
    const patient = await Patient.findOne({ userId });

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found', data: null });
    }

    // Patients can only cancel their own appointments
    if (req.user.role === 'Patient' && (!patient || !appointment.patientId.equals(patient._id))) {
      return res.status(403).json({ success: false, message: 'Access denied', data: null });
    }

    appointment.status = 'CancelledByPatient';
    await appointment.save();

    return res.status(200).json({
      success: true,
      message: 'Appointment cancelled successfully',
      data: appointment,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error cancelling appointment',
      data: null,
    });
  }
};

// PATCH /api/appointments/:id/status
exports.updateAppointmentStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, checkedIn } = req.body;

    const validStatuses = ['Pending', 'Confirmed', 'CancelledByPatient', 'NoResponse', 'CheckedIn', 'Completed'];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status value', data: null });
    }

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found', data: null });
    }

    if (status) appointment.status = status;
    if (typeof checkedIn === 'boolean') appointment.checkedIn = checkedIn;
    if (status === 'CheckedIn') appointment.checkedIn = true;

    await appointment.save();

    const populated = await Appointment.findById(appointment._id)
      .populate({
        path: 'patientId',
        populate: { path: 'userId', select: 'name email phone' },
      })
      .populate({
        path: 'doctorId',
        populate: { path: 'userId', select: 'name email phone' },
      });

    return res.status(200).json({
      success: true,
      message: 'Appointment status updated successfully',
      data: populated,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error updating appointment status',
      data: null,
    });
  }
};

// GET /api/appointments/doctor/booked-dates
exports.getBookedDatesForDoctor = async (req, res) => {
  try {
    const userId = req.user && (req.user._id || req.user.id);
    const doctor = await Doctor.findOne({ userId });
    if (!doctor) {
      return res.status(200).json({ success: true, message: 'No doctor found', data: [] });
    }

    const appointments = await Appointment.find({
      doctorId: doctor._id,
      status: { $ne: 'CancelledByPatient' },
    }).select('appointmentDate status queuePosition').lean();

    const dateMap = {};
    for (const appt of appointments) {
      if (!appt.appointmentDate) continue;
      const dateKey = new Date(appt.appointmentDate).toISOString().split('T')[0];
      if (!dateMap[dateKey]) {
        dateMap[dateKey] = { date: dateKey, count: 0, pending: 0, completed: 0 };
      }
      dateMap[dateKey].count += 1;
      if (appt.status === 'Completed') dateMap[dateKey].completed += 1;
      else dateMap[dateKey].pending += 1;
    }

    return res.status(200).json({
      success: true,
      message: 'Booked dates retrieved',
      data: Object.values(dateMap),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error fetching booked dates',
      data: null,
    });
  }
};

// GET /api/appointments/all (Admin / Hospital-wide)
exports.getAllAppointments = async (req, res) => {
  try {
    const { date, status, departmentId, doctorId } = req.query;
    let query = {};

    if (status) query.status = status;
    if (doctorId) query.doctorId = doctorId;

    if (date) {
      const targetDate = new Date(date);
      const startOfDay = new Date(targetDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(targetDate);
      endOfDay.setHours(23, 59, 59, 999);
      query.appointmentDate = { $gte: startOfDay, $lte: endOfDay };
    }

    const appointments = await Appointment.find(query)
      .sort({ appointmentDate: -1, queuePosition: 1 })
      .populate({
        path: 'doctorId',
        populate: [
          { path: 'userId', select: 'name email phone' },
          { path: 'departmentId', select: 'departmentName' },
        ],
      })
      .populate({
        path: 'patientId',
        populate: { path: 'userId', select: 'name email phone' },
      })
      .lean();

    return res.status(200).json({
      success: true,
      message: 'All appointments fetched',
      data: appointments,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error fetching hospital appointments',
      data: null,
    });
  }
};

// POST /api/appointments/walkin
// Book in-person Walk-in or Urgent Emergency intake from Reception desk
exports.bookWalkinOrEmergency = async (req, res) => {
  try {
    const {
      doctorId,
      appointmentDate = new Date(),
      appointmentType = 'Walkin',
      symptoms = 'Walk-in consultation',
      patientMode = 'existing',
      patientId,
      patientName,
      patientPhone,
      patientAge,
      patientGender,
    } = req.body;

    if (!doctorId) {
      return res.status(400).json({ success: false, message: 'Please select a doctor', data: null });
    }

    const doctor = await Doctor.findById(doctorId).populate('userId', 'name');
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found', data: null });
    }

    const date = new Date(appointmentDate);
    if (isNaN(date.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid appointmentDate', data: null });
    }

    let resolvedPatientId = patientId;

    if (patientMode === 'new' || !resolvedPatientId) {
      if (!patientName) {
        return res.status(400).json({
          success: false,
          message: 'Patient name is required for walk-in registration',
          data: null,
        });
      }

      const cleanPhone = sanitize(patientPhone || '9999999999');
      let user = await User.findOne({ phone: cleanPhone, role: 'Patient' });

      if (!user) {
        const dummyEmail = `walkin_${Date.now()}_${Math.floor(Math.random() * 1000)}@medinova.local`;
        const hashedPassword = await bcrypt.hash('Walkin@123', 10);
        user = await User.create({
          name: sanitize(patientName),
          email: dummyEmail,
          password: hashedPassword,
          phone: cleanPhone,
          role: 'Patient',
          status: 'Active',
        });
      }

      let patient = await Patient.findOne({ userId: user._id });
      if (!patient) {
        const ageNum = parseInt(patientAge, 10) || 30;
        const approxDob = new Date();
        approxDob.setFullYear(approxDob.getFullYear() - ageNum);
        patient = await Patient.create({
          userId: user._id,
          dob: approxDob,
          gender: ['Male', 'Female', 'Other'].includes(patientGender) ? patientGender : 'Other',
          bloodGroup: 'Unknown',
        });
      }
      resolvedPatientId = patient._id;
    }

    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const activeCount = await Appointment.countDocuments({
      doctorId,
      appointmentDate: { $gte: startOfDay, $lte: endOfDay },
      status: { $ne: 'CancelledByPatient' },
    });

    const isEmergency = appointmentType === 'Emergency';
    const initialPosition = activeCount + 1;
    const { windowStart, windowEnd } = calculateEstimatedWindow(
      startOfDay,
      doctor.shiftStart,
      doctor.avgConsultationTime,
      initialPosition
    );

    const ticketNumber = isEmergency
      ? `EMG-${initialPosition < 10 ? '0' + initialPosition : initialPosition}`
      : `WLK-${initialPosition < 10 ? '0' + initialPosition : initialPosition}`;

    const appointment = await Appointment.create({
      patientId: resolvedPatientId,
      doctorId,
      appointmentDate: date,
      symptoms: sanitize(symptoms || (isEmergency ? 'Urgent Emergency OPD Intake' : 'Walk-in OPD Consultation')),
      appointmentType: isEmergency ? 'Emergency' : 'Walkin',
      isEmergency,
      walkinTicketNumber: ticketNumber,
      queuePosition: initialPosition,
      estimatedWindowStart: windowStart,
      estimatedWindowEnd: windowEnd,
      status: 'Confirmed', // Walk-ins at reception are present in hospital
    });

    if (isEmergency) {
      await shiftQueueForEmergency(doctorId, date, appointment._id);
    }

    const populated = await Appointment.findById(appointment._id)
      .populate({
        path: 'doctorId',
        populate: [
          { path: 'userId', select: 'name email phone' },
          { path: 'departmentId', select: 'departmentName' },
        ],
      })
      .populate({
        path: 'patientId',
        populate: { path: 'userId', select: 'name email phone' },
      });

    // Log hospital activity
    const resolvedName = populated?.patientId?.userId?.name || patientName || 'Walk-in Patient';
    activityService.logActivity({
      userId: req.user?._id,
      userName: req.user?.name || 'Reception Desk',
      userRole: req.user?.role || 'Admin',
      action: isEmergency ? 'EMERGENCY_ESCALATION' : 'WALKIN_REGISTERED',
      category: 'Queue',
      description: isEmergency
        ? `Emergency intake registered for ${resolvedName} by Reception. Inserted as Token #${populated.queuePosition}.`
        : `Walk-in patient ${resolvedName} registered at desk (Token #${populated.walkinTicketNumber || populated.queuePosition}).`,
      metadata: { appointmentId: appointment._id, token: populated.queuePosition, ticket: populated.walkinTicketNumber },
      req,
    });

    return res.status(201).json({
      success: true,
      message: isEmergency
        ? `EMERGENCY Token #${populated.queuePosition} issued! Queue reprioritized.`
        : `Walk-in Token #${populated.queuePosition} generated successfully.`,
      data: populated,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error booking walk-in: ' + error.message,
      data: null,
    });
  }
};

// PATCH /api/appointments/:id/escalate-emergency
// Escalate a waiting patient to Emergency priority and shift live queue
exports.escalateAppointmentToEmergency = async (req, res) => {
  try {
    const { id } = req.params;
    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found', data: null });
    }

    appointment.appointmentType = 'Emergency';
    appointment.isEmergency = true;
    appointment.aiPriority = 'Emergency';
    await appointment.save();

    await shiftQueueForEmergency(appointment.doctorId, appointment.appointmentDate, appointment._id);

    const updated = await Appointment.findById(id)
      .populate({
        path: 'doctorId',
        populate: [
          { path: 'userId', select: 'name email phone' },
          { path: 'departmentId', select: 'departmentName' },
        ],
      })
      .populate({
        path: 'patientId',
        populate: { path: 'userId', select: 'name email phone' },
      });

    // Log hospital activity
    const patientName = updated?.patientId?.userId?.name || 'Patient';
    activityService.logActivity({
      userId: req.user?._id,
      userName: req.user?.name || 'Reception Staff',
      userRole: req.user?.role || 'Admin',
      action: 'EMERGENCY_ESCALATION',
      category: 'Queue',
      description: `${patientName} escalated to EMERGENCY priority. Reprioritized to live queue token #${updated.queuePosition}.`,
      metadata: { appointmentId: updated._id, token: updated.queuePosition },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Appointment escalated to Emergency. Shifted to Token #${updated.queuePosition} in live queue.`,
      data: updated,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error escalating appointment to emergency: ' + error.message,
      data: null,
    });
  }
};

// GET /api/appointments/patients/search?q=...
// Quick patient search for desk receptionist
exports.searchPatientsForWalkin = async (req, res) => {
  try {
    const query = req.query.q ? sanitize(req.query.q).trim() : '';
    if (!query || query.length < 2) {
      return res.status(200).json({ success: true, message: 'Type at least 2 chars', data: [] });
    }

    const regex = new RegExp(query, 'i');
    const users = await User.find({
      role: 'Patient',
      $or: [{ name: regex }, { phone: regex }, { email: regex }],
    }).select('name phone email').limit(15);

    const userIds = users.map((u) => u._id);
    const patients = await Patient.find({ userId: { $in: userIds } })
      .populate('userId', 'name phone email')
      .lean();

    const formatted = patients.map((p) => ({
      patientId: p._id,
      name: p.userId ? p.userId.name : 'Unknown Patient',
      phone: p.userId ? p.userId.phone : '',
      email: p.userId ? p.userId.email : '',
      age: p.age,
      gender: p.gender,
      bloodGroup: p.bloodGroup,
    }));

    return res.status(200).json({
      success: true,
      message: 'Patients found',
      data: formatted,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error searching patients: ' + error.message,
      data: null,
    });
  }
};
