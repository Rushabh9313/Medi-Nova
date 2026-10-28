const express = require('express');
const {
  registerUser,
  loginUser,
  createReceptionist,
  getAllAdmins,
  changePassword,
} = require('../controllers/authController');
const { protect, authorize } = require('../middleware/authMiddleware');
const {
  registerValidation,
  loginValidation,
  createAdminValidation,
  changePasswordValidation,
  handleValidationErrors,
} = require('../middleware/validators/authValidators');

const router = express.Router();

router.post('/register', registerValidation, handleValidationErrors, registerUser);
router.post('/login', loginValidation, handleValidationErrors, loginUser);

router.post(
  '/admins',
  protect,
  authorize('Admin'),
  createAdminValidation,
  handleValidationErrors,
  createReceptionist
);

router.get(
  '/admins',
  protect,
  authorize('Admin'),
  getAllAdmins
);

router.post(
  '/change-password',
  protect,
  changePasswordValidation,
  handleValidationErrors,
  changePassword
);

router.get('/me', protect, (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Authenticated user fetched',
    data: { user: req.user },
  });
});

// Example role-protected routes
router.get('/admin-only', protect, authorize('Admin'), (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Admin access granted',
    data: { user: req.user },
  });
});

router.get('/doctor-or-admin', protect, authorize('Doctor', 'Admin'), (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Doctor or Admin access granted',
    data: { user: req.user },
  });
});

module.exports = router;
