const Appointment = require('../models/Appointment');
const NoShowPrediction = require('../models/NoShowPrediction');
const Notification = require('../models/Notification');
const Patient = require('../models/Patient');
const aiService = require('../services/aiService');
const activityService = require('../services/activityService');

/**
 * PRCS (Predictive Reminder & Confirmation System) Controller
 * Enforces PRD Section 4.5 & Fairness Constraint:
 * Predictive No-Show Risk scores are stored in NoShowPrediction and exposed
 * ONLY to the administrative follow-up queue. Risk scores NEVER automatically
 * cancel or alter the queue position of any patient.
 */

// 1. Get PRCS Follow-Up Roster with No-Show Risk Calculations
exports.getFollowUpRoster = async (req, res) => {
  try {
    // Look for appointments scheduled from start of today onwards, plus any pending
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const appointments = await Appointment.find({
      $or: [
        { appointmentDate: { $gte: today } },
        { status: { $in: ['Pending', 'NoResponse'] } },
      ],
    })
      .populate({
        path: 'patientId',
        populate: { path: 'userId', select: 'name email phone' },
      })
      .populate({
        path: 'doctorId',
        populate: [
          { path: 'userId', select: 'name email phone' },
          { path: 'departmentId', select: 'departmentName' },
        ],
      })
      .sort({ appointmentDate: 1 });

    const roster = [];
    let highRiskCount = 0;
    let mediumRiskCount = 0;
    let lowRiskCount = 0;
    let remindersSentCount = 0;
    let confirmedCount = 0;

    for (const appt of appointments) {
      if (!appt.patientId) continue;

      let prediction = await NoShowPrediction.findOne({ appointmentId: appt._id });

      // Compute lead time in days
      const createdDate = appt.createdAt || new Date();
      const apptDate = new Date(appt.appointmentDate);
      const leadTimeDays = Math.max(
        0,
        Math.round((apptDate.getTime() - new Date(createdDate).getTime()) / (1000 * 60 * 60 * 24))
      );
      const dayOfWeek = apptDate.getDay();

      // Count past no-shows for this patient
      const pastNoShowCount = await Appointment.countDocuments({
        patientId: appt.patientId._id,
        _id: { $ne: appt._id },
        status: 'NoResponse',
      });

      if (!prediction) {
        // Compute predictive no-show risk score via Python microservice / local statistical model
        const aiRisk = await aiService.predictNoShowRisk({
          patientId: appt.patientId._id,
          leadTimeDays,
          dayOfWeek,
          pastNoShowCount,
        });

        prediction = new NoShowPrediction({
          appointmentId: appt._id,
          patientId: appt.patientId._id,
          riskScore: aiRisk.riskScore,
          riskTier: aiRisk.riskTier,
          confirmationStatus: appt.status === 'Confirmed' ? 'Confirmed' : 'NoResponse',
          remindersDispatched: [],
        });
        await prediction.save();
      }

      if (prediction.riskTier === 'High') highRiskCount++;
      else if (prediction.riskTier === 'Medium') mediumRiskCount++;
      else lowRiskCount++;

      if (prediction.reminderSent || prediction.remindersDispatched?.length > 0) {
        remindersSentCount++;
      }

      if (appt.status === 'Confirmed' || prediction.confirmationStatus === 'Confirmed') {
        confirmedCount++;
      }

      roster.push({
        appointment: appt,
        prediction,
        leadTimeDays,
        dayOfWeek,
        pastNoShowCount,
      });
    }

    // Sort roster by risk score descending (High Risk first for reception prioritisation)
    roster.sort((a, b) => (b.prediction.riskScore || 0) - (a.prediction.riskScore || 0));

    res.json({
      success: true,
      data: roster,
      stats: {
        totalFollowUps: roster.length,
        highRisk: highRiskCount,
        mediumRisk: mediumRiskCount,
        lowRisk: lowRiskCount,
        remindersSent: remindersSentCount,
        confirmed: confirmedCount,
      },
    });
  } catch (error) {
    console.error('Error in getFollowUpRoster:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve follow-up roster: ' + error.message,
    });
  }
};

// 2. Dispatch Automated Reminders (T-2 Days and Day-Of) & Re-evaluate Risk
exports.dispatchReminders = async (req, res) => {
  try {
    const now = new Date();
    const twoDaysLater = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    twoDaysLater.setHours(23, 59, 59, 999);

    // Find appointments from now up to 2 days ahead that are not completed/cancelled
    const upcoming = await Appointment.find({
      appointmentDate: { $gte: new Date(now.getTime() - 12 * 60 * 60 * 1000), $lte: twoDaysLater },
      status: { $in: ['Pending', 'NoResponse', 'Confirmed'] },
    })
      .populate({
        path: 'patientId',
        populate: { path: 'userId', select: 'name email phone' },
      })
      .populate({
        path: 'doctorId',
        populate: { path: 'userId', select: 'name' },
      });

    let dispatchedCount = 0;
    const dispatchedDetails = [];

    for (const appt of upcoming) {
      if (!appt.patientId || !appt.patientId.userId) continue;

      const apptDate = new Date(appt.appointmentDate);
      const hoursUntil = (apptDate.getTime() - now.getTime()) / (1000 * 60 * 60);

      let stage = 'T-2 Days';
      if (hoursUntil <= 24) {
        stage = 'Day-Of';
      }

      let prediction = await NoShowPrediction.findOne({ appointmentId: appt._id });
      if (!prediction) {
        const leadTimeDays = Math.max(0, Math.round(hoursUntil / 24));
        const aiRisk = await aiService.predictNoShowRisk({
          patientId: appt.patientId._id,
          leadTimeDays,
          dayOfWeek: apptDate.getDay(),
          pastNoShowCount: 0,
        });

        prediction = new NoShowPrediction({
          appointmentId: appt._id,
          patientId: appt.patientId._id,
          riskScore: aiRisk.riskScore,
          riskTier: aiRisk.riskTier,
          remindersDispatched: [],
        });
      }

      // Check if this specific stage was already dispatched
      const alreadySent = prediction.remindersDispatched.some((r) => r.stage === stage);
      if (!alreadySent) {
        prediction.remindersDispatched.push({
          stage,
          sentAt: new Date(),
          channel: 'SMS + In-App Notification',
        });
        prediction.reminderSent = true;
        await prediction.save();

        // Create In-App Notification simulation
        const patientName = appt.patientId.userId.name;
        const doctorName = appt.doctorId?.userId?.name || 'Specialist';
        const formattedDate = apptDate.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        });

        await Notification.create({
          recipientId: appt.patientId.userId._id,
          title: `Appointment Reminder (${stage})`,
          message: `Hello ${patientName}, this is a reminder for your consultation with Dr. ${doctorName} on ${formattedDate}. Please verify your attendance in the patient portal.`,
          type: 'PRCSReminder',
          relatedAppointmentId: appt._id,
          actionUrl: '/patient/appointments',
        });

        dispatchedCount++;
        dispatchedDetails.push({
          patient: patientName,
          stage,
          riskTier: prediction.riskTier,
          appointmentDate: appt.appointmentDate,
        });
      }
    }

    activityService.logActivity({
      userId: req.user?._id,
      userName: req.user?.name || 'PRCS Engine',
      userRole: req.user?.role || 'Admin',
      action: 'PRCS_REMINDER_DISPATCHED',
      category: 'PRCS',
      description: `PRCS reminder engine executed: ${dispatchedCount} automated notifications sent for upcoming consultations.`,
      metadata: { dispatchedCount, details: dispatchedDetails },
      req,
    });

    res.json({
      success: true,
      message: `PRCS reminder engine executed: ${dispatchedCount} reminders dispatched across upcoming visits.`,
      dispatchedCount,
      details: dispatchedDetails,
    });
  } catch (error) {
    console.error('Error in dispatchReminders:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to dispatch reminders: ' + error.message,
    });
  }
};

// 3. Record Receptionist Call Outcome
exports.recordCallOutcome = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { outcome, notes } = req.body;

    if (!['Confirmed', 'Cancelled', 'Unreachable'].includes(outcome)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid outcome. Must be Confirmed, Cancelled, or Unreachable.',
      });
    }

    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found.',
      });
    }

    let prediction = await NoShowPrediction.findOne({ appointmentId });
    if (!prediction) {
      prediction = new NoShowPrediction({
        appointmentId,
        patientId: appointment.patientId,
      });
    }

    prediction.callOutcome = outcome;
    prediction.callNotes = notes || '';
    prediction.calledBy = req.user?._id;
    prediction.calledAt = new Date();

    if (outcome === 'Confirmed') {
      prediction.confirmationStatus = 'Confirmed';
      appointment.status = 'Confirmed';
    } else if (outcome === 'Cancelled') {
      prediction.confirmationStatus = 'Cancelled';
      appointment.status = 'CancelledByAdmin';
      appointment.cancellationReason = notes || 'Cancelled following PRCS follow-up call';
    } else if (outcome === 'Unreachable') {
      prediction.confirmationStatus = 'NoResponse';
      appointment.status = 'NoResponse';
    }

    await prediction.save();
    await appointment.save();

    // Log hospital activity
    activityService.logActivity({
      userId: req.user?._id,
      userName: req.user?.name || 'Reception Staff',
      userRole: req.user?.role || 'Admin',
      action: 'PRCS_CALL_LOGGED',
      category: 'PRCS',
      description: `Follow-up call recorded for appointment. Outcome: '${outcome}'. Notes: "${notes || 'No specific notes recorded'}"`,
      metadata: { appointmentId, outcome, notes },
      req,
    });

    res.json({
      success: true,
      message: `Call outcome successfully recorded as '${outcome}'.`,
      data: {
        appointmentId,
        callOutcome: outcome,
        appointmentStatus: appointment.status,
      },
    });
  } catch (error) {
    console.error('Error in recordCallOutcome:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to record call outcome: ' + error.message,
    });
  }
};

// 4. Patient 1-Click Self-Confirmation
exports.patientSelfConfirm = async (req, res) => {
  try {
    const { appointmentId } = req.params;

    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found.',
      });
    }

    // If patient is confirming, verify ownership
    if (req.user?.role === 'patient') {
      const patient = await Patient.findOne({ userId: req.user._id });
      if (!patient || String(appointment.patientId) !== String(patient._id)) {
        return res.status(403).json({
          success: false,
          message: 'Unauthorized: You can only confirm your own appointments.',
        });
      }
    }

    appointment.status = 'Confirmed';
    await appointment.save();

    let prediction = await NoShowPrediction.findOne({ appointmentId });
    if (!prediction) {
      prediction = new NoShowPrediction({
        appointmentId,
        patientId: appointment.patientId,
      });
    }
    prediction.confirmationStatus = 'Confirmed';
    prediction.callOutcome = 'Confirmed';
    prediction.callNotes = 'Patient self-confirmed attendance via portal';
    await prediction.save();

    // Log hospital activity
    activityService.logActivity({
      userId: req.user?._id,
      userName: req.user?.name || 'Patient',
      userRole: req.user?.role || 'Patient',
      action: 'PATIENT_CONFIRMED',
      category: 'Clinical',
      description: `Patient self-confirmed attendance for consultation (Appointment ID: ${appointmentId}).`,
      metadata: { appointmentId },
      req,
    });

    res.json({
      success: true,
      message: 'Appointment attendance confirmed! We look forward to your consultation.',
      data: {
        appointmentId,
        status: appointment.status,
      },
    });
  } catch (error) {
    console.error('Error in patientSelfConfirm:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to confirm appointment: ' + error.message,
    });
  }
};
