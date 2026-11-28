const { PRIORITY_DEADLINE_HOURS } = require('../config/constants');
const Category = require('../models/Category');
const Counter = require('../models/Counter');

const calculateDeadline = (priority = 'Medium', fromDate = new Date()) => {
  const hours = PRIORITY_DEADLINE_HOURS[priority] || PRIORITY_DEADLINE_HOURS.Medium;
  return new Date(fromDate.getTime() + hours * 60 * 60 * 1000);
};

const generateComplaintId = async () => {
  const year = new Date().getFullYear();
  const seq = await Counter.getNextSequence(`complaint_${year}`);
  return `CIV-${year}-${String(seq).padStart(6, '0')}`;
};

const resolveDepartmentForCategory = async (categoryName) => {
  const cat = await Category.findOne({ name: categoryName, isActive: true }).lean();
  if (cat) return cat.department;
  return 'General Civic Administration';
};

/**
 * Compute Haversine distance in meters between two [lat, lng] points.
 */
const haversineDistanceMeters = (lat1, lng1, lat2, lng2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'to',
  'for', 'of', 'with', 'near', 'by', 'from', 'this', 'that', 'it', 'there', 'has', 'have'
]);

const tokenize = (text = '') =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));

/**
 * Jaccard similarity (0..1) on normalized keywords.
 */
const computeTextSimilarity = (textA, textB) => {
  const setA = new Set(tokenize(textA));
  const setB = new Set(tokenize(textB));
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
};

module.exports = {
  calculateDeadline,
  generateComplaintId,
  resolveDepartmentForCategory,
  haversineDistanceMeters,
  computeTextSimilarity
};
