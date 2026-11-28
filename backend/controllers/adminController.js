const Complaint = require('../models/Complaint');
const User = require('../models/User');
const Category = require('../models/Category');
const { ACTIVE_STATUSES, USER_ROLES } = require('../config/constants');
const { createHttpError, asyncHandler } = require('../utils/apiError');

/**
 * GET /api/admin/dashboard
 */
const getAdminDashboard = asyncHandler(async (req, res) => {
  const now = new Date();

  const [
    totalComplaints,
    statusBreakdown,
    overdueCount,
    escalatedComplaints,
    recentComplaints,
    totalCitizens,
    totalWorkers,
    activeCategories
  ] = await Promise.all([
    Complaint.countDocuments(),
    Complaint.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Complaint.countDocuments({
      status: { $in: ACTIVE_STATUSES },
      $or: [{ isOverdue: true }, { deadline: { $lt: now } }]
    }),
    Complaint.find({
      status: { $in: ACTIVE_STATUSES },
      $or: [{ isOverdue: true }, { deadline: { $lt: now } }]
    })
      .populate('citizen', 'name email')
      .populate('assignedWorker', 'name department')
      .sort({ escalationLevel: -1, deadline: 1 })
      .limit(10)
      .lean(),
    Complaint.find()
      .populate('citizen', 'name email')
      .populate('assignedWorker', 'name department')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
    User.countDocuments({ role: 'citizen' }),
    User.countDocuments({ role: 'worker', isActive: true }),
    Category.countDocuments({ isActive: true })
  ]);

  const statusMap = {};
  statusBreakdown.forEach((item) => {
    statusMap[item._id] = item.count;
  });

  const summary = {
    totalComplaints,
    pendingComplaints:
      (statusMap.Submitted || 0) +
      (statusMap['Under Review'] || 0) +
      (statusMap.Reopened || 0),
    assignedComplaints: statusMap.Assigned || 0,
    inProgressComplaints: statusMap['In Progress'] || 0,
    resolvedComplaints: (statusMap.Resolved || 0) + (statusMap.Closed || 0),
    rejectedComplaints: statusMap.Rejected || 0,
    overdueComplaints: overdueCount,
    totalCitizens,
    totalWorkers,
    activeCategories
  };

  res.json({
    success: true,
    summary,
    statusBreakdown: statusMap,
    overdueList: escalatedComplaints,
    recentComplaints
  });
});

/**
 * GET /api/admin/analytics
 */
const getAdminAnalytics = asyncHandler(async (req, res) => {
  const [
    byCategory,
    byStatus,
    byPriority,
    monthlyTrends,
    departmentPerformance,
    workerPerformance,
    avgResolutionAgg,
    ratingAgg
  ] = await Promise.all([
    Complaint.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]),
    Complaint.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]),
    Complaint.aggregate([
      { $group: { _id: '$priority', count: { $sum: 1 } } }
    ]),
    Complaint.aggregate([
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          total: { $sum: 1 },
          resolved: {
            $sum: {
              $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0]
            }
          }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
      { $limit: 12 }
    ]),
    Complaint.aggregate([
      {
        $group: {
          _id: '$department',
          total: { $sum: 1 },
          resolved: {
            $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] }
          },
          overdue: {
            $sum: { $cond: [{ $eq: ['$isOverdue', true] }, 1, 0] }
          },
          avgRating: { $avg: '$feedback.rating' }
        }
      },
      { $sort: { total: -1 } }
    ]),
    Complaint.aggregate([
      { $match: { assignedWorker: { $ne: null } } },
      {
        $group: {
          _id: '$assignedWorker',
          totalAssigned: { $sum: 1 },
          completed: {
            $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] }
          },
          inProgress: {
            $sum: { $cond: [{ $eq: ['$status', 'In Progress'] }, 1, 0] }
          },
          overdue: {
            $sum: { $cond: [{ $eq: ['$isOverdue', true] }, 1, 0] }
          },
          avgRating: { $avg: '$feedback.rating' }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'worker'
        }
      },
      { $unwind: '$worker' },
      {
        $project: {
          workerId: '$_id',
          name: '$worker.name',
          email: '$worker.email',
          department: '$worker.department',
          totalAssigned: 1,
          completed: 1,
          inProgress: 1,
          overdue: 1,
          avgRating: { $round: [{ $ifNull: ['$avgRating', 0] }, 1] }
        }
      },
      { $sort: { completed: -1, totalAssigned: -1 } }
    ]),
    Complaint.aggregate([
      { $match: { resolvedAt: { $ne: null } } },
      {
        $project: {
          resolutionHours: {
            $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 1000 * 60 * 60]
          }
        }
      },
      {
        $group: {
          _id: null,
          avgHours: { $avg: '$resolutionHours' }
        }
      }
    ]),
    Complaint.aggregate([
      { $match: { 'feedback.rating': { $exists: true, $ne: null } } },
      {
        $group: {
          _id: null,
          avgRating: { $avg: '$feedback.rating' },
          totalReviews: { $sum: 1 }
        }
      }
    ])
  ]);

  res.json({
    success: true,
    analytics: {
      byCategory,
      byStatus,
      byPriority,
      monthlyTrends,
      departmentPerformance,
      workerPerformance,
      avgResolutionHours: avgResolutionAgg[0]
        ? Number(avgResolutionAgg[0].avgHours.toFixed(1))
        : 0,
      avgCitizenRating: ratingAgg[0] ? Number(ratingAgg[0].avgRating.toFixed(1)) : 0,
      totalReviews: ratingAgg[0]?.totalReviews || 0
    }
  });
});

/**
 * GET /api/admin/users
 */
const getUsers = asyncHandler(async (req, res) => {
  const { role, status, search, department } = req.query;
  const query = {};

  if (role && role !== 'All') query.role = role;
  if (status === 'active') query.isActive = true;
  if (status === 'inactive') query.isActive = false;
  if (department && department !== 'All') query.department = department;

  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [{ name: regex }, { email: regex }, { phone: regex }, { department: regex }];
  }

  const users = await User.find(query).sort({ createdAt: -1 }).lean();

  // Attach active task counts for workers / complaint counts for citizens
  const [workerStats, citizenStats] = await Promise.all([
    Complaint.aggregate([
      { $match: { assignedWorker: { $ne: null } } },
      {
        $group: {
          _id: '$assignedWorker',
          total: { $sum: 1 },
          active: {
            $sum: { $cond: [{ $in: ['$status', ACTIVE_STATUSES] }, 1, 0] }
          }
        }
      }
    ]),
    Complaint.aggregate([
      {
        $group: {
          _id: '$citizen',
          total: { $sum: 1 }
        }
      }
    ])
  ]);

  const workerMap = new Map(workerStats.map((w) => [w._id.toString(), w]));
  const citizenMap = new Map(citizenStats.map((c) => [c._id.toString(), c]));

  const enriched = users.map((u) => {
    const idStr = u._id.toString();
    return {
      ...u,
      stats:
        u.role === 'worker'
          ? workerMap.get(idStr) || { total: 0, active: 0 }
          : citizenMap.get(idStr) || { total: 0 }
    };
  });

  res.json({
    success: true,
    users: enriched
  });
});

/**
 * POST /api/admin/users
 * Allow admin to create field worker or admin accounts.
 */
const createUser = asyncHandler(async (req, res) => {
  const { name, email, phone, password, role, department, address } = req.body;

  if (!USER_ROLES.includes(role)) {
    throw createHttpError(400, 'Invalid user role.');
  }

  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    throw createHttpError(409, 'A user with this email already exists.');
  }

  const user = await User.create({
    name,
    email,
    phone,
    password,
    role,
    department: department || '',
    address: address || ''
  });

  res.status(201).json({
    success: true,
    message: `${role.charAt(0).toUpperCase() + role.slice(1)} account created successfully.`,
    user: user.toPublicJSON()
  });
});

/**
 * PATCH /api/admin/users/:id
 */
const updateUser = asyncHandler(async (req, res) => {
  const { name, phone, role, department, isActive } = req.body;
  const user = await User.findById(req.params.id);
  if (!user) {
    throw createHttpError(404, 'User not found.');
  }

  if (
    user._id.toString() === req.user._id.toString() &&
    isActive === false
  ) {
    throw createHttpError(400, 'You cannot deactivate your own administrator account.');
  }

  if (name) user.name = name.trim();
  if (phone) user.phone = phone.trim();
  if (role && USER_ROLES.includes(role)) user.role = role;
  if (typeof department === 'string') user.department = department.trim();
  if (typeof isActive === 'boolean') user.isActive = isActive;

  await user.save();

  res.json({
    success: true,
    message: 'User updated successfully.',
    user: user.toPublicJSON()
  });
});

const escapeCsv = (val) => {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
};

/**
 * GET /api/admin/reports
 * Returns filtered report rows as JSON or downloadable CSV (?format=csv).
 */
const getReports = asyncHandler(async (req, res) => {
  const { status, category, priority, department, overdue, startDate, endDate, format } =
    req.query;

  const query = {};
  if (status && status !== 'All') query.status = status;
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

  const complaints = await Complaint.find(query)
    .populate('citizen', 'name email phone')
    .populate('assignedWorker', 'name email department')
    .sort({ createdAt: -1 })
    .lean();

  if (format === 'csv') {
    const headers = [
      'Complaint ID',
      'Title',
      'Category',
      'Department',
      'Priority',
      'Status',
      'Overdue',
      'Escalation Level',
      'Citizen Name',
      'Citizen Email',
      'Assigned Worker',
      'Location Address',
      'Latitude',
      'Longitude',
      'Support Count',
      'Feedback Rating',
      'Created At',
      'Deadline',
      'Resolved At'
    ];

    const rows = complaints.map((c) =>
      [
        c.complaintId,
        c.title,
        c.category,
        c.department,
        c.priority,
        c.status,
        c.isOverdue ? 'Yes' : 'No',
        c.escalationLevel || 0,
        c.citizen?.name || '',
        c.citizen?.email || '',
        c.assignedWorker?.name || 'Unassigned',
        c.location?.address || '',
        c.location?.lat ?? '',
        c.location?.lng ?? '',
        c.supportCount || 0,
        c.feedback?.rating || '',
        c.createdAt ? new Date(c.createdAt).toISOString() : '',
        c.deadline ? new Date(c.deadline).toISOString() : '',
        c.resolvedAt ? new Date(c.resolvedAt).toISOString() : ''
      ]
        .map(escapeCsv)
        .join(',')
    );

    const csvContent = [headers.map(escapeCsv).join(','), ...rows].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="civiclens-complaints-report-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    return res.send(csvContent);
  }

  res.json({
    success: true,
    count: complaints.length,
    complaints
  });
});

module.exports = {
  getAdminDashboard,
  getAdminAnalytics,
  getUsers,
  createUser,
  updateUser,
  getReports
};
