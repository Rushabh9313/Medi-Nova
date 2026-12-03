const express = require('express');
const { shiftHours } = require('../services/doctorRoster');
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

router.patch('/admins/:id/retire', protect, authorize('SuperAdmin'), async (req,res,next) => {
  try {
    const staff = await require('../models/Admin').findOne({userId:req.params.id,isSuperAdmin:false});
    if (!staff) return res.status(404).json({message:'Reception account not found'});
    await require('../models/User').updateOne({_id:staff.userId,role:'Admin'},{$set:{status:'Inactive'}});
    await require('../services/activityService').logActivity({req,userId:req.user._id,userName:req.user.name,userRole:'Admin',category:'Administrative',action:'STAFF_REMOVED',description:'Deactivated reception account '+staff.adminId});
    res.json({success:true});
  } catch(error) {next(error);}
});
router.post('/register', registerValidation, handleValidationErrors, registerUser);
router.post('/login', loginValidation, handleValidationErrors, loginUser);

router.post(
  '/admins',
  protect,
  authorize('SuperAdmin'),
  createAdminValidation,
  handleValidationErrors,
  createReceptionist
);

router.get(
  '/admins',
  protect,
  authorize('SuperAdmin'),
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
    data: { user: { ...req.user.toObject(), adminId: req.user.adminId, isSuperAdmin: req.user.isSuperAdmin, shift: req.user.shift, shiftHours: shiftHours(req.user.shift), mustChangePassword: req.user.mustChangePassword } },
  });
});

// Example role-protected routes
router.get('/admin-only', protect, authorize('Admin'), (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Admin access granted',
    data: { user: { ...req.user.toObject(), adminId: req.user.adminId, isSuperAdmin: req.user.isSuperAdmin, shift: req.user.shift, mustChangePassword: req.user.mustChangePassword } },
  });
});

router.get('/doctor-or-admin', protect, authorize('Doctor', 'Admin'), (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Doctor or Admin access granted',
    data: { user: { ...req.user.toObject(), adminId: req.user.adminId, isSuperAdmin: req.user.isSuperAdmin, shift: req.user.shift, mustChangePassword: req.user.mustChangePassword } },
  });
});

module.exports = router;
