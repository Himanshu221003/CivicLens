const Notification = require('../models/Notification');
const User = require('../models/User');

let ioInstance = null;

const setSocketIO = (io) => {
  ioInstance = io;
};

const getSocketIO = () => ioInstance;

/**
 * Persist a notification in MongoDB and push it in real time via Socket.IO.
 */
const createAndEmitNotification = async ({
  recipient,
  title,
  message,
  type = 'system',
  complaint = null,
  complaintCode = ''
}) => {
  if (!recipient) return null;

  const notification = await Notification.create({
    recipient,
    title,
    message,
    type,
    complaint,
    complaintCode
  });

  if (ioInstance) {
    ioInstance.to(`user:${recipient.toString()}`).emit('notification:new', {
      _id: notification._id,
      title: notification.title,
      message: notification.message,
      type: notification.type,
      complaint: notification.complaint,
      complaintCode: notification.complaintCode,
      isRead: notification.isRead,
      createdAt: notification.createdAt
    });
  }

  return notification;
};

/**
 * Notify all active administrators.
 */
const notifyAllAdmins = async ({
  title,
  message,
  type = 'system',
  complaint = null,
  complaintCode = ''
}) => {
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id').lean();
  if (!admins.length) return [];

  const created = await Promise.all(
    admins.map((admin) =>
      createAndEmitNotification({
        recipient: admin._id,
        title,
        message,
        type,
        complaint,
        complaintCode
      })
    )
  );
  return created;
};

/**
 * Broadcast complaint update events to relevant rooms.
 */
const emitComplaintUpdate = (complaint, eventName = 'complaint:updated') => {
  if (!ioInstance || !complaint) return;

  const payload = {
    id: complaint._id,
    complaintId: complaint.complaintId,
    title: complaint.title,
    status: complaint.status,
    priority: complaint.priority,
    isOverdue: complaint.isOverdue,
    escalationLevel: complaint.escalationLevel,
    updatedAt: complaint.updatedAt
  };

  ioInstance.to('role:admin').emit(eventName, payload);
  if (complaint.citizen) {
    const citizenId = complaint.citizen._id ? complaint.citizen._id : complaint.citizen;
    ioInstance.to(`user:${citizenId.toString()}`).emit(eventName, payload);
  }
  if (complaint.assignedWorker) {
    const workerId = complaint.assignedWorker._id
      ? complaint.assignedWorker._id
      : complaint.assignedWorker;
    ioInstance.to(`user:${workerId.toString()}`).emit(eventName, payload);
  }
  ioInstance.to(`complaint:${complaint._id.toString()}`).emit(eventName, payload);
};

module.exports = {
  setSocketIO,
  getSocketIO,
  createAndEmitNotification,
  notifyAllAdmins,
  emitComplaintUpdate
};
