function twilioCredentials(env) {
  const { TWILIO_API_KEY_SID: key, TWILIO_API_KEY_SECRET: secret } = env;
  if (key || secret) return key && secret ? [key, secret] : null;
  return env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN ? [env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN] : null;
}

function twilioNumber(to) {
  const phone = String(to).trim();
  return /^\d{10}$/.test(phone) ? '+91' + phone : phone;
}

function twilioRoute(env, to) {
  const trial = env.TWILIO_TRIAL_RECIPIENT?.trim();
  // In the Console trial API, To and Body are required. Twilio assigns the sender.
  if (trial === 'auto') return { trial: true };
  if (!trial || !to) return env.TWILIO_FROM ? { trial: Boolean(trial), from: env.TWILIO_FROM } : null;
  for (const entry of trial.split(',')) {
    const [phone, from] = entry.split('=');
    if (phone.trim() && twilioNumber(phone) === twilioNumber(to)) {
      const sender = from?.trim() || env.TWILIO_FROM;
      return sender ? { trial: true, from: sender } : null;
    }
  }
  return null;
}

async function sendTwilio(to, text) {
  const { TWILIO_ACCOUNT_SID: sid } = process.env;
  const credentials = twilioCredentials(process.env);
  if (!sid || !credentials) throw new Error('Twilio account settings are incomplete');
  const recipient = twilioNumber(to);
  if (!/^\+[1-9]\d{7,14}$/.test(recipient)) throw new Error('Invalid SMS recipient');
  const route = twilioRoute(process.env, recipient);
  if (!route) throw new Error(process.env.TWILIO_TRIAL_RECIPIENT ? 'Recipient outside configured Twilio trial' : 'Twilio sender is missing');
  const body = new URLSearchParams({ To: recipient, Body: route.trial ? 'sms_appointment_reminders' : text });
  if (route.from) body.set('From', route.from);
  const response = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(sid) + '/Messages.json', {
    method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(credentials.join(':')).toString('base64') },
    body, signal: AbortSignal.timeout(10000),
  });
  const receipt = await response.json().catch(() => null);
  if (!response.ok) {
    const code = Number.isInteger(receipt?.code) ? ' (code ' + receipt.code + ')' : '';
    throw new Error('Twilio returned HTTP ' + response.status + code);
  }
  if (!receipt?.sid || ['failed', 'undelivered', 'canceled'].includes(receipt.status)) {
    throw new Error('Twilio did not accept the reminder');
  }
  return true;
}

function configuredProvider(env = process.env, to, templateId = env.MSG91_TEMPLATE_ID) {
  // Older patient profiles use all zeroes when no mobile number was entered.
  if (to && twilioNumber(to) === '+910000000000') return null;
  const name = (env.SMS_PROVIDER || 'twilio').trim().toLowerCase();
  if (name === 'msg91' && env.MSG91_AUTH_KEY && templateId) return 'msg91';
  if (name === 'twilio' && env.TWILIO_ACCOUNT_SID && twilioCredentials(env) && twilioRoute(env, to)) {
    return 'twilio';
  }
  return null;
}

async function sendReminderSms(provider, to, text, appointmentDate, templateId = process.env.MSG91_TEMPLATE_ID) {
  if (provider === 'twilio') return sendTwilio(to, text);
  if (provider !== 'msg91') throw new Error('Unknown SMS provider');
  const digits = String(to).trim().replace(/^\+/, '');
  const mobiles = /^\d{10}$/.test(digits) ? '91' + digits : digits;
  if (!/^[1-9]\d{7,14}$/.test(mobiles)) throw new Error('Invalid SMS recipient');
  const response = await fetch('https://control.msg91.com/api/v5/flow', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json', authkey: process.env.MSG91_AUTH_KEY },
    body: JSON.stringify({ template_id: templateId, recipients: [{ mobiles, VAR1: appointmentDate }] }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('MSG91 returned HTTP ' + response.status);
  const receipt = await response.json();
  if (receipt.type !== 'success' || !receipt.message) throw new Error('MSG91 did not accept the reminder');
  return true;
}

module.exports = { configuredProvider, sendReminderSms, twilioNumber };
