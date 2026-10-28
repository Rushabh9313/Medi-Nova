const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const prescriptionController = require('../controllers/prescriptionController');

// Autocomplete routes (accessible to authenticated users)
router.get('/medicines', protect, prescriptionController.searchMedicines);
router.get('/lab-tests', protect, prescriptionController.searchLabTests);

// Patient routes
router.get('/my', protect, authorize('Patient'), prescriptionController.getMyPrescriptions);

// Doctor routes
router.post('/', protect, authorize('Doctor', 'Admin'), prescriptionController.createPrescription);
router.get('/doctor', protect, authorize('Doctor'), prescriptionController.getDoctorPrescriptions);

// Appointment specific
router.get('/appointment/:appointmentId', protect, prescriptionController.getPrescriptionByAppointment);

// Admin routes
router.get('/', protect, authorize('Admin'), prescriptionController.getAllPrescriptions);

module.exports = router;
