const Doctor = require('../models/Doctor');
const Leave = require('../models/DoctorLeave');

const shifts = {
  Morning: [420, 900], Evening: [900, 1380], Night: [1380, 420], General: [540, 1080],
};
function shiftHours(shift) {
  if (!Object.hasOwn(shifts, shift)) return undefined;
  const clock = minutes => [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, '0')).join(':');
  return shifts[shift].map(clock).join('–') + ' IST';
}
function minutes(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return NaN;
  return Number(match[1]) * 60 + Number(match[2]);
}
function intervals(start, end) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start === end) return [];
  return start < end ? [[start, end]] : [[start, 1440], [0, end]];
}
function overlapsShift(doctor, shift) {
  const schedule = shifts[shift];
  if (!schedule) return false;
  const hours = intervals(minutes(doctor.shiftStart), minutes(doctor.shiftEnd));
  return intervals(...schedule).some(([a,b]) => hours.some(([c,d]) => a < d && c < b));
}
function isReception(user) { return user?.role === 'Admin' && !user.isSuperAdmin; }
async function roster(user, query = {}, date) {
  if (date) {
    const start=new Date(date+'T00:00:00+05:30');
    if(!Number.isFinite(+start))return [];
    const end=new Date(+start+86400000);
    const absent=await Leave.distinct('doctorId',{status:'Active',startDate:{$lt:end},endDate:{$gte:start}});
    query={...query,_id:{$nin:absent}};
  }
  const doctors = await Doctor.find(query).populate('userId','name email phone status').populate('departmentId','departmentName description').lean();
  return doctors.filter(d => d.userId && d.userId.status !== 'Inactive' && (!isReception(user) || overlapsShift(d,user.shift)));
}
async function doctorScope(user) {
  if (!isReception(user)) return {};
  const doctors = await roster(user);
  return {doctorId: {$in: doctors.map(d=>d._id)}};
}
async function availableDoctor(user, id) {
  return (await roster(user, {_id:id})).length > 0;
}
module.exports = {roster, doctorScope, isReception, availableDoctor, overlapsShift, shiftHours};
