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

    req.user = user;
    if (user.role === 'Admin') {
      if (decoded.adminId) {
        req.user.adminId = decoded.adminId;
        req.user.isSuperAdmin = !!decoded.isSuperAdmin;
      } else {
        const adminRecord = await Admin.findOne({ userId: user._id });
        if (adminRecord) {
          req.user.adminId = adminRecord.adminId;
          req.user.isSuperAdmin = !!adminRecord.isSuperAdmin;
        }
      }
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

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to access this resource',
        data: null,
      });
    }

    next();
  };
};
