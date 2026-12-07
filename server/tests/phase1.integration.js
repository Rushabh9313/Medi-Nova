// Run from server with node --test tests/phase1.integration.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
require('dotenv').config();
process.env.JWT_SECRET = randomUUID();
process.env.SMS_PROVIDER = 'none';
process.env.SMTP_HOST = '';
const jwt = require('jsonwebtoken');
const app = require('../index');

test('Phase 1 patient, doctor and reception workflows', { timeout: 180000 }, async t => {
  const dbName = 'mn_' + randomUUID().replaceAll('-', '');
  await mongoose.connect(process.env.MONGO_URI, { dbName });
  assert.equal(mongoose.connection.name, dbName);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const api = async (token, method, path, body, expected = 200) => {
    const response = await fetch(base + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const json = await response.json();
    assert.equal(response.status, expected, method + ' ' + path + ': ' + json.message);
    return json;
  };
  try {
    await Promise.all(Object.values(mongoose.models).map(model => model.init()));
    const { User, Patient, Doctor, Department, Appointment, Notification } = mongoose.models;
    await t.test('registration accepts a leap-day birth and rejects impossible or future dates', async () => {
      const form = { role:'Patient', name:'Date Picker QA', email:'dates@example.test',
        phone:'9000000099', password:'TestDates123', gender:'Other' };
      for (const dob of ['2025-02-29', '2999-01-01']) {
        const rejected = await api(null, 'POST', '/auth/register', {...form, dob}, 400);
        assert.ok(rejected.errors.some(error => error.field === 'dob'));
      }
      const registered = await api(null, 'POST', '/auth/register', {...form, dob:'1996-02-29'}, 201);
      const saved = await Patient.findOne({userId:registered.data.user.id});
      assert.equal(saved.dob.toISOString().slice(0, 10), '1996-02-29');
    });
    await t.test('successful sign-ins and switching accounts preserve the login allowance', async () => {
      const password = 'TestSignIn123';
      const hash = await require('bcryptjs').hash(password, 4);
      for (const [role, staffId] of [['Patient'], ['Doctor'], ['Admin', 'ADM_QA1'], ['Admin', 'ADM_QA2']]) {
        const email = (staffId || role).toLowerCase() + '@signin.example.test';
        const user = await User.create({ name: 'Sign In QA', role, email, password: hash });
        if (staffId) {
          await mongoose.models.Admin.create({ userId: user._id, adminId: staffId, isSuperAdmin: staffId === 'ADM_QA2' });
        }
        const credentials = { email, password, adminId: staffId };
        const started = Date.now();
        for (let batch = 0; batch < 10; batch++) {
          await Promise.all(Array.from({ length: 10 }, () => api(null, 'POST', '/auth/login', credentials)));
        }
        t.diagnostic(`${staffId || role}: 100 successful logins in ${((Date.now() - started) / 1000).toFixed(1)}s`);
      }
      const missingPassword = { email: 'another@example.test' };
      for (let i = 0; i < 120; i++) {
        await api(null, 'POST', '/auth/login', missingPassword, 400);
      }
      const blocked = await fetch(base + '/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: ' ANOTHER@example.test ' }),
      });
      assert.equal(blocked.status, 429);
      const wait = Number(blocked.headers.get('Retry-After'));
      assert.ok(wait > 0 && wait <= 60);
      assert.match((await blocked.json()).message, new RegExp(wait + ' seconds?'));
      await api(null, 'POST', '/auth/login', { email: 'patient@signin.example.test', password });
    });
    await t.test('queue windows follow the hospital date across midnight in India', () => {
      const { calculateEstimatedWindow } = require('../services/queueService');
      const { hospitalDateKey } = require('../services/hospitalDate');
      const visit = new Date('2026-12-03T18:31:00Z');
      assert.equal(hospitalDateKey(visit), '2026-12-04');
      assert.equal(calculateEstimatedWindow(visit, '09:00', 15, 2).windowStart.toISOString(), '2026-12-04T03:45:00.000Z');
    });
    const department = await Department.create({ departmentName: 'Review Department', description: 'Synthetic clinic' });
    const makeUser = async (role, n) => {
      const user = await User.create({ name: role + n, email: role + n + '@example.test', password: 'unused', role });
      return { user, token: jwt.sign({ id: user.id }, process.env.JWT_SECRET) };
    };
    const admin = await makeUser('Admin', 1);
    await mongoose.models.Admin.create({userId: admin.user.id, adminId: 'ADM_002'});
    const head = await makeUser('Admin', 2);
    await mongoose.models.Admin.create({userId: head.user.id, adminId: 'ADM_001', isSuperAdmin: true});
    await api(admin.token,'GET','/reports/financial?period=2026&grouping=month',null,403);
    await api(head.token,'GET','/reports/financial?period=2026&grouping=month');
    await api(admin.token,'GET','/auth/admins',null,403);
    const staff = { name: 'Test Reception', email: 'reception@example.test', shift: 'Morning' };
    await api(admin.token,'POST','/auth/admins',staff,403);
    const created = (await api(head.token,'POST','/auth/admins',staff,201)).data.admin;
    assert.equal(created.shift,'Morning');
    assert.equal((await mongoose.models.Admin.findOne({adminId:created.adminId})).isSuperAdmin,false);
    await api(admin.token,'PATCH','/auth/admins/'+created.id+'/retire',{},403);
    await api(head.token,'PATCH','/auth/admins/'+created.id+'/retire',{});
    assert.equal((await User.findById(created.id)).status,'Inactive');
    await api(head.token,'POST','/appointments/walkin',{},403);
    const doctor = await makeUser('Doctor', 1);
    const otherDoctor = await makeUser('Doctor', 2);
    const specialist = await Doctor.create({ userId: doctor.user.id, departmentId: department.id, doctorId: 'D1', specialization: 'General', qualification: 'MBBS', consultationFee: 450, shiftStart: '09:00', shiftEnd: '17:00' });
    const night = await Doctor.create({userId:otherDoctor.user.id,departmentId:department.id,doctorId:'DN',specialization:'General',qualification:'MBBS',consultationFee:450,shiftStart:'23:00',shiftEnd:'07:00'});
    const {overlapsShift} = require('../services/doctorRoster');
    assert.equal((await api(admin.token,'GET','/auth/me')).data.user.shiftHours, '09:00–18:00 IST');
    assert.equal(require('../services/doctorRoster').shiftHours('Night'), '23:00–07:00 IST');
    assert.equal(overlapsShift(night,'Night'),true);
    assert.equal(overlapsShift(night,'Morning'),false);
    assert.equal(overlapsShift({shiftStart:'14:30',shiftEnd:'17:00'},'Morning'),true);
    assert.equal((await api(admin.token,'GET','/doctors')).data.some(d=>d._id===night.id),false);
    assert.equal((await api(head.token,'GET','/doctors')).data.length,2);
    await api(admin.token,'PATCH','/doctors/'+night.id+'/retire',{},403);
    await api(admin.token,'POST','/appointments/walkin',{doctorId:night.id},403);
    const Activity = mongoose.models.ActivityLog;
    for(const actor of [doctor,otherDoctor,admin,head]) await Activity.create({userId:actor.user.id,userName:actor.user.name,
      userRole:actor.user.role,category:'Administrative',action:'TEST',description:'Synthetic shift log'});
    assert.equal((await api(admin.token,'GET','/activity/stream?role=Doctor')).data.length,1);
    assert.equal((await api(head.token,'GET','/activity/stream?role=Doctor')).data.length,2);
    assert.equal((await api(admin.token,'GET','/activity/stream?role=Admin')).data.every(l=>l.userId===admin.user.id),true);
    await api(head.token,'PATCH','/doctors/'+night.id+'/retire',{});
    assert.equal((await api(head.token,'GET','/doctors')).data.length,1);
    await api(otherDoctor.token,'GET','/appointments/doctor',null,403);
    const patients = [];
    for (const n of [1,2,3]) {
      const account = await makeUser('Patient', n);
      const profile = await Patient.create({ userId: account.user.id, dob: new Date('2000-01-01'), gender: 'Other' });
      patients.push({ ...account, profile });
    }
    const date = new Date();
    date.setDate(date.getDate()+1);
    date.setHours(9,0,0,0);
    const booking = { appointmentDate: date, doctorId: specialist.id, symptoms: 'synthetic demo' };
    await api(doctor.token,'POST','/appointments/walkin',booking,403);
    let booked;
    await t.test('booking submits a confirmation immediately and survives provider rejection', async t => {
      const settings = { SMS_PROVIDER:'twilio', TWILIO_ACCOUNT_SID:'ACtest', TWILIO_AUTH_TOKEN:'test',
        TWILIO_API_KEY_SID:'', TWILIO_API_KEY_SECRET:'', TWILIO_FROM:'+15005550006', TWILIO_TRIAL_RECIPIENT:'' };
      for (const [key,value] of Object.entries(settings)) {
        const old = process.env[key];
        process.env[key] = value;
        t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
      }
      await User.updateOne({ _id: patients[0].user.id }, { phone: '9000000000' });
      await User.updateOne({ _id: patients[1].user.id }, { phone: '9000000001' });
      const localFetch = global.fetch;
      let attempts = 0;
      t.mock.method(global, 'fetch', async (url, req) => {
        if (String(url).startsWith(base + '/')) return localFetch(url, req);
        assert.equal(url, 'https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json');
        attempts++;
        const text = req.body.get('Body');
        assert.match(text, /MediNova booking confirmation/);
        assert.ok(text.includes(doctor.user.name) && text.includes('Queue token #'));
        if (req.body.get('To') === '+919000000001') return Response.json({ code:21608 }, { status:400 });
        return Response.json({ sid:'SMtest', status:'queued' }, { status:201 });
      });
      booked = await Promise.all(patients.map(p => api(p.token, 'POST', '/appointments', booking, 201)));
      const notes = await Notification.find({ type:'AppointmentConfirmation' }).lean();
      assert.equal(notes.length, 3);
      assert.equal(notes.find(n => n.recipientId.equals(patients[0].user._id)).smsStatus, 'Accepted');
      assert.equal(notes.find(n => n.recipientId.equals(patients[1].user._id)).smsStatus, 'NeedsReview');
      const saved = await Appointment.findById(booked[0].data.appointment._id)
        .populate({path:'patientId',populate:'userId'}).populate({path:'doctorId',populate:'userId'});
      await require('../services/reminderService').notifyBooking(saved);
      assert.equal(attempts, 2);
    });
    const ids = booked.map(result => result.data.appointment._id);
    assert.deepEqual((await Appointment.find().sort({queuePosition:1})).map(v=>v.queuePosition), [1,2,3]);
    await api(patients[1].token, 'PATCH', '/prcs/patient-confirm/'+ids[0], {}, 403);
    await api(otherDoctor.token, 'PATCH', '/appointments/'+ids[0]+'/status', {status:'Completed'}, 403);
    await api(otherDoctor.token, 'PATCH', '/appointments/'+ids[0]+'/escalate-emergency', {}, 403);
    await api(admin.token, 'POST', '/prcs/dispatch-reminders', {});
    await api(admin.token, 'POST', '/prcs/dispatch-reminders', {});
    assert.equal(await Notification.countDocuments({type:'PRCSReminder'}), 3);
    await t.test('enabling Twilio adds one SMS to an existing in-app appointment reminder', async t => {
      const settings = {
        SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'local-test',
        TWILIO_FROM: '+15005550006', TWILIO_API_KEY_SID: '', TWILIO_API_KEY_SECRET: '', TWILIO_TRIAL_RECIPIENT: '',
        TWILIO_REPLY_WEBHOOK_URL: 'https://demo.example/api/sms/reply',
      };
      for (const [key, value] of Object.entries(settings)) {
        const previous = process.env[key];
        t.after(() => {
          if (previous === undefined) delete process.env[key];
          else process.env[key] = previous;
        });
        process.env[key] = value;
      }
      await User.updateOne({ _id: patients[0].user.id }, { phone: '9000000000' });
      const { dispatch } = require('../services/reminderService');
      const localFetch = global.fetch;
      const send = t.mock.method(global, 'fetch', async (url, req) => {
        assert.equal(url, 'https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json');
        assert.equal(req.method, 'POST');
        assert.equal(req.headers.Authorization, 'Basic ' + Buffer.from('ACtest:local-test').toString('base64'));
        assert.equal(req.body.get('From'), settings.TWILIO_FROM);
        assert.equal(req.body.get('To'), '+919000000000');
        const text = req.body.get('Body');
        assert.ok(text.includes(patients[0].user.name) && text.includes(doctor.user.name));
        assert.match(text, /IST \(estimated\)/);
        assert.match(text, /Reply C [A-F0-9]{8} to confirm or R [A-F0-9]{8}/);
        return Response.json({ sid: 'SMtest', status: 'queued' }, { status: 201 });
      });
      await dispatch(new Date(), { _id: ids[0] });
      await dispatch(new Date(), { _id: ids[0] });
      assert.equal(send.mock.callCount(), 1);
      assert.equal(await Notification.countDocuments({ relatedAppointmentId: ids[0], type:'PRCSReminder', smsStatus: 'Accepted' }), 1);
      const note = await Notification.findOne({ relatedAppointmentId: ids[0], type:'PRCSReminder', smsStatus: 'Accepted' });
      const url = settings.TWILIO_REPLY_WEBHOOK_URL;
      async function inbound(command, options = {}) {
        const fields = { AccountSid: settings.TWILIO_ACCOUNT_SID, To: settings.TWILIO_FROM,
          From: options.from || '+919000000000', Body: command + ' ' + note.smsReplyCode,
          MessageSid: 'SM' + (command === 'R' ? '2' : '1').repeat(32) };
        const signature = require('twilio').getExpectedTwilioSignature(settings.TWILIO_AUTH_TOKEN, url, fields);
        return localFetch(base + '/sms/reply', { method: 'POST', body: new URLSearchParams(fields),
          headers: { 'X-Twilio-Signature': options.invalid ? 'invalid' : signature } });
      }
      assert.equal((await inbound('C', { invalid: true })).status, 403);
      assert.match(await (await inbound('C', { from: '+919000000001' })).text(), /no longer available/);
      assert.equal((await Appointment.findById(ids[0])).status, 'Pending');
      assert.match(await (await inbound('R')).text(), /reception received/i);
      assert.match(await (await inbound('R')).text(), /already been handled/);
      const roster = await localFetch(base+'/prcs/roster', {headers:{Authorization:'Bearer '+admin.token}});
      assert.ok((await roster.json()).data.some(r=>r.appointment._id===ids[0] && r.appointment.rescheduleRequestedAt));
      assert.match(await (await inbound('C')).text(), /appointment is confirmed/);
      assert.equal((await Appointment.findById(ids[0])).status, 'Confirmed');
      assert.equal((await mongoose.models.NoShowPrediction.findOne({appointmentId:ids[0]})).confirmationStatus, 'Confirmed');
    });
    assert.equal((await api(admin.token,'GET','/prcs/roster')).data.length,1);
    process.env.PRCS_RESPONSE_HOURS = '0';
    assert.equal((await api(admin.token,'GET','/prcs/roster')).data.length,3);
    await api(admin.token,'PATCH','/prcs/call-outcome/'+ids[0],{outcome:'Confirmed',notes:'New-time request discussed; patient keeps the original slot.'});
    await api(patients[0].token,'PATCH','/prcs/patient-confirm/'+ids[0],{});
    assert.equal((await api(admin.token,'GET','/prcs/roster')).data.length,2);
    await api(doctor.token,'PATCH','/appointments/'+ids[2]+'/escalate-emergency',{});
    assert.equal((await Appointment.findById(ids[2])).queuePosition,1);
    await api(patients[1].token,'PATCH','/appointments/'+ids[1]+'/cancel',{});
    await api(doctor.token,'PATCH','/appointments/'+ids[2]+'/status',{status:'CheckedIn'},403);
    await api(admin.token,'PATCH','/appointments/'+ids[2]+'/status',{status:'CheckedIn'});
    await api(doctor.token,'POST','/prescriptions',{appointmentId:ids[2],diagnosis:'Demo',labTests:['Demo order']},201);
    assert.ok((await api(patients[2].token,'GET','/prescriptions/appointment/'+ids[2])).data);
    assert.equal((await api(patients[1].token,'GET','/prescriptions/appointment/'+ids[2])).data,null);
    await api(patients[2].token,'PATCH','/appointments/'+ids[2]+'/cancel',{},409);
    const [bill] = (await api(admin.token,'GET','/billing')).data;
    assert.equal(bill.amount,450);
    await api(head.token,'PATCH','/billing/'+bill._id+'/pay',{paymentMethod:'Cash'},403);
    await api(admin.token,'PATCH','/billing/'+bill._id+'/pay',{paymentMethod:'Cash'});
    await api(admin.token,'PATCH','/billing/'+bill._id+'/pay',{paymentMethod:'Cash'},409);
    const paidBill = await mongoose.models.Bill.findById(bill._id).lean();
    assert.ok(paidBill.paidAt);
    assert.equal(String(paidBill.recordedBy), admin.user.id);
    // Midnight in India falls between these instants.
    await mongoose.models.Bill.updateOne({ _id: bill._id }, { $set: {
      generatedAt: new Date('2025-03-31T18:29:00Z'), paidAt: new Date('2025-03-31T18:31:00Z'),
    } });
    const finance = (await api(head.token,'GET','/reports/financial?period=2025&grouping=month')).data;
    assert.deepEqual(finance.issued, [{ _id: '2025-03', count: 1, amount: 450 }]);
    assert.deepEqual(finance.collected, [{ _id: '2025-04', count: 1, amount: 450 }]);
    assert.equal(finance.doctors[0].label, doctor.user.name);
    const daily = (await api(head.token,'GET','/reports/financial?period=2025-04&grouping=day')).data;
    assert.equal(daily.collected[0]._id,'2025-04-01');
    const ops = (await api(admin.token,'GET','/reports/operations?date=2025-03-31')).data;
    assert.equal(ops.invoices[0].amount,450);
    const collectionDay=(await api(admin.token,'GET','/reports/operations?date=2025-04-01')).data;
    assert.equal(collectionDay.collections[0].amount,450);
    assert.equal(collectionDay.invoices.length,0);
    const walkin = await api(admin.token,'POST','/appointments/walkin',{...booking, patientId:patients[1].profile.id},201);
    assert.equal(walkin.data.queuePosition,3);
    const leaveInput = {doctorId:specialist.id,startDate:date,endDate:date,reason:'Synthetic leave'};
    const preview = (await api(admin.token,'POST','/leave/preview-impact',leaveInput)).data;
    assert.equal(preview.durationDays, 1);
    assert.equal(preview.isExtendedLeave, false);
    await api(admin.token,'POST','/leave/preview-impact',{...leaveInput,startDate:'2026-02-30'},400);
    const leave = (await api(admin.token,'POST','/leave/apply',leaveInput,201)).data;
    assert.equal(leave.leaveType, 'SingleDay');
    await t.test('leave cancellation waits for custom SMS and submits once per notice', async t => {
      const note = await Notification.findOne({type:'DoctorLeave', relatedAppointmentId:walkin.data._id});
      assert.equal(note?.smsStatus, 'Pending');
      const env = { SMS_PROVIDER:'twilio', TWILIO_TRIAL_RECIPIENT:'auto', TWILIO_ACCOUNT_SID:'ACtest',
        TWILIO_AUTH_TOKEN:'test', TWILIO_API_KEY_SID:'', TWILIO_API_KEY_SECRET:'', TWILIO_FROM:'+15005550006' };
      for (const [key,value] of Object.entries(env)) {
        const previous = process.env[key];
        process.env[key] = value;
        t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
      }
      const bodies = [];
      t.mock.method(global, 'fetch', async (_url, request) => {
        bodies.push(request.body.get('Body'));
        assert.equal(request.body.get('To'), '+919000000001');
        return Response.json({sid:'SMtest',status:'queued'});
      });
      const {dispatchLeaveCancellations} = require('../services/reminderService');
      await dispatchLeaveCancellations([note._id]);
      assert.equal(bodies.length, 0);
      process.env.TWILIO_TRIAL_RECIPIENT = '';
      await Promise.all([dispatchLeaveCancellations([note._id]), dispatchLeaveCancellations([note._id])]);
      assert.equal(bodies.length, 1);
      assert.match(bodies[0], /cancelled.*doctor is on leave.*rebook/i);
      assert.ok(bodies[0].includes(doctor.user.name));
      assert.equal((await Notification.findById(note._id)).smsStatus, 'Accepted');
    });
    const available=(await api(admin.token,'GET','/doctors?availableOn='+date.toISOString().slice(0,10))).data;
    assert.equal(available.some(d=>d._id===specialist.id),false);
    await api(patients[0].token,'POST','/appointments',booking,400);
    await api(admin.token,'POST','/appointments/walkin',{...booking,patientId:patients[1].profile.id},409);
  } finally {
    await new Promise(resolve => server.close(resolve));
    try {
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  }
});
