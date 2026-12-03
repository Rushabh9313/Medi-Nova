const { hospitalDateKey, hospitalDayRange, hospitalMidnight } = require('../services/hospitalDate');
const { doctorScope, isReception, availableDoctor } = require('../services/doctorRoster');
const Appointment = require('../models/Appointment');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const DoctorLeave = require('../models/DoctorLeave');
const User = require('../models/User');
const bcrypt = require('bcryptjs');
const activityService = require('../services/activityService');
const { notifyBooking } = require('../services/reminderService');

const sanitize = (str) => {
  if (typeof str !== 'string') return str;
  return str.trim().replace(/[<>]/g, '');
};

const { activeStatuses, calculateEstimatedWindow } = require('../services/queueService');

async function canManageDoctor(user, doctorId) {
  return user.role === 'Admin' ? availableDoctor(user, doctorId) : Boolean(await Doctor.exists({ _id: doctorId, userId: user._id }));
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

    const doctor = await Doctor.findById(doctorId).populate('userId', 'name status');
    if (!doctor || doctor.userId?.status === "Inactive") {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found',
        data: null,
      });
    }

    if (isReception(req.user) && !(await availableDoctor(req.user,doctorId))) return res.status(403).json({message:'Doctor outside your shift'});
    const targetDate = new Date(date);
    if (isNaN(targetDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date parameter',
        data: null,
      });
    }

    const { startOfDay, endOfDay } = hospitalDayRange(targetDate);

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

    const queue = await Appointment.find({
      doctorId,
      appointmentDate: { $gte: startOfDay, $lte: endOfDay },
      status: { $in: activeStatuses },
    }).sort({ queuePosition: -1 }).select('estimatedWindowStart estimatedWindowEnd').lean();
    const count = queue.length;
    const nextQueuePosition = count + 1;
    const { windowStart, windowEnd, avgMinutes } = calculateEstimatedWindow(
      startOfDay,
      doctor.shiftStart,
      doctor.avgConsultationTime,
      nextQueuePosition
    );

    const last = queue[0];
    if (last?.estimatedWindowEnd) {
      const previousDuration = +last.estimatedWindowEnd - +last.estimatedWindowStart;
      windowStart.setTime(+last.estimatedWindowEnd);
      windowEnd.setTime(+windowStart + (previousDuration > 0 ? previousDuration : avgMinutes * 60000));
    }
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
    } = req.body;

    if (!doctorId || !appointmentDate) {
      return res.status(400).json({
        success: false,
        message: 'Please provide doctorId and appointmentDate',
        data: null,
      });
    }

    const doctor = await Doctor.findById(doctorId).populate('userId', 'name status');
    if (!doctor || doctor.userId?.status === "Inactive") {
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
    const startOfToday = hospitalMidnight(new Date());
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
    const { startOfDay, endOfDay } = hospitalDayRange(date);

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
      status: { $in: activeStatuses },
    });

    const queuePosition = activeCount + 1;
    const { windowStart, windowEnd } = calculateEstimatedWindow(
      startOfDay,
      doctor.shiftStart,
      doctor.avgConsultationTime,
      queuePosition
    );

    const appointment = await Appointment.create({
      patientId: patient._id,
      doctorId,
      appointmentDate: date,
      symptoms: sanitize(symptoms || ''),
      aiDepartment: aiDepartment ? sanitize(aiDepartment) : undefined,
      aiPriority: ['Low', 'Medium', 'High', 'Emergency'].includes(aiPriority) ? aiPriority : 'Low',
      aiRecommendation: aiRecommendation ? sanitize(aiRecommendation) : undefined,
      appointmentType: 'Normal',
      queuePosition,
      estimatedWindowStart: windowStart,
      estimatedWindowEnd: windowEnd,
      status: 'Pending',
    });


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
      action: 'APPOINTMENT_BOOKED',
      category: 'Clinical',
      description: `${req.user?.name || populated?.patientId?.userId?.name || 'Patient'} booked OPD appointment with Dr. ${doctor.userId?.name || 'Specialist'} (Token #${queuePosition}, Priority: ${appointment.aiPriority}).`,
      metadata: { appointmentId: appointment._id, token: queuePosition, urgency: appointment.aiPriority },
      req,
    });

    // The booking is already saved. A notification failure must not prompt a second booking.
    try {
      await notifyBooking(populated);
    } catch (error) {
      console.error('Booking notification failed for appointment', appointment.id, error.name);
    }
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
    if (!doctor || doctor.userId?.status === "Inactive") {
      return res.status(200).json({ success: true, message: 'Fetched appointments', data: [] });
    }

    const { date } = req.query;
    let query = { doctorId: doctor._id };

    if (date) {
      const targetDate = new Date(date);
      const { startOfDay, endOfDay } = hospitalDayRange(targetDate);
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

    if (!['Pending', 'Confirmed', 'NoResponse'].includes(appointment.status)) {
      return res.status(409).json({ success: false, message: 'This visit can no longer be cancelled', data: null });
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
    if (req.user.role === 'Doctor' && (status === 'CheckedIn' || checkedIn !== undefined)) {
      return res.status(403).json({ message: 'Reception staff handle check-in' });
    }

    const validStatuses = ['Pending', 'Confirmed', 'CancelledByPatient', 'NoResponse', 'NoShow', 'CheckedIn', 'Completed'];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status value', data: null });
    }

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found', data: null });
    }

    if (!(await canManageDoctor(req.user, appointment.doctorId))) return res.status(403).json({ success: false, message: 'Access denied', data: null });
    if ((appointment.status === 'Completed' || appointment.status.startsWith('Cancelled') || appointment.status === 'NoShow') && status !== appointment.status) {
      return res.status(409).json({ success: false, message: 'Closed visits cannot be reopened. Register a new walk-in for a returning patient.', data: null });
    }
    if (status === 'NoShow' && (!['Pending','Confirmed','NoResponse'].includes(appointment.status) || +new Date() < +(appointment.estimatedWindowEnd || appointment.appointmentDate))) {
      return res.status(409).json({ success: false, message: 'Attendance can be marked missed after the expected visit window', data: null });
    }
    const newCheckIn = status === 'CheckedIn' && !appointment.checkedIn;
    if (status) appointment.status = status;
    if (typeof checkedIn === 'boolean') appointment.checkedIn = checkedIn;
    if (status === 'CheckedIn') appointment.checkedIn = true;

    await appointment.save();
    if(newCheckIn) await activityService.logActivity({req,userId:req.user._id,userName:req.user.name,userRole:req.user.role,category:'Queue',action:'PATIENT_CHECK_IN',description:'Checked in patient for consultation',metadata:{appointmentId:appointment._id,doctorId:appointment.doctorId}});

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
    if (!doctor || doctor.userId?.status === "Inactive") {
      return res.status(200).json({ success: true, message: 'No doctor found', data: [] });
    }

    const appointments = await Appointment.find({
      doctorId: doctor._id,
      status: { $in: activeStatuses },
    }).select('appointmentDate status queuePosition').lean();

    const dateMap = {};
    for (const appt of appointments) {
      if (!appt.appointmentDate) continue;
      const dateKey = hospitalDateKey(appt.appointmentDate);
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
    Object.assign(query, await doctorScope(req.user));
    if (doctorId) query.doctorId = await availableDoctor(req.user,doctorId) ? doctorId : {$in:[]};

    if (date) {
      const targetDate = new Date(date);
      const { startOfDay, endOfDay } = hospitalDayRange(targetDate);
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

    const doctor = await Doctor.findById(doctorId).populate('userId', 'name status');
    if (!doctor || doctor.userId?.status === "Inactive") {
      return res.status(404).json({ success: false, message: 'Doctor not found', data: null });
    }

    const date = new Date(appointmentDate);
    if (isNaN(date.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid appointmentDate', data: null });
    }

    if (!(await canManageDoctor(req.user, doctorId))) return res.status(403).json({ success: false, message: 'Access denied', data: null });
    const { startOfDay, endOfDay } = hospitalDayRange(date);
    if (await DoctorLeave.exists({ doctorId, status: 'Active', startDate: { $lte: endOfDay }, endDate: { $gte: startOfDay } })) {
      return res.status(409).json({ success: false, message: 'Doctor is on leave', data: null });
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

      const cleanPhone = sanitize(patientPhone || '');
      let user = cleanPhone ? await User.findOne({ phone: cleanPhone, role: 'Patient' }) : null;

      if (!user) {
        const dummyEmail = `walkin_${Date.now()}_${Math.floor(Math.random() * 1000)}@medinova.local`;
        const hashedPassword = await bcrypt.hash(require('crypto').randomUUID(), 10);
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


    const activeCount = await Appointment.countDocuments({
      doctorId,
      appointmentDate: { $gte: startOfDay, $lte: endOfDay },
      status: { $in: activeStatuses },
    });

    const isEmergency = appointmentType === 'Emergency';
    const initialPosition = activeCount + 1;
    const { windowStart, windowEnd } = calculateEstimatedWindow(
      startOfDay,
      doctor.shiftStart,
      doctor.avgConsultationTime,
      initialPosition
    );

    const ticket = await require('../services/queueService').nextTicket(doctorId, startOfDay, initialPosition);
    const ticketNumber = isEmergency
      ? `EMG-${String(ticket).padStart(2, '0')}`
      : `WLK-${String(ticket).padStart(2, '0')}`;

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

    if (!(await canManageDoctor(req.user, appointment.doctorId))) return res.status(403).json({ success: false, message: 'Access denied', data: null });
    if (!['Pending','Confirmed','NoResponse'].includes(appointment.status)) {
      return res.status(409).json({ success: false, message: 'Only waiting visits can be escalated', data: null });
    }
    appointment.appointmentType = 'Emergency';
    appointment.isEmergency = true;
    appointment.aiPriority = 'Emergency';
    await appointment.save();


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
