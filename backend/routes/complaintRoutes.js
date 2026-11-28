const express = require('express');
const { body } = require('express-validator');
const complaintController = require('../controllers/complaintController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');

const router = express.Router();

// Public endpoints for landing page, tracking, and heatmap
router.get('/public/stats', complaintController.getPublicStats);
router.get('/public/recent', complaintController.getPublicRecent);
router.get('/heatmap', complaintController.getHeatmapData);
router.get('/track/:complaintId', complaintController.trackComplaintByCode);

// Duplicate detection (authenticated citizen/admin)
router.post('/check-duplicate', protect, complaintController.checkDuplicates);

// List & Create complaints
router.get('/', protect, complaintController.getComplaints);

router.post(
  '/',
  protect,
  authorize('citizen', 'admin'),
  upload.array('images', 5),
  [
    body('title')
      .trim()
      .isLength({ min: 5, max: 160 })
      .withMessage('Title must be between 5 and 160 characters.'),
    body('description')
      .trim()
      .isLength({ min: 10, max: 3000 })
      .withMessage('Description must be between 10 and 3000 characters.'),
    body('category').trim().notEmpty().withMessage('Category is required.'),
    body('address').trim().notEmpty().withMessage('Location address is required.'),
    body('lat').notEmpty().withMessage('Latitude is required.'),
    body('lng').notEmpty().withMessage('Longitude is required.')
  ],
  validateRequest,
  complaintController.createComplaint
);

// Single complaint details & workflow actions
router.get('/:id', protect, complaintController.getComplaintById);

router.patch(
  '/:id/status',
  protect,
  authorize('admin', 'citizen'),
  [body('status').trim().notEmpty().withMessage('New status is required.')],
  validateRequest,
  complaintController.updateComplaintStatus
);

router.patch(
  '/:id/assign',
  protect,
  authorize('admin'),
  [body('workerId').trim().notEmpty().withMessage('Worker ID is required.')],
  validateRequest,
  complaintController.assignComplaint
);

router.patch(
  '/:id/priority',
  protect,
  authorize('admin'),
  [body('priority').trim().notEmpty().withMessage('Priority is required.')],
  validateRequest,
  complaintController.updatePriority
);

router.post(
  '/:id/remarks',
  protect,
  authorize('admin', 'worker'),
  [body('remark').trim().notEmpty().withMessage('Remark text is required.')],
  validateRequest,
  complaintController.addInternalRemark
);

router.post('/:id/support', protect, authorize('citizen', 'admin'), complaintController.supportComplaint);

router.post(
  '/:id/feedback',
  protect,
  authorize('citizen'),
  upload.array('images', 3),
  [
    body('rating')
      .isInt({ min: 1, max: 5 })
      .withMessage('Rating must be an integer between 1 and 5.')
  ],
  validateRequest,
  complaintController.submitFeedback
);

router.post('/:id/reopen', protect, authorize('citizen', 'admin'), complaintController.reopenComplaint);

module.exports = router;
