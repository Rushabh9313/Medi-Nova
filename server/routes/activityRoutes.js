const express = require('express');
const router = express.Router();
const activityController = require('../controllers/activityController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.get('/stream', protect, authorize('Admin'), activityController.getActivityStream);

module.exports = router;
