const express = require('express');
const { body } = require('express-validator');
const adminController = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/dashboard', adminController.getAdminDashboard);
router.get('/analytics', adminController.getAdminAnalytics);
router.get('/users', adminController.getUsers);

router.post(
  '/users',
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2-80 characters.'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required.'),
    body('phone').trim().isLength({ min: 6, max: 25 }).withMessage('Valid phone is required.'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters.'),
    body('role').isIn(['citizen', 'worker', 'admin']).withMessage('Role must be citizen, worker, or admin.')
  ],
  validateRequest,
  adminController.createUser
);

router.patch('/users/:id', adminController.updateUser);
router.get('/reports', adminController.getReports);

module.exports = router;
