const Notification = require('../models/Notification');
const { createHttpError, asyncHandler } = require('../utils/apiError');

/**
 * GET /api/notifications
 */
const getNotifications = asyncHandler(async (req, res) => {
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 25));

  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ recipient: req.user._id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean(),
    Notification.countDocuments({ recipient: req.user._id, isRead: false })
  ]);

  res.json({
    success: true,
    unreadCount,
    notifications
  });
});

/**
 * PATCH /api/notifications/:id/read
 */
const markAsRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.user._id },
    { isRead: true },
    { new: true }
  );

  if (!notification) {
    throw createHttpError(404, 'Notification not found.');
  }

  res.json({
    success: true,
    notification
  });
});

/**
 * PATCH /api/notifications/read-all
 */
const markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { recipient: req.user._id, isRead: false },
    { isRead: true }
  );

  res.json({
    success: true,
    message: 'All notifications marked as read.'
  });
});

module.exports = {
  getNotifications,
  markAsRead,
  markAllAsRead
};
