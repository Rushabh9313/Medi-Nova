// Run after building the Node frontend with MEDINOVA_DEMO_BUILD=1 and --mode demo.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { randomBytes } = require('node:crypto');
const { spawn } = require('node:child_process');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
process.chdir(__dirname);
require('dotenv').config();
const password = () => randomBytes(12).toString('base64url');
const admin = { email: 'admin@demo.example', password: password(), adminId: 'ADM_001' };
Object.assign(process.env, {
  ADMIN_EMAIL: admin.email, ADMIN_PASSWORD: admin.password, ADMIN_ID: admin.adminId,
  JWT_SECRET: password() + password(), SMS_PROVIDER: 'none', SMTP_HOST: '',
});
const api = require('./index');
// The loopback-only demo listener receives requests from the local ngrok agent.
api.set('trust proxy', 'loopback');
const app = require('express')();
const publicPort = 8125;
const uiPort = 8126;

async function main() {
  const entry = path.resolve(__dirname, '../client/.output-demo/server/index.mjs');
  fs.accessSync(entry);
  const dbName = 'mn_demo_' + randomBytes(8).toString('hex');
  await mongoose.connect(process.env.MONGO_URI, { dbName });
  if (mongoose.connection.name !== dbName) throw Error('Demo database mismatch');
  const { Department, Patient, Doctor, User, Admin } = mongoose.models;
  const adminUser = await User.create({ name: 'Super Admin', email: admin.email,
    password: await bcrypt.hash(admin.password, 10), role: 'Admin', phone: '0000000000' });
  await Admin.create({ userId: adminUser.id, adminId: admin.adminId, isSuperAdmin: true,
    shift: 'General', mustChangePassword: false });
  const dept = await Department.create({ departmentName: 'General Medicine' });
  async function account(role, name, email) {
    const credentials = { email, password: password() };
    const hashed = await bcrypt.hash(credentials.password, 10);
    const user = await User.create({ role, name, email, password: hashed, phone: '0000000000' });
    return { credentials, id: user.id };
  }
  const patient = await account('Patient', 'Demo Patient', 'patient@demo.example');
  await Patient.create({ userId: patient.id, dob: new Date('2000-01-01'), gender: 'Other' });
  const doctor = await account('Doctor', 'Mira Shah', 'doctor@demo.example');
  await Doctor.create({ userId: doctor.id, doctorId: 'GEN_001', departmentId: dept.id,
    specialization: 'General Medicine', qualification: 'MBBS', consultationFee: 450,
    shiftStart: '09:00', shiftEnd: '17:00' });
  await require('./controllers/doctorController').seedMissingDepartmentsAndDoctors(password());
  await require('./services/activityService').seedInitialActivities();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'medinova-live-'));
  fs.writeFileSync(path.join(directory, 'roles.json'), JSON.stringify({
    patient: patient.credentials, doctor: doctor.credentials, admin,
  }, null, 2));
  console.log('Role file:', path.join(directory, 'roles.json'));
  // Pass only the settings needed by the frontend process.
  const ui = spawn(process.execPath, [entry], { cwd: path.dirname(entry), windowsHide: true,
    env: { SystemRoot: process.env.SystemRoot, PATH: process.env.PATH, TEMP: os.tmpdir(),
      NODE_ENV: 'production', NITRO_HOST: '127.0.0.1', NITRO_PORT: String(uiPort) }, stdio: 'inherit' });
  ui.once('exit', code => process.exit(code || 1));
  process.on('exit', () => ui.kill());
  app.use((req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return api(req, res, next);
    const upstream = http.request({ hostname: '127.0.0.1', port: uiPort, method: req.method,
      path: req.originalUrl, headers: { ...req.headers, host: '127.0.0.1:' + uiPort } }, response => {
      res.writeHead(response.statusCode, response.headers);
      response.pipe(res);
    });
    upstream.on('error', () => res.status(502).end('Frontend unavailable'));
    req.pipe(upstream);
  });
  require('./services/reminderService').startScheduler();
  app.listen(publicPort, '127.0.0.1', () => console.log('Demo listening on', publicPort));
}
main().catch(error => { console.error('Demo startup failed:', error.name, error.code || ''); process.exit(1); });
