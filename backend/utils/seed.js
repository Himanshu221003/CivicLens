require('dotenv').config();
const connectDB = require('../config/db');
const User = require('../models/User');
const Category = require('../models/Category');
const Complaint = require('../models/Complaint');
const Notification = require('../models/Notification');
const Counter = require('../models/Counter');
const { DEFAULT_CATEGORIES } = require('../config/constants');
const { calculateDeadline } = require('./complaintHelpers');

const seedDatabase = async () => {
  try {
    await connectDB();

    console.log('[Seed] Clearing existing collections...');
    await Promise.all([
      User.deleteMany({}),
      Category.deleteMany({}),
      Complaint.deleteMany({}),
      Notification.deleteMany({}),
      Counter.deleteMany({})
    ]);

    console.log('[Seed] Creating categories...');
    await Category.insertMany(DEFAULT_CATEGORIES);

    console.log('[Seed] Creating users (Admin, Workers, Citizens)...');
    const admin = await User.create({
      name: process.env.SEED_ADMIN_NAME || 'CivicLens Admin',
      email: process.env.SEED_ADMIN_EMAIL || 'admin@civiclens.gov',
      phone: process.env.SEED_ADMIN_PHONE || '+1-555-0100',
      password: process.env.SEED_ADMIN_PASSWORD || 'Admin@123456',
      role: 'admin',
      department: 'Municipal Control Center',
      address: 'City Hall, Central Plaza'
    });

    const workers = await User.create([
      {
        name: 'Marcus Vance',
        email: 'worker.roads@civiclens.gov',
        phone: '+1-555-0201',
        password: 'Worker@123456',
        role: 'worker',
        department: 'Public Works & Roads',
        address: 'Zone 1 Depot'
      },
      {
        name: 'Elena Rostova',
        email: 'worker.sanitation@civiclens.gov',
        phone: '+1-555-0202',
        password: 'Worker@123456',
        role: 'worker',
        department: 'Sanitation & Waste Management',
        address: 'Zone 2 Depot'
      },
      {
        name: 'David Kim',
        email: 'worker.utilities@civiclens.gov',
        phone: '+1-555-0203',
        password: 'Worker@123456',
        role: 'worker',
        department: 'Water Supply & Plumbing',
        address: 'Zone 3 Depot'
      },
      {
        name: 'Priya Nair',
        email: 'worker.electrical@civiclens.gov',
        phone: '+1-555-0204',
        password: 'Worker@123456',
        role: 'worker',
        department: 'Street Lighting & Electrical',
        address: 'Zone 4 Depot'
      }
    ]);

    const citizens = await User.create([
      {
        name: 'Aarav Sharma',
        email: 'aarav@example.com',
        phone: '+1-555-0301',
        password: 'Citizen@123456',
        role: 'citizen',
        address: '42 Oakridge Avenue, Ward 4'
      },
      {
        name: 'Sophia Martinez',
        email: 'sophia@example.com',
        phone: '+1-555-0302',
        password: 'Citizen@123456',
        role: 'citizen',
        address: '118 Maple Street, Ward 7'
      },
      {
        name: 'Liam OConnor',
        email: 'liam@example.com',
        phone: '+1-555-0303',
        password: 'Citizen@123456',
        role: 'citizen',
        address: '9 Riverfront Blvd, Ward 2'
      }
    ]);

    const now = new Date();
    const daysAgo = (d) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
    const year = now.getFullYear();

    const sampleComplaints = [
      {
        title: 'Deep pothole near Central Market intersection',
        description:
          'A wide and deep pothole has formed right before the crosswalk at Central Market, causing two-wheelers to swerve dangerously during evening rush hour.',
        category: 'Road Damage / Potholes',
        department: 'Public Works & Roads',
        priority: 'High',
        citizenSuggestedPriority: 'High',
        status: 'Resolved',
        citizen: citizens[0]._id,
        assignedWorker: workers[0]._id,
        workerAcceptanceStatus: 'Accepted',
        location: {
          type: 'Point',
          coordinates: [-73.9851, 40.758],
          lat: 40.758,
          lng: -73.9851,
          address: '145 Central Market Rd, Midtown',
          landmark: 'Opposite Metro Gate 2',
          ward: 'Ward 4'
        },
        createdAt: daysAgo(9),
        resolvedAt: daysAgo(6),
        deadline: calculateDeadline('High', daysAgo(9)),
        supportCount: 7,
        feedback: {
          rating: 5,
          comment: 'Resurfaced cleanly within 3 days! Traffic flow is smooth and safe again.',
          submittedBy: citizens[0]._id,
          submittedAt: daysAgo(5)
        },
        timeline: [
          {
            previousStatus: null,
            newStatus: 'Submitted',
            changedBy: citizens[0]._id,
            changedByName: citizens[0].name,
            changedByRole: 'citizen',
            timestamp: daysAgo(9),
            remarks: 'Complaint submitted by citizen.'
          },
          {
            previousStatus: 'Submitted',
            newStatus: 'Assigned',
            changedBy: admin._id,
            changedByName: admin.name,
            changedByRole: 'admin',
            timestamp: daysAgo(8),
            remarks: 'Assigned to Marcus Vance (Public Works & Roads).'
          },
          {
            previousStatus: 'Assigned',
            newStatus: 'In Progress',
            changedBy: workers[0]._id,
            changedByName: workers[0].name,
            changedByRole: 'worker',
            timestamp: daysAgo(7),
            remarks: 'Cold-mix patching crew deployed on-site.'
          },
          {
            previousStatus: 'In Progress',
            newStatus: 'Resolved',
            changedBy: workers[0]._id,
            changedByName: workers[0].name,
            changedByRole: 'worker',
            timestamp: daysAgo(6),
            remarks: 'Pothole filled, compacted, and road markings restored.'
          }
        ]
      },
      {
        title: 'Overflowing community waste bins at Pine Park',
        description:
          'Three municipal dumpsters along the north entrance of Pine Park have not been cleared for four days and are attracting stray animals.',
        category: 'Garbage / Waste Management',
        department: 'Sanitation & Waste Management',
        priority: 'Medium',
        citizenSuggestedPriority: 'Medium',
        status: 'In Progress',
        citizen: citizens[1]._id,
        assignedWorker: workers[1]._id,
        workerAcceptanceStatus: 'Accepted',
        location: {
          type: 'Point',
          coordinates: [-73.9776, 40.7614],
          lat: 40.7614,
          lng: -73.9776,
          address: 'Pine Park North Entrance, 6th Ave',
          landmark: 'Next to Pine Park Pavilion',
          ward: 'Ward 7'
        },
        createdAt: daysAgo(2),
        deadline: calculateDeadline('Medium', daysAgo(2)),
        supportCount: 4,
        timeline: [
          {
            previousStatus: null,
            newStatus: 'Submitted',
            changedBy: citizens[1]._id,
            changedByName: citizens[1].name,
            changedByRole: 'citizen',
            timestamp: daysAgo(2),
            remarks: 'Complaint submitted by citizen.'
          },
          {
            previousStatus: 'Submitted',
            newStatus: 'Assigned',
            changedBy: admin._id,
            changedByName: admin.name,
            changedByRole: 'admin',
            timestamp: daysAgo(1),
            remarks: 'Assigned to Elena Rostova.'
          },
          {
            previousStatus: 'Assigned',
            newStatus: 'In Progress',
            changedBy: workers[1]._id,
            changedByName: workers[1].name,
            changedByRole: 'worker',
            timestamp: daysAgo(1),
            remarks: 'Compactor truck en route for clearance and sanitization.'
          }
        ]
      },
      {
        title: 'Main water pipeline leakage flooding Elm Street',
        description:
          'Continuous clean water gushing from an underground joint near the corner hydrant, wasting thousands of liters and creating slippery pavement.',
        category: 'Water Leakage',
        department: 'Water Supply & Plumbing',
        priority: 'Critical',
        citizenSuggestedPriority: 'Critical',
        status: 'Assigned',
        citizen: citizens[2]._id,
        assignedWorker: workers[2]._id,
        workerAcceptanceStatus: 'Pending',
        location: {
          type: 'Point',
          coordinates: [-73.9918, 40.7489],
          lat: 40.7489,
          lng: -73.9918,
          address: '78 Elm Street & 3rd Cross',
          landmark: 'Near Elm Pharmacy',
          ward: 'Ward 2'
        },
        createdAt: daysAgo(2),
        deadline: calculateDeadline('Critical', daysAgo(2)), // intentionally overdue to demo escalation!
        isOverdue: true,
        escalationLevel: 1,
        lastEscalatedAt: daysAgo(0),
        supportCount: 11,
        timeline: [
          {
            previousStatus: null,
            newStatus: 'Submitted',
            changedBy: citizens[2]._id,
            changedByName: citizens[2].name,
            changedByRole: 'citizen',
            timestamp: daysAgo(2),
            remarks: 'Complaint submitted by citizen.'
          },
          {
            previousStatus: 'Submitted',
            newStatus: 'Assigned',
            changedBy: admin._id,
            changedByName: admin.name,
            changedByRole: 'admin',
            timestamp: daysAgo(1),
            remarks: 'Urgent assignment to David Kim.'
          }
        ]
      },
      {
        title: 'Four consecutive streetlights out along Harbor Walk',
        description:
          'Poles #14 through #17 have been completely dark for a week, making the pedestrian walkway unsafe after 6 PM.',
        category: 'Streetlight Problems',
        department: 'Street Lighting & Electrical',
        priority: 'High',
        citizenSuggestedPriority: 'Medium',
        status: 'Resolved',
        citizen: citizens[1]._id,
        assignedWorker: workers[3]._id,
        workerAcceptanceStatus: 'Accepted',
        location: {
          type: 'Point',
          coordinates: [-73.9985, 40.7527],
          lat: 40.7527,
          lng: -73.9985,
          address: 'Harbor Walk Promenade, Pier 4',
          landmark: 'Near Ferry Terminal',
          ward: 'Ward 2'
        },
        createdAt: daysAgo(12),
        resolvedAt: daysAgo(10),
        deadline: calculateDeadline('High', daysAgo(12)),
        supportCount: 5,
        feedback: {
          rating: 5,
          comment: 'All LED fixtures replaced and timer calibrated. Much brighter now!',
          submittedBy: citizens[1]._id,
          submittedAt: daysAgo(9)
        },
        timeline: [
          {
            previousStatus: null,
            newStatus: 'Submitted',
            changedBy: citizens[1]._id,
            changedByName: citizens[1].name,
            changedByRole: 'citizen',
            timestamp: daysAgo(12),
            remarks: 'Complaint submitted by citizen.'
          },
          {
            previousStatus: 'Submitted',
            newStatus: 'Assigned',
            changedBy: admin._id,
            changedByName: admin.name,
            changedByRole: 'admin',
            timestamp: daysAgo(11),
            remarks: 'Assigned to Priya Nair.'
          },
          {
            previousStatus: 'Assigned',
            newStatus: 'Resolved',
            changedBy: workers[3]._id,
            changedByName: workers[3].name,
            changedByRole: 'worker',
            timestamp: daysAgo(10),
            remarks: 'Replaced faulty relay box and 4 LED luminaires.'
          }
        ]
      },
      {
        title: 'Clogged storm drain causing waterlogging on Oak Lane',
        description:
          'Heavy silt and plastic debris blocked the storm drain inlet; rainwater pools across both lanes.',
        category: 'Drainage / Sewage',
        department: 'Drainage & Sewerage',
        priority: 'High',
        citizenSuggestedPriority: 'High',
        status: 'Under Review',
        citizen: citizens[0]._id,
        location: {
          type: 'Point',
          coordinates: [-73.9822, 40.7445],
          lat: 40.7445,
          lng: -73.9822,
          address: '210 Oak Lane, East Block',
          landmark: 'Outside Oakwood High School',
          ward: 'Ward 4'
        },
        createdAt: daysAgo(1),
        deadline: calculateDeadline('High', daysAgo(1)),
        supportCount: 3,
        timeline: [
          {
            previousStatus: null,
            newStatus: 'Submitted',
            changedBy: citizens[0]._id,
            changedByName: citizens[0].name,
            changedByRole: 'citizen',
            timestamp: daysAgo(1),
            remarks: 'Complaint submitted by citizen.'
          },
          {
            previousStatus: 'Submitted',
            newStatus: 'Under Review',
            changedBy: admin._id,
            changedByName: admin.name,
            changedByRole: 'admin',
            timestamp: daysAgo(0),
            remarks: 'Reviewing crew availability for vacuum desilting truck.'
          }
        ]
      },
      {
        title: 'Broken park benches and damaged playground railing',
        description:
          'Two wooden benches have rusted loose bolts and part of the children play-area perimeter fence is bent inward.',
        category: 'Public Property Damage',
        department: 'Municipal Property & Parks',
        priority: 'Low',
        citizenSuggestedPriority: 'Low',
        status: 'Submitted',
        citizen: citizens[2]._id,
        location: {
          type: 'Point',
          coordinates: [-73.974, 40.7555],
          lat: 40.7555,
          lng: -73.974,
          address: 'Willow Community Gardens',
          landmark: 'East Fountain Lawn',
          ward: 'Ward 6'
        },
        createdAt: daysAgo(0),
        deadline: calculateDeadline('Low', daysAgo(0)),
        supportCount: 2,
        timeline: [
          {
            previousStatus: null,
            newStatus: 'Submitted',
            changedBy: citizens[2]._id,
            changedByName: citizens[2].name,
            changedByRole: 'citizen',
            timestamp: daysAgo(0),
            remarks: 'Complaint submitted by citizen.'
          }
        ]
      },
      {
        title: 'Sparking feeder pillar box near Civic Library',
        description:
          'Distribution box door is unlatched and sparks were seen during light drizzle yesterday evening.',
        category: 'Electricity Problems',
        department: 'Power & Electricity Board',
        priority: 'Critical',
        citizenSuggestedPriority: 'Critical',
        status: 'Closed',
        citizen: citizens[0]._id,
        assignedWorker: workers[3]._id,
        workerAcceptanceStatus: 'Accepted',
        location: {
          type: 'Point',
          coordinates: [-73.9889, 40.7642],
          lat: 40.7642,
          lng: -73.9889,
          address: '12 Library Square',
          landmark: 'Beside North Gate',
          ward: 'Ward 1'
        },
        createdAt: daysAgo(18),
        resolvedAt: daysAgo(17),
        closedAt: daysAgo(16),
        deadline: calculateDeadline('Critical', daysAgo(18)),
        supportCount: 9,
        feedback: {
          rating: 4,
          comment: 'Emergency response team arrived within 3 hours and sealed the enclosure.',
          submittedBy: citizens[0]._id,
          submittedAt: daysAgo(16)
        },
        timeline: [
          {
            previousStatus: null,
            newStatus: 'Submitted',
            changedBy: citizens[0]._id,
            changedByName: citizens[0].name,
            changedByRole: 'citizen',
            timestamp: daysAgo(18),
            remarks: 'Complaint submitted by citizen.'
          },
          {
            previousStatus: 'Submitted',
            newStatus: 'Assigned',
            changedBy: admin._id,
            changedByName: admin.name,
            changedByRole: 'admin',
            timestamp: daysAgo(18),
            remarks: 'Emergency electrical dispatch.'
          },
          {
            previousStatus: 'Assigned',
            newStatus: 'Resolved',
            changedBy: workers[3]._id,
            changedByName: workers[3].name,
            changedByRole: 'worker',
            timestamp: daysAgo(17),
            remarks: 'Replaced corroded busbar and installed weatherproof lock.'
          },
          {
            previousStatus: 'Resolved',
            newStatus: 'Closed',
            changedBy: admin._id,
            changedByName: admin.name,
            changedByRole: 'admin',
            timestamp: daysAgo(16),
            remarks: 'Verified safe and closed.'
          }
        ]
      }
    ];

    const insertedComplaints = [];
    for (let i = 0; i < sampleComplaints.length; i += 1) {
      const seq = await Counter.getNextSequence(`complaint_${year}`);
      const complaintId = `CIV-${year}-${String(seq).padStart(6, '0')}`;
      const created = await Complaint.create({
        complaintId,
        ...sampleComplaints[i]
      });
      insertedComplaints.push(created);
    }

    await Notification.create([
      {
        recipient: admin._id,
        title: `Overdue Alert: ${insertedComplaints[2].complaintId}`,
        message: `"${insertedComplaints[2].title}" has exceeded its 24-hour Critical SLA deadline.`,
        type: 'complaint_overdue',
        complaint: insertedComplaints[2]._id,
        complaintCode: insertedComplaints[2].complaintId
      },
      {
        recipient: workers[2]._id,
        title: `New Task Assigned: ${insertedComplaints[2].complaintId}`,
        message: `You have been assigned "${insertedComplaints[2].title}".`,
        type: 'complaint_assigned',
        complaint: insertedComplaints[2]._id,
        complaintCode: insertedComplaints[2].complaintId
      },
      {
        recipient: citizens[0]._id,
        title: `Complaint Resolved: ${insertedComplaints[0].complaintId}`,
        message: `Your complaint "${insertedComplaints[0].title}" has been resolved.`,
        type: 'complaint_resolved',
        complaint: insertedComplaints[0]._id,
        complaintCode: insertedComplaints[0].complaintId,
        isRead: true
      }
    ]);

    console.log('[Seed] Sample data seeded successfully!');
    console.log('--------------------------------------------------');
    console.log(`Admin Login   : ${admin.email} / ${process.env.SEED_ADMIN_PASSWORD || 'Admin@123456'}`);
    console.log('Worker Login  : worker.roads@civiclens.gov / Worker@123456');
    console.log('Citizen Login : aarav@example.com / Citizen@123456');
    console.log('--------------------------------------------------');
    process.exit(0);
  } catch (error) {
    console.error('[Seed] Failed:', error);
    process.exit(1);
  }
};

seedDatabase();
