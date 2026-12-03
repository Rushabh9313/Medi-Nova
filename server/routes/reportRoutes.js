const {doctorScope,isReception} = require('../services/doctorRoster');
const express = require('express');
const Bill = require('../models/Bill');
const Appointment = require('../models/Appointment');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect);
const timezone = 'Asia/Kolkata';
const dayMs = 86400000;
function paidDuring(range) {
  return {
    paymentStatus: 'Paid',
    $or: [{ paidAt: range }, { paidAt: null, updatedAt: range }],
  };
}
function startOfDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const utc = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(+utc) || utc.toISOString().slice(0, 10) !== value) return null;
  return new Date(value + 'T00:00:00+05:30');
}

router.get('/operations', authorize('Admin'), async (req, res, next) => {
  try {
    const start = startOfDay(req.query.date);
    if (!start) return res.status(400).json({ message: 'Choose a valid report date' });
    const range = { $gte: start, $lt: new Date(+start + dayMs) };
    const scope = await doctorScope(req.user);
    const shiftFilter = isReception(req.user) ? [
      { $lookup: { from: Appointment.collection.name, localField: 'appointmentId', foreignField: '_id', as: 'visit' } },
      { $match: { 'visit.doctorId': scope.doctorId } },
    ] : [];
    const [attendance, invoices, collections] = await Promise.all([
      Appointment.aggregate([{ $match: { ...scope, appointmentDate: range } },
        { $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      Bill.aggregate([{ $match: { generatedAt: range } }, ...shiftFilter,
        { $group: { _id: '$paymentStatus', count: { $sum: 1 }, amount: { $sum: '$amount' } } }, { $sort: { _id: 1 } }]),
      Bill.aggregate([{ $match: paidDuring(range) }, ...shiftFilter,
        {$group:{_id:{$ifNull:['$paymentMethod','Unspecified']},count:{$sum:1},amount:{$sum:'$amount'},
          estimated:{$sum:{$cond:[{$eq:[{$ifNull:['$paidAt',null]},null]},1,0]}}}}]),
    ]);
    res.json({ data: { attendance, invoices, collections } });
  } catch (err) { next(err); }
});

router.get('/financial', authorize('SuperAdmin'), async (req, res, next) => {
  try {
    const { period, grouping } = req.query;
    const monthly = grouping === 'month';
    if (typeof period !== 'string' || !['day','month'].includes(grouping) ||
        !(monthly ? /^\d{4}$/ : /^\d{4}-(0[1-9]|1[0-2])$/).test(period)) {
      return res.status(400).json({ message: 'Choose a month for daily totals or a year for monthly totals' });
    }
    const start = startOfDay(period + (monthly ? '-01-01' : '-01'));
    const nextDate = new Date(period + (monthly ? '-01-01' : '-01') + 'T00:00:00Z');
    nextDate.setUTCMonth(nextDate.getUTCMonth() + (monthly ? 12 : 1));
    const range = { $gte: start, $lt: startOfDay(nextDate.toISOString().slice(0,10)) };
    const dateKey = field => ({ $dateToString: { date: field, timezone, format: monthly ? '%Y-%m' : '%Y-%m-%d' } });
    const sum = { count: { $sum: 1 }, amount: { $sum: '$amount' } };
    const [issued, collections] = await Promise.all([
      Bill.aggregate([{ $match: { generatedAt: range } }, { $facet: {
        trend: [{ $group: { _id: dateKey('$generatedAt'), ...sum } }],
        status: [{ $group: { _id: '$paymentStatus', ...sum } }],
        doctors: [
          { $lookup: { from: 'appointments', localField: 'appointmentId', foreignField: '_id', as: 'visit' } },
          { $group: { _id: { $first: '$visit.doctorId' }, ...sum } },
          { $lookup: { from: 'doctors', localField: '_id', foreignField: '_id', as: 'doctor' } },
          { $lookup: { from: 'users', localField: 'doctor.userId', foreignField: '_id', as: 'user' } },
          { $project: { _id: 0, label: { $ifNull: [{ $first: '$user.name' }, 'Unknown doctor'] }, count: 1, amount: 1 } },
          { $sort: { amount: -1 } },
        ],
      } }]),
      Bill.aggregate([{ $match: paidDuring(range) },
        { $set: { collectionDate: { $ifNull: ['$paidAt','$updatedAt'] } } },
        { $facet: {
          trend: [{ $group: { _id: dateKey('$collectionDate'), ...sum } }],
          methods: [{ $group: { _id: { $ifNull: ['$paymentMethod','Unspecified'] }, ...sum } }],
          estimatedDates: [{ $match: { paidAt: null } }, { $count: 'count' }],
        } }]),
    ]);
    res.json({ data: { issued: issued[0].trend, status: issued[0].status, doctors: issued[0].doctors,
      collected: collections[0].trend, methods: collections[0].methods,
      estimatedDates: collections[0].estimatedDates[0]?.count || 0 } });
  } catch (err) { next(err); }
});
module.exports = router;
