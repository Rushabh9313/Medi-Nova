const {doctorScope} = require('../services/doctorRoster');
const Prescription = require('../models/Prescription');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const Patient = require('../models/Patient');
const medicalCatalogService = require('../services/medicalCatalogService');
const activityService = require('../services/activityService');

// POST /api/prescriptions
exports.createPrescription = async (req, res) => {
  try {
    const { appointmentId, diagnosis, medicines = [], labTests = [], advice = '', followUpDate } = req.body;

    if (!appointmentId || !diagnosis) {
      return res.status(400).json({
        success: false,
        message: 'Please provide appointmentId and diagnosis',
        data: null,
      });
    }

    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found',
        data: null,
      });
    }

    // Verify authorized doctor or admin
    if (req.user.role === 'Doctor') {
      const doctor = await Doctor.findOne({ userId: req.user._id || req.user.id });
      if (!doctor || !appointment.doctorId.equals(doctor._id)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: You can only prescribe for your own patients',
          data: null,
        });
      }
    }

    // Format medicines
    const formattedMedicines = Array.isArray(medicines)
      ? medicines.map((m) => {
          if (typeof m === 'string') {
            return { name: m, form: 'Tablet', dosage: '', frequency: '1-0-1', duration: '5 days', instructions: 'After meals' };
          }
          return {
            name: m.name || 'Medicine',
            form: m.form || 'Tablet',
            dosage: m.dosage || '',
            frequency: m.frequency || '1-0-1',
            duration: m.duration || '5 days',
            instructions: m.instructions || 'After meals',
          };
        })
      : [];

    // Format lab tests
    const formattedLabTests = Array.isArray(labTests)
      ? labTests.map((t) => {
          if (typeof t === 'string') {
            return { testName: t, category: 'Diagnostic', instructions: '', status: 'Ordered' };
          }
          return {
            testName: t.testName || t.name || 'Diagnostic Test',
            category: t.category || 'Diagnostic',
            instructions: t.instructions || '',
            status: t.status || 'Ordered',
          };
        })
      : [];

    // Upsert prescription
    let prescription = await Prescription.findOne({ appointmentId });
    if (prescription) {
      prescription.diagnosis = diagnosis.trim();
      prescription.medicines = formattedMedicines;
      prescription.labTests = formattedLabTests;
      prescription.advice = advice ? advice.trim() : '';
      prescription.recommendations = advice ? advice.trim() : '';
      if (followUpDate) prescription.followUpDate = new Date(followUpDate);
      await prescription.save();
    } else {
      prescription = await Prescription.create({
        appointmentId: appointment._id,
        patientId: appointment.patientId,
        doctorId: appointment.doctorId,
        diagnosis: diagnosis.trim(),
        medicines: formattedMedicines,
        labTests: formattedLabTests,
        advice: advice ? advice.trim() : '',
        recommendations: advice ? advice.trim() : '',
        followUpDate: followUpDate ? new Date(followUpDate) : undefined,
      });
    }

    // Automatically complete appointment
    appointment.status = 'Completed';
    await appointment.save();

    const populated = await Prescription.findById(prescription._id)
      .populate({
        path: 'doctorId',
        populate: [
          { path: 'userId', select: 'name email phone' },
          { path: 'departmentId', select: 'departmentName' },
        ],
      })
      .populate({
        path: 'patientId',
        populate: { path: 'userId', select: 'name email phone' },
      })
      .populate('appointmentId');

    // Log hospital activity
    const patientName = populated?.patientId?.userId?.name || 'Patient';
    const doctorName = populated?.doctorId?.userId?.name || 'Doctor';
    activityService.logActivity({
      userId: req.user?._id,
      userName: req.user?.name || doctorName,
      userRole: req.user?.role || 'Doctor',
      action: 'PRESCRIPTION_ISSUED',
      category: 'Clinical',
      description: `Dr. ${doctorName} issued digital prescription for ${patientName} (Diagnosis: ${diagnosis.trim()}, ${formattedMedicines.length} medicines, ${formattedLabTests.length} lab tests). Consultation completed.`,
      metadata: {
        prescriptionId: prescription._id,
        appointmentId: appointment._id,
        medicineCount: formattedMedicines.length,
        labTestCount: formattedLabTests.length,
      },
      req,
    });

    return res.status(201).json({
      success: true,
      message: 'Digital prescription issued and appointment marked as completed',
      data: populated,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error creating prescription: ' + error.message,
      data: null,
    });
  }
};

// GET /api/prescriptions/my
exports.getMyPrescriptions = async (req, res) => {
  try {
    const userId = req.user && (req.user._id || req.user.id);
    const patient = await Patient.findOne({ userId });
    if (!patient) {
      return res.status(200).json({ success: true, message: 'No prescriptions found', data: [] });
    }

    const prescriptions = await Prescription.find({ patientId: patient._id })
      .sort({ createdAt: -1 })
      .populate({
        path: 'doctorId',
        populate: [
          { path: 'userId', select: 'name email phone' },
          { path: 'departmentId', select: 'departmentName' },
        ],
      })
      .populate('appointmentId')
      .lean();

    return res.status(200).json({
      success: true,
      message: 'Prescriptions fetched successfully',
      data: prescriptions,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error fetching patient prescriptions',
      data: null,
    });
  }
};

// GET /api/prescriptions/appointment/:appointmentId
exports.getPrescriptionByAppointment = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const scope = { appointmentId, ...await doctorScope(req.user) };
    if (req.user.role !== 'Admin') {
      const isPatient = req.user.role === 'Patient';
      const profile = await (isPatient ? Patient : Doctor).findOne({ userId: req.user._id }).select('_id');
      if (!profile) return res.status(403).json({ success: false, message: 'Access denied', data: null });
      scope[isPatient ? 'patientId' : 'doctorId'] = profile._id;
    }
    const prescription = await Prescription.findOne(scope)
      .populate({
        path: 'doctorId',
        populate: [
          { path: 'userId', select: 'name email phone' },
          { path: 'departmentId', select: 'departmentName' },
        ],
      })
      .populate({
        path: 'patientId',
        populate: { path: 'userId', select: 'name email phone' },
      })
      .populate('appointmentId')
      .lean();

    return res.status(200).json({
      success: true,
      message: 'Prescription fetched',
      data: prescription,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error fetching prescription',
      data: null,
    });
  }
};

// GET /api/prescriptions/doctor
exports.getDoctorPrescriptions = async (req, res) => {
  try {
    const userId = req.user && (req.user._id || req.user.id);
    const doctor = await Doctor.findOne({ userId });
    if (!doctor) {
      return res.status(200).json({ success: true, message: 'No prescriptions found', data: [] });
    }

    const prescriptions = await Prescription.find({ doctorId: doctor._id })
      .sort({ createdAt: -1 })
      .populate({
        path: 'patientId',
        populate: { path: 'userId', select: 'name email phone' },
      })
      .populate('appointmentId')
      .lean();

    return res.status(200).json({
      success: true,
      message: 'Doctor prescriptions fetched successfully',
      data: prescriptions,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error fetching doctor prescriptions',
      data: null,
    });
  }
};

// GET /api/prescriptions
exports.getAllPrescriptions = async (req, res) => {
  try {
    const prescriptions = await Prescription.find(await doctorScope(req.user))
      .sort({ createdAt: -1 })
      .populate({
        path: 'doctorId',
        populate: [
          { path: 'userId', select: 'name email' },
          { path: 'departmentId', select: 'departmentName' },
        ],
      })
      .populate({
        path: 'patientId',
        populate: { path: 'userId', select: 'name email phone' },
      })
      .populate('appointmentId')
      .lean();

    return res.status(200).json({
      success: true,
      message: 'All prescriptions fetched successfully',
      data: prescriptions,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error fetching all prescriptions',
      data: null,
    });
  }
};

// GET /api/prescriptions/medicines?q=...
exports.searchMedicines = (req, res) => {
  const { q = '', limit = 10 } = req.query;
  const results = medicalCatalogService.searchMedicines(q, parseInt(limit, 10) || 10);
  return res.status(200).json({
    success: true,
    data: results,
  });
};

// GET /api/prescriptions/lab-tests?q=...
exports.searchLabTests = (req, res) => {
  const { q = '', limit = 10 } = req.query;
  const results = medicalCatalogService.searchLabTests(q, parseInt(limit, 10) || 10);
  return res.status(200).json({
    success: true,
    data: results,
  });
};
