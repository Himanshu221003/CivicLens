const Complaint = require('../models/Complaint');
const { haversineDistanceMeters, computeTextSimilarity } = require('../utils/complaintHelpers');

/**
 * Detect potential duplicate complaints based on category, proximity, recency, and text similarity.
 * Never rejects complaints automatically; returns ranked candidates for user review.
 */
const findPotentialDuplicates = async ({
  title = '',
  description = '',
  category,
  lat,
  lng,
  radiusMeters = 500,
  daysBack = 30
}) => {
  const latitude = Number(lat);
  const longitude = Number(lng);

  if (!category || Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return [];
  }

  const sinceDate = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000);

  // Query recent open/non-rejected complaints in the same category within bounding box or 2dsphere
  const candidates = await Complaint.find({
    category,
    status: { $nin: ['Rejected', 'Closed'] },
    createdAt: { $gte: sinceDate },
    location: {
      $nearSphere: {
        $geometry: {
          type: 'Point',
          coordinates: [longitude, latitude]
        },
        $maxDistance: radiusMeters
      }
    }
  })
    .select('complaintId title description category status priority location supportCount supporters createdAt images')
    .limit(15)
    .lean();

  const inputText = `${title} ${description}`.trim();

  const scored = candidates
    .map((candidate) => {
      const distanceMeters = Math.round(
        haversineDistanceMeters(
          latitude,
          longitude,
          candidate.location.lat,
          candidate.location.lng
        )
      );

      const candidateText = `${candidate.title} ${candidate.description}`;
      const textScore = inputText ? computeTextSimilarity(inputText, candidateText) : 0.25;
      const proximityScore = Math.max(0, 1 - distanceMeters / radiusMeters);

      // Weighted score combining proximity + text similarity + same category
      const matchScore = Math.round((proximityScore * 0.55 + textScore * 0.45) * 100);

      return {
        _id: candidate._id,
        complaintId: candidate.complaintId,
        title: candidate.title,
        description: candidate.description,
        category: candidate.category,
        status: candidate.status,
        priority: candidate.priority,
        address: candidate.location?.address || '',
        lat: candidate.location?.lat,
        lng: candidate.location?.lng,
        distanceMeters,
        similarityPercent: Math.min(99, Math.max(matchScore, Math.round(proximityScore * 70))),
        supportCount: candidate.supportCount || 0,
        createdAt: candidate.createdAt,
        thumbnail: candidate.images?.[0]?.url || null
      };
    })
    // Keep nearby matches even if text is still short, or stronger text matches
    .filter((item) => item.distanceMeters <= 150 || item.similarityPercent >= 35)
    .sort((a, b) => b.similarityPercent - a.similarityPercent || a.distanceMeters - b.distanceMeters)
    .slice(0, 5);

  return scored;
};

module.exports = {
  findPotentialDuplicates
};
