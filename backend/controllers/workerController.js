const mongoose = require('mongoose');
const Complaint = require('../models/Complaint');
const { createHttpError, asyncHandler } = require('../utils/apiError');
const { persistUploadedImages } = require('../middleware/uploadMiddleware');
const {
  createAndEmitNotification,
  notifyAllAdmins,
  emitComplaintUpdate
} = require('../services/notificationService');

const findWorkerTask = async (identifier, workerId) => {
  const query = mongoose.Types.ObjectId.isValid(identifier)
    ? { $or: [{ _id: identifier }, { complaintId: identifier.toUpperCase() }] }
    : { complaintId: identifier.toUpperCase() };

  const complaint = await Complaint.findOne(query)
    .populate('citizen', 'name email phone')
    .populate('assignedWorker', 'name email department');

  if (!complaint) {
    throw createHttpError(404, 'Assigned complaint task not found.');
  }

  if (
    !complaint.assignedWorker ||
    complaint.assignedWorker._id.toString() !== workerId.toString()
  ) {
    throw createHttpError(403, 'You are not authorized to modify this complaint.');
  }

  return complaint;
};

/**
 * GET /api/worker/tasks
 */
const getWorkerTasks = asyncHandler(async (req, res) => {
  const { status, search } = req.query;
  const query = { assignedWorker: req.user._id };

  if (status && status !== 'All') {
    if (status === 'Pending') {
      query.status = { $in: ['Assigned', 'Reopened'] };
    } else if (status === 'Completed') {
      query.status = { $in: ['Resolved', 'Closed'] };
    } else {
      query.status = status;
    }
  }

  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [
      { complaintId: regex },
      { title: regex },
      { 'location.address': regex }
    ];
  }

  const [tasks, allAssigned] = await Promise.all([
    Complaint.find(query)
      .populate('citizen', 'name phone email')
      .sort({ isOverdue: -1, deadline: 1, createdAt: -1 })
      .lean(),
    Complaint.find({ assignedWorker: req.user._id }).select('status isOverdue').lean()
  ]);

  const summary = {
    totalAssigned: allAssigned.length,
    pendingTasks: allAssigned.filter((t) => ['Assigned', 'Reopened'].includes(t.status)).length,
    inProgressTasks: allAssigned.filter((t) => t.status === 'In Progress').length,
    completedTasks: allAssigned.filter((t) => ['Resolved', 'Closed'].includes(t.status)).length,
    overdueTasks: allAssigned.filter(
      (t) => t.isOverdue && !['Resolved', 'Closed', 'Rejected'].includes(t.status)
    ).length
  };

  res.json({
    success: true,
    summary,
    tasks
  });
});

/**
 * PATCH /api/worker/tasks/:id/accept
 */
const acceptTask = asyncHandler(async (req, res) => {
  const { remarks } = req.body;
  const complaint = await findWorkerTask(req.params.id, req.user._id);

  if (!['Assigned', 'Reopened'].includes(complaint.status)) {
    throw createHttpError(400, `Cannot accept task in "${complaint.status}" status.`);
  }

  complaint.workerAcceptanceStatus = 'Accepted';
  complaint.timeline.push({
    previousStatus: complaint.status,
    newStatus: complaint.status,
    changedBy: req.user._id,
    changedByName: req.user.name,
    changedByRole: req.user.role,
    timestamp: new Date(),
    remarks: remarks?.trim() || `Field worker ${req.user.name} accepted the task.`
  });

  await complaint.save();

  await notifyAllAdmins({
    title: `Task Accepted: ${complaint.complaintId}`,
    message: `${req.user.name} accepted "${complaint.title}".`,
    type: 'worker_update',
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  emitComplaintUpdate(complaint, 'complaint:workerUpdate');

  res.json({
    success: true,
    message: 'Task accepted successfully.',
    complaint
  });
});

/**
 * PATCH /api/worker/tasks/:id/reject
 */
const rejectTask = asyncHandler(async (req, res) => {
  const { remarks } = req.body;
  if (!remarks || !remarks.trim()) {
    throw createHttpError(400, 'Please provide a reason for rejecting this task.');
  }

  const complaint = await findWorkerTask(req.params.id, req.user._id);

  if (!['Assigned', 'Reopened'].includes(complaint.status)) {
    throw createHttpError(400, `Cannot reject task in "${complaint.status}" status.`);
  }

  const previousStatus = complaint.status;
  complaint.assignedWorker = null;
  complaint.workerAcceptanceStatus = 'Rejected';
  complaint.status = 'Under Review';

  complaint.timeline.push({
    previousStatus,
    newStatus: 'Under Review',
    changedBy: req.user._id,
    changedByName: req.user.name,
    changedByRole: req.user.role,
    timestamp: new Date(),
    remarks: `Task declined by ${req.user.name}: ${remarks.trim()}`
  });

  await complaint.save();

  await notifyAllAdmins({
    title: `Task Declined: ${complaint.complaintId}`,
    message: `${req.user.name} declined "${complaint.title}". Reason: ${remarks.trim()}`,
    type: 'worker_update',
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  emitComplaintUpdate(complaint, 'complaint:workerUpdate');

  res.json({
    success: true,
    message: 'Task declined and returned to Under Review for reassignment.',
    complaint
  });
});

/**
 * PATCH /api/worker/tasks/:id/start
 */
const startTask = asyncHandler(async (req, res) => {
  const { remarks } = req.body;
  const complaint = await findWorkerTask(req.params.id, req.user._id);

  if (!['Assigned', 'Reopened', 'In Progress'].includes(complaint.status)) {
    throw createHttpError(400, `Cannot start work from "${complaint.status}" status.`);
  }

  const uploadedImages = req.files?.length
    ? await persistUploadedImages(req.files, 'resolution')
    : [];

  uploadedImages.forEach((img) => {
    complaint.resolutionImages.push({
      ...img,
      stage: 'before',
      caption: 'Before work started',
      uploadedBy: req.user._id
    });
  });

  const previousStatus = complaint.status;
  complaint.status = 'In Progress';
  complaint.workerAcceptanceStatus = 'Accepted';

  complaint.timeline.push({
    previousStatus,
    newStatus: 'In Progress',
    changedBy: req.user._id,
    changedByName: req.user.name,
    changedByRole: req.user.role,
    timestamp: new Date(),
    remarks: remarks?.trim() || `${req.user.name} started on-site work.`
  });

  await complaint.save();

  await createAndEmitNotification({
    recipient: complaint.citizen._id,
    title: `Work Started: ${complaint.complaintId}`,
    message: `${req.user.name} has started working on "${complaint.title}".`,
    type: 'worker_update',
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  await notifyAllAdmins({
    title: `Work In Progress: ${complaint.complaintId}`,
    message: `${req.user.name} started work on "${complaint.title}".`,
    type: 'worker_update',
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  emitComplaintUpdate(complaint, 'complaint:statusChanged');

  res.json({
    success: true,
    message: 'Work started! Complaint is now In Progress.',
    complaint
  });
});

/**
 * PATCH /api/worker/tasks/:id/progress
 * Upload before/progress images and add worker remarks while In Progress.
 */
const addTaskProgress = asyncHandler(async (req, res) => {
  const { remarks, stage = 'progress', caption } = req.body;
  const complaint = await findWorkerTask(req.params.id, req.user._id);

  const uploadedImages = req.files?.length
    ? await persistUploadedImages(req.files, 'resolution')
    : [];

  if (!uploadedImages.length && (!remarks || !remarks.trim())) {
    throw createHttpError(400, 'Please provide progress remarks or at least one image.');
  }

  const validStage = ['before', 'progress', 'after'].includes(stage) ? stage : 'progress';
  uploadedImages.forEach((img) => {
    complaint.resolutionImages.push({
      ...img,
      stage: validStage,
      caption: caption || remarks || 'Progress update',
      uploadedBy: req.user._id
    });
  });

  complaint.timeline.push({
    previousStatus: complaint.status,
    newStatus: complaint.status,
    changedBy: req.user._id,
    changedByName: req.user.name,
    changedByRole: req.user.role,
    timestamp: new Date(),
    remarks: remarks?.trim() || `Uploaded ${uploadedImages.length} ${validStage} photo(s).`
  });

  await complaint.save();

  await createAndEmitNotification({
    recipient: complaint.citizen._id,
    title: `Progress Update: ${complaint.complaintId}`,
    message: `${req.user.name} posted an update on "${complaint.title}".`,
    type: 'worker_update',
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  emitComplaintUpdate(complaint, 'complaint:workerUpdate');

  res.json({
    success: true,
    message: 'Progress update saved.',
    complaint
  });
});

/**
 * PATCH /api/worker/tasks/:id/resolve
 */
const resolveTask = asyncHandler(async (req, res) => {
  const { remarks } = req.body;
  const complaint = await findWorkerTask(req.params.id, req.user._id);

  if (!['Assigned', 'In Progress', 'Reopened'].includes(complaint.status)) {
    throw createHttpError(400, `Cannot resolve task in "${complaint.status}" status.`);
  }

  const uploadedImages = req.files?.length
    ? await persistUploadedImages(req.files, 'resolution')
    : [];

  uploadedImages.forEach((img) => {
    complaint.resolutionImages.push({
      ...img,
      stage: 'after',
      caption: 'After resolution',
      uploadedBy: req.user._id
    });
  });

  const previousStatus = complaint.status;
  complaint.status = 'Resolved';
  complaint.resolvedAt = new Date();
  complaint.isOverdue = false;

  complaint.timeline.push({
    previousStatus,
    newStatus: 'Resolved',
    changedBy: req.user._id,
    changedByName: req.user.name,
    changedByRole: req.user.role,
    timestamp: new Date(),
    remarks: remarks?.trim() || `Issue resolved by field worker ${req.user.name}.`
  });

  await complaint.save();

  await createAndEmitNotification({
    recipient: complaint.citizen._id,
    title: `Complaint Resolved: ${complaint.complaintId}`,
    message: `Your complaint "${complaint.title}" has been marked as Resolved. Please share your feedback!`,
    type: 'complaint_resolved',
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  await notifyAllAdmins({
    title: `Complaint Resolved: ${complaint.complaintId}`,
    message: `${req.user.name} resolved "${complaint.title}".`,
    type: 'complaint_resolved',
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  emitComplaintUpdate(complaint, 'complaint:resolved');

  res.json({
    success: true,
    message: 'Task marked as Resolved!',
    complaint
  });
});

module.exports = {
  getWorkerTasks,
  acceptTask,
  rejectTask,
  startTask,
  addTaskProgress,
  resolveTask
};
