const mongoose = require('mongoose');
require('dotenv').config({ path: './.env' });
const Appointment = require('./models/Appointment');
const Doctor = require('./models/Doctor');
const User = require('./models/User');

async function clean() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB');

  // 1. Remove old mock test appointments before Oct 20, 2026
  const cutoff = new Date('2026-10-20');
  const removedOld = await Appointment.deleteMany({ appointmentDate: { $lt: cutoff } });
  console.log(`Removed ${removedOld.deletedCount} old test appointments before Oct 20.`);

  // 2. On Dr. Ravi Shah today, let's keep clean:
  // - 1 CheckedIn patient: Second Patient (Token 1)
  // - 1 Emergency patient: Sunita Rao (Token 2)
  // - 1 Normal patient: Rohan Sharma (Token 3)
  // - 1 Walk-in patient: Ramesh Patel (Token 4)
  // Remove any redundant Sunita Rao duplicates or extra Rohan Sharma duplicates
  const sunitaAppts = await Appointment.find({ symptoms: /compound fracture/i }).sort({ createdAt: 1 });
  if (sunitaAppts.length > 1) {
    for (let i = 1; i < sunitaAppts.length; i++) {
      await Appointment.findByIdAndDelete(sunitaAppts[i]._id);
      console.log(`Deleted duplicate Sunita Rao test appointment ${sunitaAppts[i]._id}`);
    }
  }

  const rohanAppts = await Appointment.find({ symptoms: /knee swelling/i }).sort({ createdAt: 1 });
  if (rohanAppts.length > 1) {
    for (let i = 1; i < rohanAppts.length; i++) {
      await Appointment.findByIdAndDelete(rohanAppts[i]._id);
      console.log(`Deleted duplicate walkin test appointment ${rohanAppts[i]._id}`);
    }
  }

  // 3. Re-index queue positions cleanly for each doctor on each date
  const allActive = await Appointment.find({ status: { $ne: 'CancelledByPatient' } })
    .populate('doctorId')
    .sort({ appointmentDate: 1, createdAt: 1 });

  const doctorDateGroups = {};
  for (const appt of allActive) {
    const dId = appt.doctorId?._id?.toString() || 'unknown';
    const dateStr = appt.appointmentDate ? appt.appointmentDate.toISOString().split('T')[0] : 'nodate';
    const key = `${dId}_${dateStr}`;
    if (!doctorDateGroups[key]) doctorDateGroups[key] = [];
    doctorDateGroups[key].push(appt);
  }

  for (const [key, appts] of Object.entries(doctorDateGroups)) {
    // Sort: CheckedIn first, then Emergency, then Normal/Walkin
    appts.sort((a, b) => {
      const aScore = a.status === 'CheckedIn' ? 0 : (a.appointmentType === 'Emergency' || a.isEmergency) ? 1 : 2;
      const bScore = b.status === 'CheckedIn' ? 0 : (b.appointmentType === 'Emergency' || b.isEmergency) ? 1 : 2;
      return aScore - bScore;
    });

    for (let i = 0; i < appts.length; i++) {
      const appt = appts[i];
      appt.queuePosition = i + 1;
      if (appt.appointmentType === 'Emergency' || appt.isEmergency) {
        appt.walkinTicketNumber = `EMG-${i + 1 < 10 ? '0' + (i + 1) : i + 1}`;
      } else if (appt.appointmentType === 'Walkin') {
        appt.walkinTicketNumber = `WLK-${i + 1 < 10 ? '0' + (i + 1) : i + 1}`;
      }
      await appt.save();
    }
  }

  console.log('Queue re-indexing completed.');
  process.exit(0);
}

clean().catch((e) => {
  console.error(e);
  process.exit(1);
});
