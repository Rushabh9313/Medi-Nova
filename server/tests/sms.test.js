const test = require('node:test');
const assert = require('node:assert/strict');
const { configuredProvider, sendReminderSms } = require('../services/smsService');

test('reminder uses the booked window in IST and handles missing legacy details', () => {
  const { appointmentReminder } = require('../services/reminderService');
  const visit = {
    patientId: { userId: { name: 'Demo Patient' } }, doctorId: { userId: { name: 'Dr. Example' } },
    appointmentDate: new Date('2026-12-02T18:30:00Z'),
    estimatedWindowStart: new Date('2026-12-03T03:30:00Z'), estimatedWindowEnd: new Date('2026-12-03T03:45:00Z'),
  };
  const msg = appointmentReminder(visit, '1234ABCD');
  assert.match(msg, /Hi Demo Patient, your appointment with Dr\. Example is on Thu, 3 Dec 2026, 9:00 AM - 9:15 AM IST/);
  assert.ok(msg.includes('C 1234ABCD') && msg.includes('R 1234ABCD'));
  const legacy = appointmentReminder({ appointmentDate: visit.appointmentDate });
  assert.ok(legacy.includes('time to be confirmed') && legacy.includes('My Appointments'));
});

function mockTwilioSettings(t, overrides = {}) {
  const settings = {
    TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_FROM: '+15005550006', TWILIO_AUTH_TOKEN: 'test-token',
    TWILIO_API_KEY_SID: '', TWILIO_API_KEY_SECRET: '', TWILIO_TRIAL_RECIPIENT: '', ...overrides,
  };
  for (const [name, value] of Object.entries(settings)) {
    const previous = process.env[name];
    t.after(() => {
      if (previous === undefined) delete process.env[name]; else process.env[name] = previous;
    });
    process.env[name] = value;
  }
  return settings;
}

test('Twilio API key authenticates a request against its separate Account SID', async t => {
  const settings = mockTwilioSettings(t, {
    TWILIO_API_KEY_SID: 'SKtest', TWILIO_API_KEY_SECRET: 'test-secret', TWILIO_AUTH_TOKEN: '',
  });
  assert.equal(configuredProvider(settings), 'twilio');
  assert.equal(configuredProvider({ ...settings, TWILIO_ACCOUNT_SID: '' }), null);
  assert.equal(configuredProvider({ ...settings, TWILIO_API_KEY_SECRET: '' }), null);
  t.mock.method(global, 'fetch', async (url, request) => {
    assert.equal(url, 'https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json');
    assert.equal(request.headers.Authorization, 'Basic ' + Buffer.from('SKtest:test-secret').toString('base64'));
    return Response.json({ sid: 'SMtest', status: 'queued' }, { status: 201 });
  });
  assert.equal(await sendReminderSms('twilio', '9000000000', 'Appointment reminder'), true);
});

test('trial reminders use the predefined body only for the verified demo recipient', async t => {
  const settings = mockTwilioSettings(t, { TWILIO_TRIAL_RECIPIENT: '+919000000000' });
  assert.equal(configuredProvider(settings, '9000000000'), 'twilio');
  assert.equal(configuredProvider(settings, '9000000001'), null);
  const send = t.mock.method(global, 'fetch', async (_url, request) => {
    assert.equal(request.body.get('Body'), 'sms_appointment_reminders');
    assert.equal(request.body.get('To'), settings.TWILIO_TRIAL_RECIPIENT);
    assert.equal(request.body.get('From'), settings.TWILIO_FROM);
    return Response.json({ sid: 'SMtest', status: 'queued' }, { status: 201 });
  });
  await sendReminderSms('twilio', '9000000000', 'Dated reminder');
  await assert.rejects(sendReminderSms('twilio', '9000000001', 'Dated reminder'), /outside configured Twilio trial/);
  assert.equal(send.mock.callCount(), 1);
});

test('two trial patients can use the senders assigned to their own numbers', async t => {
  const settings = mockTwilioSettings(t, { TWILIO_TRIAL_RECIPIENT: '+919000000000, +919000000001=+15005550009' });
  const calls = [];
  t.mock.method(global, 'fetch', async (_url, request) => {
    calls.push([request.body.get('To'), request.body.get('From'), request.body.get('Body')]);
    return Response.json({ sid: 'SMtest', status: 'queued' }, { status: 201 });
  });
  for (const phone of ['9000000000', '9000000001']) {
    assert.equal(configuredProvider(settings, phone), 'twilio');
    await sendReminderSms('twilio', phone, 'Dated message');
  }
  assert.deepEqual(calls, [
    ['+919000000000', '+15005550006', 'sms_appointment_reminders'],
    ['+919000000001', '+15005550009', 'sms_appointment_reminders'],
  ]);
  assert.equal(configuredProvider(settings, '9000000002'), null);
});

test('Twilio reports rejected messages and missing account settings', async t => {
  mockTwilioSettings(t);
  assert.equal(configuredProvider({ SMS_PROVIDER: 'twilio' }), null);
  const send = t.mock.method(global, 'fetch', async () =>
    Response.json({ code: 21608 }, { status: 400 }));
  await assert.rejects(sendReminderSms('twilio', '+919000000000', 'Reminder'), /HTTP 400 \(code 21608\)/);
  send.mock.mockImplementation(async () => Response.json({ status: 'failed', sid: 'SMtest' }));
  await assert.rejects(sendReminderSms('twilio', '+919000000000', 'Reminder'), /did not accept/);
});

test('automatic trial routing uses each patient phone and lets Twilio verify eligibility', async t => {
  const settings = mockTwilioSettings(t, { TWILIO_TRIAL_RECIPIENT: 'auto', TWILIO_FROM: '' });
  const submitted = [];
  t.mock.method(global, 'fetch', async (_url, request) => {
    submitted.push(Object.fromEntries(request.body));
    return submitted.length === 1
      ? Response.json({ sid: 'SMtest', status: 'queued' }, { status: 201 })
      : Response.json({ code: 21608 }, { status: 400 });
  });
  assert.equal(configuredProvider(settings, '9000000001'), 'twilio');
  assert.equal(configuredProvider(settings, '+919000000002'), 'twilio');
  assert.equal(configuredProvider(settings, '0000000000'), null);
  await sendReminderSms('twilio', '9000000001', 'Appointment');
  await assert.rejects(sendReminderSms('twilio', '+919000000002', 'Appointment'), /21608/);
  assert.deepEqual(submitted, [
    { To: '+919000000001', Body: 'sms_appointment_reminders' },
    { To: '+919000000002', Body: 'sms_appointment_reminders' },
  ]);
});

test('MSG91 accepts the registered template date and country-coded recipient', async t => {
  const original = { key: process.env.MSG91_AUTH_KEY, id: process.env.MSG91_TEMPLATE_ID };
  process.env.MSG91_AUTH_KEY = 'test-key';
  process.env.MSG91_TEMPLATE_ID = 'test-template';
  t.after(() => {
    for (const [name, value] of [['MSG91_AUTH_KEY',original.key], ['MSG91_TEMPLATE_ID',original.id]]) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  });
  const fetchMock = t.mock.method(global, 'fetch', async (url, req) => {
    assert.equal(url, 'https://control.msg91.com/api/v5/flow');
    assert.equal(req.headers.authkey, 'test-key');
    assert.deepEqual(JSON.parse(req.body), { template_id:'test-template', recipients:[{mobiles:'919000000000',VAR1:'30/11/2026'}] });
    return Response.json({ type:'success', message:'mock-request-id' });
  });
  assert.equal(configuredProvider({ SMS_PROVIDER:'msg91' }), null);
  assert.equal(configuredProvider({ ...process.env, SMS_PROVIDER:'msg91' }), 'msg91');
  assert.equal(await sendReminderSms('msg91','9000000000','reminder','30/11/2026'),true);
  fetchMock.mock.mockImplementation(async () => Response.json({type:'error'}));
  await assert.rejects(sendReminderSms('msg91','+919000000000','reminder','30/11/2026'),/did not accept/);
});
