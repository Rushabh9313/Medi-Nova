require('./models/User');
require('./models/Patient');
require('./models/Doctor');
require('./models/Department');
require('./models/Appointment');
require('./models/Prescription');
require('./models/Bill');
require('./models/NoShowPrediction');
require('./models/DoctorLeave');
require('./models/Admin');
require('./models/Notification');
require('./models/ActivityLog');
console.log('All models loaded successfully');

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');
const doctorRoutes = require('./routes/doctorRoutes');
const aiRoutes = require('./routes/aiRoutes');
const prescriptionRoutes = require('./routes/prescriptionRoutes');
const leaveRoutes = require('./routes/leaveRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const prcsRoutes = require('./routes/prcsRoutes');
const activityRoutes = require('./routes/activityRoutes');
const activityService = require('./services/activityService');
const { seedMissingDepartmentsAndDoctors } = require('./controllers/doctorController');

const app = express();
const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

const corsOptions = {
  origin: CLIENT_URL,
  optionsSuccessStatus: 200,
};

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again in a few minutes.',
    data: null,
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(cors(corsOptions));
app.use(express.json());



app.use('/api/reports', require('./routes/reportRoutes'));
app.use('/api/billing', require('./routes/billingRoutes'));
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/leave', leaveRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/sms', require('./routes/smsReplyRoutes'));
app.use('/api/prcs', prcsRoutes);
app.use('/api/activity', activityRoutes);

app.get('/', (req, res) => {
  res.json({ message: 'MediNova server is running' });
});

if (require.main === module) {
  connectDB().then(async () => {
    await seedMissingDepartmentsAndDoctors();
    await activityService.seedInitialActivities();
    require('./services/reminderService').startScheduler();
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  }).catch(error => { console.error('Startup failed:', error.message); process.exitCode = 1; });
}
module.exports = app;
