const express = require('express');
const router = express.Router();
const doctorController = require('../controllers/doctorController');

const { protect, authorize } = require('../middleware/authMiddleware');
const Doctor = require('../models/Doctor');
const User = require('../models/User');
router.patch('/:id/retire', protect, authorize('SuperAdmin'), async (req,res,next) => {
  try {
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) return res.status(404).json({message:'Doctor not found'});
    await User.updateOne({_id:doctor.userId,role:'Doctor'},{$set:{status:'Inactive'}});
    await require('../services/activityService').logActivity({req,userId:req.user._id,userName:req.user.name,userRole:'Admin',category:'Administrative',action:'DOCTOR_REMOVED',description:'Removed doctor from active roster',metadata:{doctorId:doctor._id}});
    return res.json({success:true,message:'Doctor removed from the active roster'});
  } catch(error) { next(error); }
});
router.use((req,res,next)=>req.headers.authorization ? protect(req,res,next) : next());
router.get('/', doctorController.getDoctors);
router.get('/:id', doctorController.getDoctorById);

module.exports = router;
