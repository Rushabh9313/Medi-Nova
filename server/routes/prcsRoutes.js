const express = require('express');
const router = express.Router();
const prcsController = require('../controllers/prcsController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Administrative PRCS Operations (Fairness constraint: Risk score exposed ONLY to follow-up)
router.get('/roster', protect, authorize('Reception'), prcsController.getFollowUpRoster);
router.post('/dispatch-reminders', protect, authorize('Reception'), prcsController.dispatchReminders);
router.patch('/call-outcome/:appointmentId', protect, authorize('Reception'), prcsController.recordCallOutcome);

// Patient / Receptionist Attendance Confirmation
router.patch('/patient-confirm/:appointmentId', protect, authorize('Patient', 'Reception'), prcsController.patientSelfConfirm);

module.exports = router;
