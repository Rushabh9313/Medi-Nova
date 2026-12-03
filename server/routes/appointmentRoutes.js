const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const appointmentController = require('../controllers/appointmentController');

router.get('/queue-preview', protect, appointmentController.getQueuePreview);
router.post('/', protect, authorize('Patient'), appointmentController.bookAppointment);
router.get('/my', protect, authorize('Patient'), appointmentController.getMyAppointments);
router.get('/doctor/booked-dates', protect, authorize('Doctor'), appointmentController.getBookedDatesForDoctor);
router.get('/doctor', protect, authorize('Doctor'), appointmentController.getDoctorAppointments);
router.get('/all', protect, authorize('Reception'), appointmentController.getAllAppointments);
router.post('/walkin', protect, authorize('Reception'), appointmentController.bookWalkinOrEmergency);
router.patch('/:id/escalate-emergency', protect, authorize('Reception', 'Doctor'), appointmentController.escalateAppointmentToEmergency);
router.get('/patients/search', protect, authorize('Reception'), appointmentController.searchPatientsForWalkin);
router.patch('/:id/cancel', protect, authorize('Patient'), appointmentController.cancelAppointment);
router.patch('/:id/status', protect, authorize('Doctor', 'Reception'), appointmentController.updateAppointmentStatus);

module.exports = router;
