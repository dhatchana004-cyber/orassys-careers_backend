const jwt = require('jsonwebtoken');
const { User } = require('../models');

// Protect routes with JWT and candidate email fallback
exports.protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = await User.findByPk(decoded.id);
      if (req.user) {
        return next();
      }
    } catch (error) {
      // Token expired or invalid, check fallback
    }
  }

  // Fallback: Check email or userId in query or body
  const fallbackEmail = req.query?.email || req.body?.email;
  const fallbackUserId = req.query?.userId || req.body?.userId;

  if (fallbackUserId) {
    try {
      req.user = await User.findByPk(fallbackUserId);
      if (req.user) return next();
    } catch (e) {}
  }

  if (fallbackEmail) {
    try {
      req.user = await User.findOne({ where: { email: String(fallbackEmail).toLowerCase().trim() } });
      if (req.user) return next();

      const newUser = await User.create({
        name: req.body?.fullName || req.body?.name || fallbackEmail.split('@')[0],
        email: fallbackEmail.toLowerCase().trim(),
        phone: req.body?.phone || '919943887963',
        role: 'user'
      });
      req.user = newUser;
      return next();
    } catch (e) {}
  }

  // If GET request without user, allow proceeding so handler can return matched rows or []
  if (req.method === 'GET') {
    return next();
  }

  return res.status(401).json({ success: false, message: 'Not authorized to access this route' });
};

// Grant access to specific roles
exports.authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `User role ${req.user ? req.user.role : 'unknown'} is not authorized to access this route`,
      });
    }
    next();
  };
};
