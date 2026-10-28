const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const appointmentController = require('../controllers/appointmentController');

router.get('/queue-preview', protect, appointmentController.getQueuePreview);
router.post('/', protect, authorize('Patient'), appointmentController.bookAppointment);
router.get('/my', protect, authorize('Patient'), appointmentController.getMyAppointments);
router.get('/doctor/booked-dates', protect, authorize('Doctor'), appointmentController.getBookedDatesForDoctor);
router.get('/doctor', protect, authorize('Doctor'), appointmentController.getDoctorAppointments);
router.get('/all', protect, authorize('Admin'), appointmentController.getAllAppointments);
router.post('/walkin', protect, authorize('Admin', 'Doctor'), appointmentController.bookWalkinOrEmergency);
router.patch('/:id/escalate-emergency', protect, authorize('Admin', 'Doctor'), appointmentController.escalateAppointmentToEmergency);
router.get('/patients/search', protect, authorize('Admin', 'Doctor'), appointmentController.searchPatientsForWalkin);
router.patch('/:id/cancel', protect, authorize('Patient'), appointmentController.cancelAppointment);
router.patch('/:id/status', protect, authorize('Doctor', 'Admin'), appointmentController.updateAppointmentStatus);

module.exports = router;
