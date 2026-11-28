const User = require('../models/User');
const { signToken } = require('../utils/jwt');
const { createHttpError, asyncHandler } = require('../utils/apiError');
const { persistUploadedImages } = require('../middleware/uploadMiddleware');

/**
 * POST /api/auth/register
 * Public registration creates a Citizen account.
 */
const register = asyncHandler(async (req, res) => {
  const { name, email, phone, password, address } = req.body;

  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    throw createHttpError(409, 'An account with this email already exists.');
  }

  const user = await User.create({
    name,
    email,
    phone,
    password,
    address: address || '',
    role: 'citizen'
  });

  const token = signToken(user);

  res.status(201).json({
    success: true,
    message: 'Registration successful. Welcome to CivicLens!',
    token,
    user: user.toPublicJSON()
  });
});

/**
 * POST /api/auth/login
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
  if (!user) {
    throw createHttpError(401, 'Invalid email or password.');
  }

  if (!user.isActive) {
    throw createHttpError(403, 'Your account is currently deactivated. Please contact an administrator.');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw createHttpError(401, 'Invalid email or password.');
  }

  const token = signToken(user);

  res.json({
    success: true,
    message: 'Logged in successfully.',
    token,
    user: user.toPublicJSON()
  });
});

/**
 * GET /api/auth/me
 */
const getMe = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    user: req.user.toPublicJSON()
  });
});

/**
 * POST /api/auth/logout
 */
const logout = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    message: 'Logged out successfully.'
  });
});

/**
 * PATCH /api/auth/profile
 */
const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, address } = req.body;
  const user = await User.findById(req.user._id);
  if (!user) {
    throw createHttpError(404, 'User not found.');
  }

  if (name) user.name = name.trim();
  if (phone) user.phone = phone.trim();
  if (typeof address === 'string') user.address = address.trim();

  if (req.file) {
    const uploaded = await persistUploadedImages([req.file], 'profiles');
    if (uploaded[0]) {
      user.profileImage = uploaded[0].url;
    }
  }

  await user.save();

  res.json({
    success: true,
    message: 'Profile updated successfully.',
    user: user.toPublicJSON()
  });
});

/**
 * PATCH /api/auth/password
 */
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+password');
  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw createHttpError(400, 'Current password is incorrect.');
  }

  user.password = newPassword;
  await user.save();

  res.json({
    success: true,
    message: 'Password updated successfully.'
  });
});

module.exports = {
  register,
  login,
  getMe,
  logout,
  updateProfile,
  changePassword
};
