const mongoose = require('mongoose');
const Complaint = require('../models/Complaint');
const User = require('../models/User');
const { COMPLAINT_STATUSES, PRIORITIES } = require('../config/constants');
const { createHttpError, asyncHandler } = require('../utils/apiError');
const { persistUploadedImages } = require('../middleware/uploadMiddleware');
const {
  calculateDeadline,
  generateComplaintId,
  resolveDepartmentForCategory
} = require('../utils/complaintHelpers');
const { findPotentialDuplicates } = require('../services/duplicateService');
const {
  createAndEmitNotification,
  notifyAllAdmins,
  emitComplaintUpdate
} = require('../services/notificationService');

const findComplaintByIdentifier = async (identifier) => {
  const query = mongoose.Types.ObjectId.isValid(identifier)
    ? { $or: [{ _id: identifier }, { complaintId: identifier.toUpperCase() }] }
    : { complaintId: identifier.toUpperCase() };

  return Complaint.findOne(query)
    .populate('citizen', 'name email phone profileImage')
    .populate('assignedWorker', 'name email phone department profileImage')
    .populate('timeline.changedBy', 'name role');
};

/**
 * POST /api/complaints/check-duplicate
 */
const checkDuplicates = asyncHandler(async (req, res) => {
  const { title, description, category, lat, lng } = req.body;
  const duplicates = await findPotentialDuplicates({
    title,
    description,
    category,
    lat,
    lng
  });

  res.json({
    success: true,
    hasDuplicates: duplicates.length > 0,
    duplicates
  });
});

/**
 * POST /api/complaints
 */
const createComplaint = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    category,
    priority: suggestedPriority,
    address,
    landmark,
    ward,
    lat,
    lng
  } = req.body;

  const latitude = Number(lat);
  const longitude = Number(lng);
  if (
    Number.isNaN(latitude) ||
    Number.isNaN(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw createHttpError(400, 'Please select a valid latitude and longitude on the map.');
  }

  const normalizedPriority = PRIORITIES.includes(suggestedPriority) ? suggestedPriority : 'Medium';
  const complaintId = await generateComplaintId();
  const department = await resolveDepartmentForCategory(category);
  const deadline = calculateDeadline(normalizedPriority);

  const uploadedImages = req.files?.length
    ? await persistUploadedImages(req.files, 'complaints')
    : [];

  const images = uploadedImages.map((img) => ({
    ...img,
    stage: 'issue',
    uploadedBy: req.user._id
  }));

  const complaint = await Complaint.create({
    complaintId,
    title: title.trim(),
    description: description.trim(),
    category: category.trim(),
    department,
    priority: normalizedPriority,
    citizenSuggestedPriority: normalizedPriority,
    status: 'Submitted',
    citizen: req.user._id,
    images,
    location: {
      type: 'Point',
      coordinates: [longitude, latitude],
      lat: latitude,
      lng: longitude,
      address: address.trim(),
      landmark: landmark ? landmark.trim() : '',
      ward: ward ? ward.trim() : ''
    },
    deadline,
    timeline: [
      {
        previousStatus: null,
        newStatus: 'Submitted',
        changedBy: req.user._id,
        changedByName: req.user.name,
        changedByRole: req.user.role,
        timestamp: new Date(),
        remarks: 'Complaint submitted by citizen.'
      }
    ]
  });

  await notifyAllAdmins({
    title: `New Complaint: ${complaint.complaintId}`,
    message: `${req.user.name} reported "${complaint.title}" (${complaint.category}).`,
    type: 'complaint_submitted',
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  await createAndEmitNotification({
    recipient: req.user._id,
    title: `Complaint Received: ${complaint.complaintId}`,
    message: `Your complaint "${complaint.title}" has been registered with ${complaint.department}.`,
    type: 'complaint_submitted',
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  emitComplaintUpdate(complaint, 'complaint:created');

  res.status(201).json({
    success: true,
    message: 'Complaint submitted successfully.',
    complaint
  });
});

/**
 * GET /api/complaints
 * Citizens see their own complaints; Admins see all complaints; Workers see assigned complaints.
 */
const getComplaints = asyncHandler(async (req, res) => {
  const {
    status,
    category,
    priority,
    department,
    overdue,
    search,
    startDate,
    endDate,
    page = 1,
    limit = 12,
    sort = '-createdAt'
  } = req.query;

  const query = {};

  if (req.user.role === 'citizen') {
    query.citizen = req.user._id;
  } else if (req.user.role === 'worker') {
    query.assignedWorker = req.user._id;
  }

  if (status && status !== 'All') {
    if (status === 'Pending') {
      query.status = { $in: ['Submitted', 'Under Review', 'Assigned', 'Reopened'] };
    } else if (status === 'ResolvedGroup') {
      query.status = { $in: ['Resolved', 'Closed'] };
    } else if (COMPLAINT_STATUSES.includes(status)) {
      query.status = status;
    }
  }

  if (category && category !== 'All') query.category = category;
  if (priority && priority !== 'All') query.priority = priority;
  if (department && department !== 'All') query.department = department;
  if (overdue === 'true') query.isOverdue = true;

  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) query.createdAt.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [
      { complaintId: regex },
      { title: regex },
      { description: regex },
      { 'location.address': regex }
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 12));
  const skip = (pageNum - 1) * limitNum;

  const allowedSorts = {
    '-createdAt': { createdAt: -1 },
    createdAt: { createdAt: 1 },
    '-updatedAt': { updatedAt: -1 },
    deadline: { deadline: 1 },
    '-escalationLevel': { escalationLevel: -1, createdAt: -1 }
  };
  const sortObj = allowedSorts[sort] || { createdAt: -1 };

  const [complaints, total] = await Promise.all([
    Complaint.find(query)
      .populate('citizen', 'name email phone')
      .populate('assignedWorker', 'name email phone department')
      .sort(sortObj)
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Complaint.countDocuments(query)
  ]);

  // Also return role-scoped summary counts for dashboards
  const scopeMatch =
    req.user.role === 'citizen'
      ? { citizen: req.user._id }
      : req.user.role === 'worker'
        ? { assignedWorker: req.user._id }
        : {};

  const statusCountsRaw = await Complaint.aggregate([
    { $match: scopeMatch },
    { $group: { _id: '$status', count: { $sum: 1 } } }
  ]);

  const statusMap = {};
  statusCountsRaw.forEach((s) => {
    statusMap[s._id] = s.count;
  });

  const totalScope = Object.values(statusMap).reduce((sum, n) => sum + n, 0);
  const summary = {
    total: totalScope,
    submitted: statusMap.Submitted || 0,
    underReview: statusMap['Under Review'] || 0,
    assigned: statusMap.Assigned || 0,
    inProgress: statusMap['In Progress'] || 0,
    resolved: (statusMap.Resolved || 0) + (statusMap.Closed || 0),
    pending:
      (statusMap.Submitted || 0) +
      (statusMap['Under Review'] || 0) +
      (statusMap.Assigned || 0) +
      (statusMap.Reopened || 0),
    reopened: statusMap.Reopened || 0,
    rejected: statusMap.Rejected || 0
  };

  res.json({
    success: true,
    complaints,
    summary,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum) || 1
    }
  });
});

/**
 * GET /api/complaints/public/stats
 * Real-time public stats for Landing Page.
 */
const getPublicStats = asyncHandler(async (req, res) => {
  const [totalComplaints, resolvedCount, activeWorkers, avgRatingAgg, categoryCounts] =
    await Promise.all([
      Complaint.countDocuments(),
      Complaint.countDocuments({ status: { $in: ['Resolved', 'Closed'] } }),
      User.countDocuments({ role: 'worker', isActive: true }),
      Complaint.aggregate([
        { $match: { 'feedback.rating': { $exists: true, $ne: null } } },
        { $group: { _id: null, avgRating: { $avg: '$feedback.rating' }, count: { $sum: 1 } } }
      ]),
      Complaint.aggregate([
        { $group: { _id: '$category', count: { $sum: 1 } } }
      ])
    ]);

  const resolutionRate =
    totalComplaints > 0 ? Math.round((resolvedCount / totalComplaints) * 100) : 0;

  res.json({
    success: true,
    stats: {
      totalComplaints,
      resolvedComplaints: resolvedCount,
      inProgressComplaints: await Complaint.countDocuments({
        status: { $in: ['Assigned', 'In Progress'] }
      }),
      activeWorkers,
      resolutionRate,
      averageRating: avgRatingAgg[0] ? Number(avgRatingAgg[0].avgRating.toFixed(1)) : 0,
      feedbackCount: avgRatingAgg[0]?.count || 0,
      categoryCounts
    }
  });
});

/**
 * GET /api/complaints/public/recent
 * Public recent resolved complaints and feedback testimonials for Landing Page.
 */
const getPublicRecent = asyncHandler(async (req, res) => {
  const [recentResolved, testimonials] = await Promise.all([
    Complaint.find({ status: { $in: ['Resolved', 'Closed'] } })
      .select('complaintId title category department status location.address resolvedAt updatedAt images resolutionImages')
      .sort({ resolvedAt: -1, updatedAt: -1 })
      .limit(6)
      .lean(),
    Complaint.find({
      status: { $in: ['Resolved', 'Closed'] },
      'feedback.rating': { $gte: 4 },
      'feedback.comment': { $exists: true, $ne: '' }
    })
      .populate('citizen', 'name profileImage')
      .select('complaintId title category feedback citizen')
      .sort({ 'feedback.submittedAt': -1 })
      .limit(6)
      .lean()
  ]);

  res.json({
    success: true,
    recentResolved,
    testimonials
  });
});

/**
 * GET /api/complaints/heatmap
 */
const getHeatmapData = asyncHandler(async (req, res) => {
  const { category, status, startDate, endDate } = req.query;
  const query = {};

  if (category && category !== 'All') query.category = category;
  if (status && status !== 'All') query.status = status;
  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) query.createdAt.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  const complaints = await Complaint.find(query)
    .select('complaintId title category status priority isOverdue escalationLevel location createdAt')
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();

  const priorityWeight = { Low: 0.4, Medium: 0.6, High: 0.85, Critical: 1.0 };

  const points = complaints.map((c) => ({
    _id: c._id,
    complaintId: c.complaintId,
    title: c.title,
    category: c.category,
    status: c.status,
    priority: c.priority,
    isOverdue: c.isOverdue,
    address: c.location?.address || '',
    lat: c.location?.lat,
    lng: c.location?.lng,
    weight: Math.min(1, (priorityWeight[c.priority] || 0.5) + (c.isOverdue ? 0.25 : 0)),
    createdAt: c.createdAt
  }));

  res.json({
    success: true,
    count: points.length,
    points
  });
});

/**
 * GET /api/complaints/track/:complaintId
 * Public tracking endpoint by CIV-YYYY-XXXXXX code (strips sensitive PII & internal remarks).
 */
const trackComplaintByCode = asyncHandler(async (req, res) => {
  const code = (req.params.complaintId || '').trim().toUpperCase();
  const complaint = await Complaint.findOne({ complaintId: code })
    .populate('assignedWorker', 'name department')
    .select('-internalRemarks')
    .lean();

  if (!complaint) {
    throw createHttpError(404, `No complaint found with ID "${code}".`);
  }

  res.json({
    success: true,
    complaint: {
      _id: complaint._id,
      complaintId: complaint.complaintId,
      title: complaint.title,
      description: complaint.description,
      category: complaint.category,
      department: complaint.department,
      priority: complaint.priority,
      status: complaint.status,
      isOverdue: complaint.isOverdue,
      escalationLevel: complaint.escalationLevel,
      deadline: complaint.deadline,
      location: complaint.location,
      images: complaint.images,
      resolutionImages: complaint.resolutionImages,
      assignedWorker: complaint.assignedWorker
        ? { name: complaint.assignedWorker.name, department: complaint.assignedWorker.department }
        : null,
      supportCount: complaint.supportCount || 0,
      timeline: complaint.timeline,
      feedback: complaint.feedback,
      createdAt: complaint.createdAt,
      updatedAt: complaint.updatedAt,
      resolvedAt: complaint.resolvedAt
    }
  });
});

/**
 * GET /api/complaints/:id
 */
const getComplaintById = asyncHandler(async (req, res) => {
  const complaint = await findComplaintByIdentifier(req.params.id);
  if (!complaint) {
    throw createHttpError(404, 'Complaint not found.');
  }

  const isOwner =
    complaint.citizen && complaint.citizen._id.toString() === req.user._id.toString();
  const isAssignedWorker =
    complaint.assignedWorker &&
    complaint.assignedWorker._id.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';

  // Workers can only inspect complaints assigned to them
  if (req.user.role === 'worker' && !isAssignedWorker) {
    throw createHttpError(403, 'You can only view complaints assigned to you.');
  }

  const obj = complaint.toObject();
  const hasSupported = (obj.supporters || []).some(
    (s) => s.toString() === req.user._id.toString()
  );

  // If another citizen is viewing via duplicate detection or tracking, redact private PII & internal remarks
  if (!isOwner && !isAdmin && !isAssignedWorker) {
    delete obj.internalRemarks;
    if (obj.citizen) {
      obj.citizen = { _id: obj.citizen._id, name: obj.citizen.name };
    }
  } else if (req.user.role === 'citizen') {
    delete obj.internalRemarks;
  }

  res.json({
    success: true,
    isOwner,
    hasSupported,
    complaint: obj
  });
});

/**
 * PATCH /api/complaints/:id/status (Admin primarily; owner may close Resolved complaint)
 */
const updateComplaintStatus = asyncHandler(async (req, res) => {
  const { status, remarks, priority } = req.body;
  const complaint = await findComplaintByIdentifier(req.params.id);
  if (!complaint) {
    throw createHttpError(404, 'Complaint not found.');
  }

  if (!COMPLAINT_STATUSES.includes(status)) {
    throw createHttpError(400, `Invalid status "${status}".`);
  }

  const isOwner =
    complaint.citizen && complaint.citizen._id.toString() === req.user._id.toString();

  if (req.user.role === 'citizen') {
    if (!(isOwner && complaint.status === 'Resolved' && status === 'Closed')) {
      throw createHttpError(403, 'Citizens can only close their own resolved complaints.');
    }
  } else if (req.user.role !== 'admin') {
    throw createHttpError(403, 'Only administrators can directly change complaint status.');
  }

  const previousStatus = complaint.status;
  complaint.status = status;

  if (priority && PRIORITIES.includes(priority) && req.user.role === 'admin') {
    complaint.priority = priority;
    complaint.deadline = calculateDeadline(priority, complaint.createdAt);
  }

  if (status === 'Resolved') {
    complaint.resolvedAt = new Date();
    complaint.isOverdue = false;
  } else if (status === 'Closed') {
    complaint.closedAt = new Date();
    complaint.isOverdue = false;
  } else if (status === 'Rejected') {
    complaint.isOverdue = false;
  }

  complaint.timeline.push({
    previousStatus,
    newStatus: status,
    changedBy: req.user._id,
    changedByName: req.user.name,
    changedByRole: req.user.role,
    timestamp: new Date(),
    remarks: remarks ? remarks.trim() : `Status changed from ${previousStatus} to ${status}.`
  });

  await complaint.save();

  const notifType = status === 'Resolved' ? 'complaint_resolved' : 'status_changed';

  await createAndEmitNotification({
    recipient: complaint.citizen._id || complaint.citizen,
    title: `Status Update: ${complaint.complaintId}`,
    message: `Your complaint "${complaint.title}" moved from ${previousStatus} to ${status}.`,
    type: notifType,
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  if (complaint.assignedWorker) {
    await createAndEmitNotification({
      recipient: complaint.assignedWorker._id || complaint.assignedWorker,
      title: `Complaint Updated: ${complaint.complaintId}`,
      message: `Complaint "${complaint.title}" is now ${status}.`,
      type: notifType,
      complaint: complaint._id,
      complaintCode: complaint.complaintId
    });
  }

  emitComplaintUpdate(complaint, 'complaint:statusChanged');

  res.json({
    success: true,
    message: `Complaint status updated to ${status}.`,
    complaint
  });
});

/**
 * PATCH /api/complaints/:id/assign (Admin)
 */
const assignComplaint = asyncHandler(async (req, res) => {
  const { workerId, priority, remarks } = req.body;
  const complaint = await findComplaintByIdentifier(req.params.id);
  if (!complaint) {
    throw createHttpError(404, 'Complaint not found.');
  }

  const worker = await User.findById(workerId);
  if (!worker || worker.role !== 'worker') {
    throw createHttpError(400, 'Selected user is not a valid field worker.');
  }
  if (!worker.isActive) {
    throw createHttpError(400, 'Selected field worker account is inactive.');
  }

  const previousStatus = complaint.status;
  complaint.assignedWorker = worker._id;
  complaint.workerAcceptanceStatus = 'Pending';

  if (priority && PRIORITIES.includes(priority)) {
    complaint.priority = priority;
    complaint.deadline = calculateDeadline(priority, complaint.createdAt);
  }

  if (['Submitted', 'Under Review', 'Reopened', 'Assigned'].includes(complaint.status)) {
    complaint.status = 'Assigned';
  }

  complaint.timeline.push({
    previousStatus,
    newStatus: complaint.status,
    changedBy: req.user._id,
    changedByName: req.user.name,
    changedByRole: req.user.role,
    timestamp: new Date(),
    remarks:
      remarks?.trim() ||
      `Assigned to field worker ${worker.name}${worker.department ? ` (${worker.department})` : ''}.`
  });

  await complaint.save();
  await complaint.populate('assignedWorker', 'name email phone department profileImage');

  await createAndEmitNotification({
    recipient: worker._id,
    title: `New Task Assigned: ${complaint.complaintId}`,
    message: `You have been assigned "${complaint.title}" (${complaint.priority} priority).`,
    type: 'complaint_assigned',
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  await createAndEmitNotification({
    recipient: complaint.citizen._id || complaint.citizen,
    title: `Worker Assigned: ${complaint.complaintId}`,
    message: `${worker.name} has been assigned to resolve "${complaint.title}".`,
    type: 'complaint_assigned',
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  emitComplaintUpdate(complaint, 'complaint:assigned');

  res.json({
    success: true,
    message: `Complaint assigned to ${worker.name}.`,
    complaint
  });
});

/**
 * PATCH /api/complaints/:id/priority (Admin)
 */
const updatePriority = asyncHandler(async (req, res) => {
  const { priority, remarks } = req.body;
  if (!PRIORITIES.includes(priority)) {
    throw createHttpError(400, 'Invalid priority value.');
  }

  const complaint = await findComplaintByIdentifier(req.params.id);
  if (!complaint) {
    throw createHttpError(404, 'Complaint not found.');
  }

  const oldPriority = complaint.priority;
  complaint.priority = priority;
  complaint.deadline = calculateDeadline(priority, complaint.createdAt);
  complaint.isOverdue =
    complaint.deadline < new Date() && !['Resolved', 'Closed', 'Rejected'].includes(complaint.status);

  complaint.internalRemarks.push({
    remark:
      remarks?.trim() || `Priority changed from ${oldPriority} to ${priority} by ${req.user.name}.`,
    addedBy: req.user._id,
    addedByName: req.user.name,
    addedByRole: req.user.role
  });

  await complaint.save();
  emitComplaintUpdate(complaint, 'complaint:updated');

  res.json({
    success: true,
    message: `Priority updated to ${priority}.`,
    complaint
  });
});

/**
 * POST /api/complaints/:id/remarks (Admin or Assigned Worker)
 */
const addInternalRemark = asyncHandler(async (req, res) => {
  const { remark } = req.body;
  if (!remark || !remark.trim()) {
    throw createHttpError(400, 'Remark text is required.');
  }

  const complaint = await findComplaintByIdentifier(req.params.id);
  if (!complaint) {
    throw createHttpError(404, 'Complaint not found.');
  }

  if (
    req.user.role === 'worker' &&
    (!complaint.assignedWorker ||
      complaint.assignedWorker._id.toString() !== req.user._id.toString())
  ) {
    throw createHttpError(403, 'You can only add remarks to your assigned tasks.');
  }

  complaint.internalRemarks.push({
    remark: remark.trim(),
    addedBy: req.user._id,
    addedByName: req.user.name,
    addedByRole: req.user.role
  });

  await complaint.save();

  res.status(201).json({
    success: true,
    message: 'Internal remark added.',
    internalRemarks: complaint.internalRemarks
  });
});

/**
 * POST /api/complaints/:id/support (Citizen)
 */
const supportComplaint = asyncHandler(async (req, res) => {
  const complaint = await findComplaintByIdentifier(req.params.id);
  if (!complaint) {
    throw createHttpError(404, 'Complaint not found.');
  }

  if (complaint.citizen._id.toString() === req.user._id.toString()) {
    throw createHttpError(400, 'You are already the reporter of this complaint.');
  }

  const alreadySupported = complaint.supporters.some(
    (s) => s.toString() === req.user._id.toString()
  );

  if (alreadySupported) {
    throw createHttpError(409, 'You have already supported this complaint.');
  }

  complaint.supporters.push(req.user._id);
  complaint.supportCount = complaint.supporters.length;
  await complaint.save();

  res.json({
    success: true,
    message: 'Thank you for supporting this existing complaint.',
    supportCount: complaint.supportCount
  });
});

/**
 * POST /api/complaints/:id/feedback (Citizen owner only)
 */
const submitFeedback = asyncHandler(async (req, res) => {
  const { rating, comment } = req.body;
  const complaint = await findComplaintByIdentifier(req.params.id);
  if (!complaint) {
    throw createHttpError(404, 'Complaint not found.');
  }

  if (complaint.citizen._id.toString() !== req.user._id.toString()) {
    throw createHttpError(403, 'Only the complaint owner can submit feedback.');
  }

  if (!['Resolved', 'Closed'].includes(complaint.status)) {
    throw createHttpError(400, 'Feedback can only be submitted after a complaint is resolved.');
  }

  if (complaint.feedback && complaint.feedback.rating) {
    throw createHttpError(409, 'Feedback has already been submitted for this complaint.');
  }

  const numericRating = Number(rating);
  if (Number.isNaN(numericRating) || numericRating < 1 || numericRating > 5) {
    throw createHttpError(400, 'Rating must be between 1 and 5.');
  }

  const uploadedImages = req.files?.length
    ? await persistUploadedImages(req.files, 'feedback')
    : [];

  complaint.feedback = {
    rating: numericRating,
    comment: comment ? comment.trim() : '',
    images: uploadedImages.map((img) => ({
      ...img,
      stage: 'feedback',
      uploadedBy: req.user._id
    })),
    submittedBy: req.user._id,
    submittedAt: new Date()
  };

  await complaint.save();

  await notifyAllAdmins({
    title: `Citizen Feedback: ${complaint.complaintId}`,
    message: `${req.user.name} rated resolution ${numericRating}/5 for "${complaint.title}".`,
    type: 'feedback_received',
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  if (complaint.assignedWorker) {
    await createAndEmitNotification({
      recipient: complaint.assignedWorker._id || complaint.assignedWorker,
      title: `Feedback Received: ${complaint.complaintId}`,
      message: `Citizen rated your work ${numericRating}/5 on "${complaint.title}".`,
      type: 'feedback_received',
      complaint: complaint._id,
      complaintCode: complaint.complaintId
    });
  }

  res.status(201).json({
    success: true,
    message: 'Feedback submitted successfully. Thank you!',
    feedback: complaint.feedback
  });
});

/**
 * POST /api/complaints/:id/reopen (Admin or Citizen owner)
 */
const reopenComplaint = asyncHandler(async (req, res) => {
  const { remarks } = req.body;
  const complaint = await findComplaintByIdentifier(req.params.id);
  if (!complaint) {
    throw createHttpError(404, 'Complaint not found.');
  }

  const isOwner = complaint.citizen._id.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';

  if (!isOwner && !isAdmin) {
    throw createHttpError(403, 'You are not authorized to reopen this complaint.');
  }

  if (!['Resolved', 'Closed', 'Rejected'].includes(complaint.status)) {
    throw createHttpError(400, 'Only Resolved, Closed, or Rejected complaints can be reopened.');
  }

  if (complaint.status === 'Rejected' && !isAdmin) {
    throw createHttpError(403, 'Only administrators can reopen a rejected complaint.');
  }

  const previousStatus = complaint.status;
  complaint.status = 'Reopened';
  complaint.resolvedAt = null;
  complaint.closedAt = null;
  complaint.deadline = calculateDeadline(complaint.priority, new Date());
  complaint.isOverdue = false;

  complaint.timeline.push({
    previousStatus,
    newStatus: 'Reopened',
    changedBy: req.user._id,
    changedByName: req.user.name,
    changedByRole: req.user.role,
    timestamp: new Date(),
    remarks: remarks?.trim() || 'Complaint reopened for further inspection.'
  });

  await complaint.save();

  await notifyAllAdmins({
    title: `Complaint Reopened: ${complaint.complaintId}`,
    message: `"${complaint.title}" was reopened by ${req.user.name}.`,
    type: 'status_changed',
    complaint: complaint._id,
    complaintCode: complaint.complaintId
  });

  if (complaint.assignedWorker) {
    await createAndEmitNotification({
      recipient: complaint.assignedWorker._id || complaint.assignedWorker,
      title: `Task Reopened: ${complaint.complaintId}`,
      message: `"${complaint.title}" has been reopened and requires attention.`,
      type: 'status_changed',
      complaint: complaint._id,
      complaintCode: complaint.complaintId
    });
  }

  emitComplaintUpdate(complaint, 'complaint:reopened');

  res.json({
    success: true,
    message: 'Complaint reopened successfully.',
    complaint
  });
});

module.exports = {
  checkDuplicates,
  createComplaint,
  getComplaints,
  getPublicStats,
  getPublicRecent,
  getHeatmapData,
  trackComplaintByCode,
  getComplaintById,
  updateComplaintStatus,
  assignComplaint,
  updatePriority,
  addInternalRemark,
  supportComplaint,
  submitFeedback,
  reopenComplaint
};
