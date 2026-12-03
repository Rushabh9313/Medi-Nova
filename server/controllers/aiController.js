const {roster} = require('../services/doctorRoster');
const aiService = require('../services/aiService');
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
        doctors = (await roster(req.user, {departmentId:dept._id})).slice(0,6);
      }
    }

    // If no specific doctors found or if Emergency/General, return General Medicine or all top doctors
    if (doctors.length === 0) {
      doctors = (await roster(req.user)).slice(0,6);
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
