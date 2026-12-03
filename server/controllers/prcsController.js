const { doctorScope } = require('../services/doctorRoster');
const Appointment = require('../models/Appointment');
const NoShowPrediction = require('../models/NoShowPrediction');
const { dispatch } = require('../services/reminderService');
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

    const cutoff = new Date(Date.now() - Number(process.env.PRCS_RESPONSE_HOURS || 4) * 3600000);
    const eligible = await NoShowPrediction.distinct('appointmentId', {
      'remindersDispatched.sentAt': { $lte: cutoff }, confirmationStatus: 'NoResponse',
    });
    const appointments = await Appointment.find({
      ...await doctorScope(req.user), appointmentDate: { $gte: today },
      $or: [
        { _id: { $in: eligible }, status: { $in: ['Pending', 'NoResponse'] } },
        { rescheduleRequestedAt: { $ne: null }, status: { $in: ['Pending', 'NoResponse', 'Confirmed'] } },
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
        appointmentDate: { $lt: today },
        status: 'NoShow',
      });

      if (!prediction) continue;
      if (prediction.riskScore == null || !prediction.scoredAt) {
        // Compute predictive no-show risk score via Python microservice / local statistical model
        const aiRisk = await aiService.predictNoShowRisk({
          patientId: appt.patientId._id,
          leadTimeDays,
          dayOfWeek,
          pastNoShowCount,
        });

        prediction.scoredAt = new Date();
        prediction.riskScore = aiRisk.riskScore;
        prediction.riskTier = aiRisk.riskTier;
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
    const dispatchedCount = await dispatch(new Date(), await doctorScope(req.user));
    res.json({ success: true, message: 'Reminder run complete', dispatchedCount, data: { dispatchedCount } });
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

    const appointment = await Appointment.findOne({_id:appointmentId, ...await doctorScope(req.user)});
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

    if (!['Pending','NoResponse','Confirmed'].includes(appointment.status)) {
      return res.status(409).json({ success: false, message: 'Follow-up is closed for this visit', data: null });
    }
    prediction.callOutcome = outcome;
    prediction.callNotes = notes || '';
    prediction.calledBy = req.user?._id;
    prediction.calledAt = new Date();

    if (outcome === 'Confirmed') {
      appointment.rescheduleRequestedAt = undefined;
      prediction.confirmationStatus = 'Confirmed';
      appointment.status = 'Confirmed';
    } else if (outcome === 'Cancelled') {
      appointment.rescheduleRequestedAt = undefined;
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

    const appointment = await Appointment.findOne({_id:appointmentId, ...await doctorScope(req.user)});
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found.',
      });
    }

    // If patient is confirming, verify ownership
    if (req.user?.role === 'Patient') {
      const patient = await Patient.findOne({ userId: req.user._id });
      if (!patient || String(appointment.patientId) !== String(patient._id)) {
        return res.status(403).json({
          success: false,
          message: 'Unauthorized: You can only confirm your own appointments.',
        });
      }
    }

    if (!['Pending', 'NoResponse', 'Confirmed'].includes(appointment.status)) {
      return res.status(409).json({ success: false, message: 'This visit can no longer be confirmed', data: null });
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
