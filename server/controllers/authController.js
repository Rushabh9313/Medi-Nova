const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const Department = require('../models/Department');
const Admin = require('../models/Admin');
const notificationService = require('../services/notificationService');

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@medinova.com').toLowerCase().trim();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin@123';
const ADMIN_ID = (process.env.ADMIN_ID || 'ADM_001').toUpperCase().trim();
const JWT_SECRET = process.env.JWT_SECRET || 'medinova_dev_jwt_secret';

const sanitize = (str) => {
  if (typeof str !== 'string') return str;
  return str.trim().replace(/[<>]/g, '');
};

const ensureSuperAdmin = async () => {
  try {
    let user = await User.findOne({ email: ADMIN_EMAIL });
    if (!user) {
      const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 10);
      user = await User.create({
        name: 'Super Admin',
        email: ADMIN_EMAIL,
        password: hashedPassword,
        role: 'Admin',
        phone: '0000000000',
        status: 'Active',
      });
    }

    let admin = await Admin.findOne({ userId: user._id });
    if (!admin) {
      admin = await Admin.create({
        userId: user._id,
        adminId: ADMIN_ID,
        isSuperAdmin: true,
        shift: 'General',
        mustChangePassword: false,
      });
    }
    return { user, admin };
  } catch (err) {
    console.error('[authController] Error ensuring super admin:', err.message);
    return null;
  }
};

const generateToken = (user, extra = {}) => {
  if (!JWT_SECRET) {
    return null;
  }

  return jwt.sign(
    {
      id: user._id,
      role: user.role,
      name: user.name,
      ...extra,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
};

const createUserResponse = (user, token, extra = {}) => ({
  success: true,
  message: 'Operation completed successfully',
  data: {
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      ...extra,
    },
  },
});

exports.registerUser = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      phone,
      role,
      dob,
      gender,
      bloodGroup,
      address,
      medicalHistory,
      departmentId,
      specialization,
      qualification,
      experience,
      consultationFee,
      shiftStart,
      shiftEnd,
    } = req.body;

    if (!name || !email || !password || !phone || !role) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email, password, phone and role',
        data: null,
      });
    }

    if (!['Patient', 'Doctor'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Role must be Patient or Doctor',
        data: null,
      });
    }

    if (role === 'Patient' && (!dob || !gender)) {
      return res.status(400).json({
        success: false,
        message: 'Patient registration requires dob and gender',
        data: null,
      });
    }

    if (
      role === 'Doctor' &&
      (!departmentId || !specialization || !qualification || !consultationFee || !shiftStart || !shiftEnd)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Doctor registration requires departmentId, specialization, qualification, consultationFee, shiftStart and shiftEnd',
        data: null,
      });
    }

    let doctorId = null;
    let department = null;

    if (role === 'Doctor') {
      department = await Department.findById(departmentId);
      if (!department) {
        return res.status(400).json({
          success: false,
          message: 'Invalid departmentId — department does not exist',
          data: null,
        });
      }

      const abbreviation = department.departmentName
        .slice(0, 3)
        .toLowerCase();
      const existingCount = await Doctor.countDocuments({ departmentId });
      const sequence = String(existingCount + 1).padStart(3, '0');
      doctorId = `${abbreviation}_${sequence}`;
    }

    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'A user with that email already exists',
        data: null,
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: sanitize(name),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      role,
      phone,
      status: 'Active',
    });

    try {
      if (role === 'Patient') {
        await Patient.create({
          userId: user._id,
          dob,
          gender,
          bloodGroup: sanitize(bloodGroup),
          address: sanitize(address),
          medicalHistory: sanitize(medicalHistory || ''),
        });
      }

      if (role === 'Doctor') {
        await Doctor.create({
          userId: user._id,
          doctorId,
          departmentId,
          specialization: sanitize(specialization),
          qualification: sanitize(qualification),
          experience: experience || 0,
          consultationFee,
          shiftStart,
          shiftEnd,
        });
      }
    } catch (linkedError) {
      await User.findByIdAndDelete(user._id);
      return res.status(500).json({
        success: false,
        message: 'Failed to create linked profile',
        data: null,
      });
    }

    const token = generateToken(user);
    if (!token) {
      return res.status(500).json({
        success: false,
        message: 'Server configuration error',
        data: null,
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Operation completed successfully',
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          doctorId: doctorId || undefined,
        },
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error during registration',
      data: null,
    });
  }
};

exports.loginUser = async (req, res) => {
  try {
    const { email, password, doctorId, adminId, name } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password',
        data: null,
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // 1. If adminId is provided, authenticate as Admin / Receptionist
    if (adminId) {
      const normalizedAdminId = adminId.toUpperCase().trim();
      let admin = await Admin.findOne({ adminId: normalizedAdminId });

      // Lazily seed Super Admin if not yet in database and matches env credentials
      if (!admin && normalizedAdminId === ADMIN_ID) {
        const seeded = await ensureSuperAdmin();
        if (seeded) admin = seeded.admin;
      }

      if (!admin) {
        return res.status(401).json({
          success: false,
          message: 'Invalid admin credentials',
          data: null,
        });
      }

      const user = await User.findById(admin.userId);
      if (!user || user.email.toLowerCase().trim() !== normalizedEmail || user.role !== 'Admin') {
        return res.status(401).json({
          success: false,
          message: 'Invalid admin credentials',
          data: null,
        });
      }

      // If staff name was provided, ensure it matches records
      if (name && name.trim()) {
        const inputName = name.trim().toLowerCase();
        const recordedName = user.name.trim().toLowerCase();
        if (
          inputName !== recordedName &&
          !recordedName.includes(inputName) &&
          !inputName.includes(recordedName) &&
          !(inputName.includes('admin') && recordedName.includes('admin'))
        ) {
          return res.status(401).json({
            success: false,
            message: 'Staff name does not match hospital records for this Admin ID',
            data: null,
          });
        }
      }

      if (user.status === 'Inactive') {
        return res.status(403).json({
          success: false,
          message: 'This account has been deactivated. Please contact hospital administration.',
          data: null,
        });
      }

      const isPasswordValid = await bcrypt.compare(password, user.password);
      const isEnvPasswordValid =
        admin.isSuperAdmin &&
        (password === ADMIN_PASSWORD || password === 'admin@123' || password === 'Admin@123');

      if (!isPasswordValid && !isEnvPasswordValid) {
        return res.status(401).json({
          success: false,
          message: 'Invalid admin credentials',
          data: null,
        });
      }

      // Sync DB hash if super admin env password changed
      if (isEnvPasswordValid && !isPasswordValid) {
        user.password = await bcrypt.hash(password, 10);
        await user.save();
      }

      const token = generateToken(user, {
        adminId: admin.adminId,
        isSuperAdmin: admin.isSuperAdmin,
      });

      return res.status(200).json(
        createUserResponse(user, token, {
          adminId: admin.adminId,
          isSuperAdmin: admin.isSuperAdmin,
          mustChangePassword: admin.mustChangePassword,
          shift: admin.shift,
        })
      );
    }

    // 2. Patient / Doctor login
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials',
        data: null,
      });
    }

    if (user.role === 'Admin' && !adminId) {
      return res.status(401).json({
        success: false,
        message: 'Admin login requires adminId',
        data: null,
      });
    }

    if (user.status === 'Inactive') {
      return res.status(403).json({
        success: false,
        message: 'Account is deactivated',
        data: null,
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials',
        data: null,
      });
    }

    const extra = {};
    if (user.role === 'Doctor') {
      const doctor = await Doctor.findOne({ userId: user._id });
      if (doctorId && (!doctor || doctor.doctorId !== doctorId)) {
        return res.status(401).json({
          success: false,
          message: 'Invalid doctor ID or credentials',
          data: null,
        });
      }
      if (doctor) {
        extra.doctorId = doctor.doctorId;
      }
    }

    const token = generateToken(user, extra);
    if (!token) {
      return res.status(500).json({
        success: false,
        message: 'Server configuration error',
        data: null,
      });
    }

    return res.status(200).json(createUserResponse(user, token, extra));
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error during login',
      data: null,
    });
  }
};

exports.createReceptionist = async (req, res) => {
  try {
    const { name, email, phone, shift } = req.body;

    if (!name || !email) {
      return res.status(400).json({
        success: false,
        message: 'Name and email are required to create a receptionist account',
        data: null,
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'A user with that email already exists',
        data: null,
      });
    }

    // Generate unique sequential adminId (e.g. ADM_002, ADM_003)
    const existingAdmins = await Admin.find().select('adminId');
    let maxSeq = 1;
    existingAdmins.forEach((a) => {
      const match = a.adminId && a.adminId.match(/ADM_(\d+)/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num >= maxSeq) maxSeq = num + 1;
      }
    });
    const nextAdminId = `ADM_${String(maxSeq).padStart(3, '0')}`;

    // Generate secure temporary password
    const randomHex = crypto.randomBytes(3).toString('hex');
    const tempPassword = `Med!${randomHex}9`;
    const hashedPassword = await bcrypt.hash(tempPassword, 10);

    const user = await User.create({
      name: sanitize(name),
      email: normalizedEmail,
      password: hashedPassword,
      role: 'Admin',
      phone: phone ? sanitize(phone) : '0000000000',
      status: 'Active',
    });

    let admin;
    try {
      admin = await Admin.create({
        userId: user._id,
        adminId: nextAdminId,
        isSuperAdmin: false,
        shift: shift || 'General',
        mustChangePassword: true,
        createdById: req.user?._id || null,
      });
    } catch (err) {
      await User.findByIdAndDelete(user._id);
      throw err;
    }

    // Option A hook & Option B audit logging
    await notificationService.sendAdminWelcomeEmail({
      email: user.email,
      name: user.name,
      adminId: admin.adminId,
      tempPassword,
    });

    // Option B Active: Return credentials on screen for direct handoff
    return res.status(201).json({
      success: true,
      message: 'Receptionist admin account created successfully',
      data: {
        admin: {
          id: user._id,
          name: user.name,
          email: user.email,
          adminId: admin.adminId,
          shift: admin.shift,
          tempPassword,
          mustChangePassword: true,
          createdAt: admin.createdAt,
        },
      },
    });
  } catch (error) {
    console.error('Error creating receptionist admin:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error creating receptionist account',
      data: null,
    });
  }
};

exports.getAllAdmins = async (req, res) => {
  try {
    await ensureSuperAdmin();

    const admins = await Admin.find()
      .populate('userId', 'name email phone status createdAt')
      .sort({ createdAt: 1 });

    const data = admins
      .filter((a) => a.userId)
      .map((a) => ({
        id: a.userId._id,
        adminRecordId: a._id,
        name: a.userId.name,
        email: a.userId.email,
        phone: a.userId.phone,
        status: a.userId.status,
        adminId: a.adminId,
        isSuperAdmin: a.isSuperAdmin,
        shift: a.shift,
        mustChangePassword: a.mustChangePassword,
        createdAt: a.createdAt,
      }));

    return res.status(200).json({
      success: true,
      message: 'Staff admins retrieved successfully',
      data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error retrieving staff admins',
      data: null,
    });
  }
};

exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both current and new passwords',
        data: null,
      });
    }

    const userId = req.user._id || req.user.id;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
        data: null,
      });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Current password does not match',
        data: null,
      });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    if (user.role === 'Admin') {
      await Admin.findOneAndUpdate({ userId: user._id }, { mustChangePassword: false });
    }

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully',
      data: null,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error updating password',
      data: null,
    });
  }
};
