const {doctorScope,isReception} = require('../services/doctorRoster');
const Appointment = require('../models/Appointment');
async function billScope(user) {
  if (!isReception(user)) return {};
  return {appointmentId: {$in: await Appointment.distinct('_id', await doctorScope(user))}};
}
const express = require('express');
const Bill = require('../models/Bill');
const { protect, authorize } = require('../middleware/authMiddleware');
const router = express.Router();
router.use(protect, authorize('Admin'));

router.get('/', async (req, res, next) => {
  try {
    const bills = await Bill.find(await billScope(req.user)).sort({ generatedAt: -1 }).populate({
      path: 'appointmentId', select: 'patientId doctorId appointmentDate',
      populate: [
        { path: 'patientId', select: 'userId', populate: { path: 'userId', select: 'name' } },
        { path: 'doctorId', select: 'userId specialization', populate: { path: 'userId', select: 'name' } },
      ],
    }).populate('recordedBy', 'name').lean();
    res.json({ success: true, message: 'Consultation invoices', data: bills });
  } catch (error) { next(error); }
});
router.patch('/:id/pay', authorize('Reception'), async (req, res, next) => {
  try {
    const method = req.body.paymentMethod;
    if (!['Cash', 'Card', 'UPI', 'Insurance'].includes(method)) return res.status(400).json({ success: false, message: 'Choose a payment method', data: null });
    const bill = await Bill.findOneAndUpdate({ ...await billScope(req.user), _id: req.params.id, paymentStatus: 'Pending' },
      { paymentStatus: 'Paid', paymentMethod: method, paidAt: new Date(), recordedBy: req.user._id }, { new: true });
    if (!bill) return res.status(409).json({ success: false, message: 'Invoice is no longer pending', data: null });
    await require('../services/activityService').logActivity({req,userId:req.user._id,userName:req.user.name,userRole:'Admin',category:'Administrative',action:'PAYMENT_RECORDED',description:'Recorded '+method+' payment of INR '+bill.amount,metadata:{billId:bill._id,appointmentId:bill.appointmentId}});
    res.json({ success: true, message: 'Payment recorded', data: bill });
  } catch (error) { next(error); }
});
module.exports = router;
