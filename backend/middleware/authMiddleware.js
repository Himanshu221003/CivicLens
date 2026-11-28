const User = require('../models/User');
const { verifyToken } = require('../utils/jwt');
const { createHttpError, asyncHandler } = require('../utils/apiError');

const extractBearerToken = (req) => {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
};

const protect = asyncHandler(async (req, res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    throw createHttpError(401, 'Authentication required. Please log in.');
  }

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch (err) {
    throw createHttpError(401, 'Invalid or expired session token. Please log in again.');
  }

  const user = await User.findById(decoded.id);
  if (!user) {
    throw createHttpError(401, 'User account no longer exists.');
  }
  if (!user.isActive) {
    throw createHttpError(403, 'Your account has been deactivated. Contact an administrator.');
  }

  req.user = user;
  next();
});

const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = extractBearerToken(req);
  if (!token) return next();

  try {
    const decoded = verifyToken(token);
    const user = await User.findById(decoded.id);
    if (user && user.isActive) {
      req.user = user;
    }
  } catch {
    // Ignore invalid optional token
  }
  next();
});

const authorize = (...roles) => (req, res, next) => {
  if (!req.user) {
    return next(createHttpError(401, 'Authentication required.'));
  }
  if (!roles.includes(req.user.role)) {
    return next(
      createHttpError(403, `Access denied. Required role: ${roles.join(' or ')}.`)
    );
  }
  next();
};

module.exports = {
  protect,
  optionalAuth,
  authorize
};
