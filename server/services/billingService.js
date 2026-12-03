const Bill = require('../models/Bill');
const Doctor = require('../models/Doctor');

async function ensureBill(appointment) {
  const doctor = await Doctor.findById(appointment.doctorId).select('consultationFee').lean();
  if (!doctor) return;
  await Bill.updateOne({ appointmentId: appointment._id }, {
    $setOnInsert: {
      amount: doctor.consultationFee, invoiceNumber: 'MN-' + appointment._id,
      generatedAt: appointment.finishedAt || appointment.updatedAt || new Date(),
    },
  }, { upsert: true });
}
module.exports = { ensureBill };
