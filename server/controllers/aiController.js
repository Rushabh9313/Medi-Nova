const aiService = require('../services/aiService');
const Doctor = require('../models/Doctor');
const Department = require('../models/Department');

exports.triageSymptoms = async (req, res) => {
  try {
    const { symptoms } = req.body;

    if (!symptoms || typeof symptoms !== 'string' || symptoms.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide symptoms description',
        data: null,
      });
    }

    const triage = await aiService.predictTriage(symptoms.trim());

    // Find doctors matching the recommended department
    let doctors = [];
    if (triage.department && triage.department !== 'Emergency') {
      const dept = await Department.findOne({
        departmentName: new RegExp(`^${triage.department.trim()}$`, 'i'),
      });

      if (dept) {
        doctors = await Doctor.find({ departmentId: dept._id })
          .populate('userId', 'name email phone')
          .populate('departmentId', 'departmentName description')
          .limit(6)
          .lean();
      }
    }

    // If no specific doctors found or if Emergency/General, return General Medicine or all top doctors
    if (doctors.length === 0) {
      doctors = await Doctor.find()
        .populate('userId', 'name email phone')
        .populate('departmentId', 'departmentName description')
        .limit(6)
        .lean();
    }

    return res.status(200).json({
      success: true,
      message: 'AI Triage completed successfully',
      data: {
        triage,
        doctors,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error during AI triage assessment',
      data: null,
    });
  }
};
