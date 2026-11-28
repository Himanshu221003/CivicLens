const DEFAULT_CATEGORIES = [
  {
    name: 'Road Damage / Potholes',
    department: 'Public Works & Roads',
    icon: 'fa-road',
    description: 'Potholes, cracked asphalt, damaged sidewalks, and road cave-ins.',
    defaultSlaDays: 5
  },
  {
    name: 'Garbage / Waste Management',
    department: 'Sanitation & Waste Management',
    icon: 'fa-trash-can',
    description: 'Overflowing bins, uncollected waste, illegal dumping, and street litter.',
    defaultSlaDays: 3
  },
  {
    name: 'Water Leakage',
    department: 'Water Supply & Plumbing',
    icon: 'fa-droplet',
    description: 'Burst pipelines, leaking valves, contaminated supply, and low pressure.',
    defaultSlaDays: 3
  },
  {
    name: 'Streetlight Problems',
    department: 'Street Lighting & Electrical',
    icon: 'fa-lightbulb',
    description: 'Non-working streetlights, flickering poles, exposed wiring, and dark zones.',
    defaultSlaDays: 5
  },
  {
    name: 'Drainage / Sewage',
    department: 'Drainage & Sewerage',
    icon: 'fa-water',
    description: 'Blocked storm drains, overflowing manholes, and sewage backups.',
    defaultSlaDays: 3
  },
  {
    name: 'Electricity Problems',
    department: 'Power & Electricity Board',
    icon: 'fa-bolt',
    description: 'Downed power lines, transformer issues, and hazardous electrical poles.',
    defaultSlaDays: 2
  },
  {
    name: 'Public Property Damage',
    department: 'Municipal Property & Parks',
    icon: 'fa-landmark',
    description: 'Damaged benches, bus shelters, public restrooms, parks, and signage.',
    defaultSlaDays: 7
  },
  {
    name: 'Other',
    department: 'General Civic Administration',
    icon: 'fa-circle-exclamation',
    description: 'Noise hazards, stray obstructions, or other municipal civic concerns.',
    defaultSlaDays: 5
  }
];

const COMPLAINT_STATUSES = [
  'Submitted',
  'Under Review',
  'Assigned',
  'In Progress',
  'Resolved',
  'Closed',
  'Rejected',
  'Reopened'
];

const ACTIVE_STATUSES = ['Submitted', 'Under Review', 'Assigned', 'In Progress', 'Reopened'];

const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

// Deadline hours by priority per specification
const PRIORITY_DEADLINE_HOURS = {
  Low: 7 * 24,      // 7 days
  Medium: 5 * 24,   // 5 days
  High: 3 * 24,     // 3 days
  Critical: 24      // 24 hours
};

const USER_ROLES = ['citizen', 'admin', 'worker'];

module.exports = {
  DEFAULT_CATEGORIES,
  COMPLAINT_STATUSES,
  ACTIVE_STATUSES,
  PRIORITIES,
  PRIORITY_DEADLINE_HOURS,
  USER_ROLES
};
