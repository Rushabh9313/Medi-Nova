const Doctor = require('../models/Doctor');
const Department = require('../models/Department');
const User = require('../models/User');
const bcrypt = require('bcryptjs');

// Standard departments list
const STANDARD_DEPARTMENTS = [
  { name: 'Cardiology', description: 'Cardiovascular and heart health evaluation' },
  { name: 'Neurology', description: 'Brain, nerve, and spinal system diagnostics' },
  { name: 'Orthopedics', description: 'Bones, joints, muscles, and mobility care' },
  { name: 'Dermatology', description: 'Skin, hair, scalp, and dermatological conditions' },
  { name: 'ENT', description: 'Ear, nose, throat, and sinus care' },
  { name: 'Gastroenterology', description: 'Digestive system, stomach, liver, and bowel care' },
  { name: 'Ophthalmology', description: 'Eye health and visual acuity care' },
  { name: 'Pediatrics', description: 'Infant, child, and adolescent healthcare' },
  { name: 'General Medicine', description: 'General OPD consultations and overall health assessment' },
];

// Seed missing departments and a primary doctor for any department that doesn't have one
exports.seedMissingDepartmentsAndDoctors = async () => {
  try {
    for (const item of STANDARD_DEPARTMENTS) {
      let dept = await Department.findOne({ departmentName: item.name });
      if (!dept) {
        dept = await Department.create({
          departmentName: item.name,
          description: item.description,
        });
      }

      // Check if this department has at least one doctor
      const existingDoc = await Doctor.findOne({ departmentId: dept._id });
      if (!existingDoc) {
        // Seed a verified doctor profile for this department
        const docEmail = `dr.${item.name.toLowerCase().replace(/[^a-z]/g, '')}@medinova.com`;
        let user = await User.findOne({ email: docEmail });
        if (!user) {
          const hashedPassword = await bcrypt.hash('Doctor@123', 10);
          user = await User.create({
            name: `Dr. Specialist (${item.name})`,
            email: docEmail,
            password: hashedPassword,
            role: 'Doctor',
            phone: '9876543210',
          });
        }

        const docCode = `DOC_${item.name.substring(0, 3).toUpperCase()}_001`;
        await Doctor.create({
          userId: user._id,
          doctorId: docCode,
          departmentId: dept._id,
          specialization: `${item.name} Specialist`,
          qualification: 'MBBS, MD',
          experience: 8,
          consultationFee: 500,
          shiftStart: '09:00',
          shiftEnd: '15:00',
          avgConsultationTime: 15,
        });
      }
    }
  } catch (err) {
    console.error('Error during departments/doctors seeding:', err.message);
  }
};

// GET /api/doctors
exports.getDoctors = async (req, res) => {
  try {
    const { department, departmentId } = req.query;
    let query = {};

    if (departmentId) {
      query.departmentId = departmentId;
    } else if (department) {
      const dept = await Department.findOne({
        departmentName: new RegExp(`^${department.trim()}$`, 'i'),
      });
      if (dept) {
        query.departmentId = dept._id;
      }
    }

    const doctors = await Doctor.find(query)
      .populate('userId', 'name email phone')
      .populate('departmentId', 'departmentName description')
      .lean();

    return res.status(200).json({
      success: true,
      message: 'Doctors fetched successfully',
      data: doctors,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error fetching doctors',
      data: null,
    });
  }
};

// GET /api/doctors/:id
exports.getDoctorById = async (req, res) => {
  try {
    const doctor = await Doctor.findById(req.params.id)
      .populate('userId', 'name email phone')
      .populate('departmentId', 'departmentName description')
      .lean();

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found',
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Doctor fetched successfully',
      data: doctor,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error fetching doctor',
      data: null,
    });
  }
};
