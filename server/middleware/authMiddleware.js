const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Admin = require('../models/Admin');
const JWT_SECRET = process.env.JWT_SECRET || 'medinova_dev_jwt_secret';

exports.protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Authorization token missing',
        data: null,
      });
    }

    const token = authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authorization token missing',
        data: null,
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User not found',
        data: null,
      });
    }

    if (user.status === 'Inactive') return res.status(403).json({message:'Account inactive'});
    req.user = user;
    if (user.role === 'Admin') {
      const record = await Admin.findOne({ userId: user._id }).lean();
      if (!record || user.status === 'Inactive') return res.status(403).json({ message: 'Staff access unavailable' });
      req.user.adminId = record.adminId;
      req.user.isSuperAdmin = record.isSuperAdmin === true;
      req.user.shift = record.shift;
      req.user.mustChangePassword = record.mustChangePassword;
    }

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token',
      data: null,
    });
  }
};

exports.authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized',
        data: null,
      });
    }

    const staffRole = req.user.isSuperAdmin ? 'SuperAdmin' : 'Reception';
    if (!roles.includes(req.user.role) && !(req.user.role === 'Admin' && roles.includes(staffRole))) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to access this resource',
        data: null,
      });
    }

    next();
  };
};
