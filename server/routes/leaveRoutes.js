const express = require('express');
const router = express.Router();
const leaveController = require('../controllers/leaveController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Public/Patient endpoint to check doctor's leave calendar and extended leave notices
router.get('/doctor/:doctorId/active', leaveController.getDoctorActiveLeaves);

// Protected routes
router.use(protect);

// Preview impact before applying leave (Doctor or Admin)
router.post('/preview-impact', authorize('Doctor', 'Admin'), leaveController.previewLeaveImpact);

// Apply leave (Doctor or Admin)
router.post('/apply', authorize('Doctor', 'Admin'), leaveController.applyLeave);

// Doctor: get own leaves
router.get('/my', authorize('Doctor'), leaveController.getMyLeaves);

// Admin: get all leaves
router.get('/all', authorize('Admin'), leaveController.getAllLeaves);

// Cancel/Revoke leave (Doctor or Admin)
router.patch('/:id/cancel', authorize('Doctor', 'Admin'), leaveController.cancelLeave);

module.exports = router;
