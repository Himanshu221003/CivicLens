const { asyncHandler, createHttpError } = require('../utils/apiError');

const USER_AGENT = 'CivicLens/1.0 (support@civiclens.gov)';

const fetchWithTimeout = async (url, timeoutMs = 4000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json'
      },
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
};

const formatPhotonFeature = (f) => {
  const p = f.properties || {};
  const coords = f.geometry?.coordinates || [];
  const parts = [p.name, p.street, p.district || p.suburb, p.city || p.town || p.village, p.state, p.country]
    .filter(Boolean);
  return {
    displayName: [...new Set(parts)].join(', '),
    lat: Number(coords[1]),
    lng: Number(coords[0])
  };
};

const searchPhoton = async (q) => {
  const resp = await fetchWithTimeout(
    `https://photon.komoot.io/api/?limit=5&q=${encodeURIComponent(q)}`,
    4500
  );
  if (!resp.ok) throw new Error('Photon failed');
  const data = await resp.json();
  const results = (data?.features || [])
    .map(formatPhotonFeature)
    .filter((r) => !Number.isNaN(r.lat) && !Number.isNaN(r.lng) && r.displayName);
  if (!results.length) throw new Error('Photon empty');
  return results;
};

const searchNominatim = async (q) => {
  const resp = await fetchWithTimeout(
    `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`,
    4500
  );
  if (!resp.ok) throw new Error('Nominatim failed');
  const data = await resp.json();
  if (!Array.isArray(data) || !data.length) throw new Error('Nominatim empty');
  return data.map((item) => ({
    displayName: item.display_name,
    lat: Number(item.lat),
    lng: Number(item.lon)
  }));
};

/**
 * GET /api/location/search?q=...
 * Races Photon and Nominatim in parallel for fast, reliable place search.
 */
const searchPlaces = asyncHandler(async (req, res) => {
  const q = (req.query.q || '').trim();
  if (q.length < 2) {
    throw createHttpError(400, 'Please enter at least 2 characters to search a location.');
  }

  let results = [];
  try {
    results = await Promise.any([searchPhoton(q), searchNominatim(q)]);
  } catch {
    results = [];
  }

  res.json({
    success: true,
    results
  });
});

/**
 * GET /api/location/reverse?lat=...&lng=...
 */
const reverseGeocode = asyncHandler(async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);

  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    throw createHttpError(400, 'Valid lat and lng query parameters are required.');
  }

  const nomReverse = async () => {
    const resp = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
      4000
    );
    if (!resp.ok) throw new Error('Nominatim reverse failed');
    const data = await resp.json();
    if (!data?.display_name) throw new Error('Nominatim reverse empty');
    return data.display_name;
  };

  const photonReverse = async () => {
    const resp = await fetchWithTimeout(
      `https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`,
      4000
    );
    if (!resp.ok) throw new Error('Photon reverse failed');
    const data = await resp.json();
    const feat = data?.features?.[0];
    if (!feat) throw new Error('Photon reverse empty');
    const formatted = formatPhotonFeature(feat).displayName;
    if (!formatted) throw new Error('Photon reverse blank');
    return formatted;
  };

  let displayName = '';
  try {
    displayName = await Promise.any([nomReverse(), photonReverse()]);
  } catch {
    displayName = '';
  }

  res.json({
    success: true,
    displayName: displayName || `Pinned Location (${lat.toFixed(5)}, ${lng.toFixed(5)})`
  });
});

/**
 * GET /api/location/ip-locate
 * Approximate city-level fallback when browser GPS permission is blocked/unavailable.
 */
const ipLocate = asyncHandler(async (req, res) => {
  const forwarded = (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const rawIp = forwarded || req.ip || '';
  const isLocal =
    !rawIp ||
    rawIp === '::1' ||
    rawIp === '127.0.0.1' ||
    rawIp.startsWith('::ffff:127.') ||
    rawIp.startsWith('192.168.') ||
    rawIp.startsWith('10.');

  const fromIpWhoIs = async () => {
    const url = isLocal ? 'https://ipwho.is/' : `https://ipwho.is/${encodeURIComponent(rawIp)}`;
    const resp = await fetchWithTimeout(url, 3500);
    if (!resp.ok) throw new Error('ipwho.is failed');
    const data = await resp.json();
    if (!data?.success || typeof data.latitude !== 'number' || typeof data.longitude !== 'number') {
      throw new Error('ipwho.is invalid');
    }
    return {
      lat: data.latitude,
      lng: data.longitude,
      city: data.city || '',
      region: data.region || '',
      country: data.country || '',
      displayName: [data.city, data.region, data.country].filter(Boolean).join(', ')
    };
  };

  const fromIpApi = async () => {
    const target = isLocal ? '' : encodeURIComponent(rawIp);
    const resp = await fetchWithTimeout(
      `http://ip-api.com/json/${target}?fields=status,lat,lon,city,regionName,country`,
      3500
    );
    if (!resp.ok) throw new Error('ip-api failed');
    const data = await resp.json();
    if (data?.status !== 'success' || typeof data.lat !== 'number' || typeof data.lon !== 'number') {
      throw new Error('ip-api invalid');
    }
    return {
      lat: data.lat,
      lng: data.lon,
      city: data.city || '',
      region: data.regionName || '',
      country: data.country || '',
      displayName: [data.city, data.regionName, data.country].filter(Boolean).join(', ')
    };
  };

  let location;
  try {
    location = await Promise.any([fromIpWhoIs(), fromIpApi()]);
  } catch {
    throw createHttpError(502, 'Approximate location lookup is currently unavailable.');
  }

  res.json({
    success: true,
    location
  });
});

module.exports = {
  searchPlaces,
  reverseGeocode,
  ipLocate
};
