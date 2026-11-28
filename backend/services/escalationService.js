const Complaint = require('../models/Complaint');
const { ACTIVE_STATUSES } = require('../config/constants');
const {
  createAndEmitNotification,
  notifyAllAdmins,
  emitComplaintUpdate
} = require('./notificationService');

/**
 * Scan active complaints whose deadline has passed and escalate them if overdue.
 * Escalates newly overdue complaints immediately and re-escalates every 24h while unresolved.
 */
const runOverdueEscalationCheck = async () => {
  const now = new Date();
  const reEscalateCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const overdueCandidates = await Complaint.find({
    status: { $in: ACTIVE_STATUSES },
    deadline: { $lt: now },
    $or: [
      { isOverdue: false },
      { lastEscalatedAt: null },
      { lastEscalatedAt: { $lt: reEscalateCutoff } }
    ]
  });

  let escalatedCount = 0;

  for (const complaint of overdueCandidates) {
    complaint.isOverdue = true;
    complaint.escalationLevel = (complaint.escalationLevel || 0) + 1;
    complaint.lastEscalatedAt = now;

    // Auto-bump priority on severe escalation (level >= 2) if not already Critical
    if (complaint.escalationLevel >= 2 && complaint.priority !== 'Critical') {
      const nextPriorityMap = {
        Low: 'Medium',
        Medium: 'High',
        High: 'Critical'
      };
      const upgraded = nextPriorityMap[complaint.priority];
      if (upgraded) {
        complaint.priority = upgraded;
      }
    }

    complaint.internalRemarks.push({
      remark: `Automatic escalation Level ${complaint.escalationLevel}: complaint exceeded SLA deadline.`,
      addedBy: complaint.citizen,
      addedByName: 'CivicLens SLA Monitor',
      addedByRole: 'system',
      createdAt: now
    });

    await complaint.save();
    escalatedCount += 1;

    await notifyAllAdmins({
      title: `Overdue Alert: ${complaint.complaintId}`,
      message: `"${complaint.title}" has exceeded its resolution deadline (Escalation Level ${complaint.escalationLevel}).`,
      type: 'complaint_overdue',
      complaint: complaint._id,
      complaintCode: complaint.complaintId
    });

    if (complaint.assignedWorker) {
      await createAndEmitNotification({
        recipient: complaint.assignedWorker,
        title: `Task Overdue: ${complaint.complaintId}`,
        message: `Assigned task "${complaint.title}" is overdue (Escalation Level ${complaint.escalationLevel}). Please prioritize resolution.`,
        type: 'complaint_overdue',
        complaint: complaint._id,
        complaintCode: complaint.complaintId
      });
    }

    emitComplaintUpdate(complaint, 'complaint:escalated');
  }

  return escalatedCount;
};

module.exports = {
  runOverdueEscalationCheck
};
