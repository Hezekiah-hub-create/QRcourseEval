/**
 * Geofencing & Accuracy-Aware Proximity Screening Service (Section 3.4.1)
 *
 * Implements the Haversine great-circle distance formula and Table 3.1
 * conservative screening rules using the uncertainty interval
 * [max(0, d - u), d + u] against configured venue radius R.
 *
 * Proximity ONLY orders attendance verification priority; it NEVER weights
 * or filters accepted student opinions.
 */

const EARTH_RADIUS_M = 6371000;

const toRadians = (deg) => (Number(deg) * Math.PI) / 180;

/**
 * Calculate great-circle distance in metres between two WGS-84 points.
 */
function haversineDistance(lat1, lon1, lat2, lon2) {
  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);
  const dPhi = toRadians(lat2 - lat1);
  const dLambda = toRadians(lon2 - lon1);

  const a =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) * Math.sin(dLambda / 2);

  const c = 2 * Math.asin(Math.min(1, Math.sqrt(a)));
  return EARTH_RADIUS_M * c;
}

/**
 * Evaluate proximity evidence against a venue's calibrated radius R.
 *
 * Table 3.1 Rules:
 * - d + u <= R              -> 'high'      (Review first on named register)
 * - max(0, d - u) > R       -> 'low'       (Hold for review / retry)
 * - Otherwise / missing     -> 'uncertain' (Seek fresh reading or supervised check)
 * - Online session          -> 'na_online' (Geofencing not applicable)
 */
function evaluateProximity({ deliveryMode, venue, location }) {
  if (deliveryMode === 'online') {
    return {
      distance_d: null,
      accuracy_u: null,
      proximity_class: 'na_online',
      interval: null,
      note: 'Online session — geofencing not applicable; confirm via meeting participant list.',
    };
  }

  if (
    !venue ||
    location == null ||
    typeof location.latitude !== 'number' ||
    typeof location.longitude !== 'number' ||
    Number.isNaN(location.latitude) ||
    Number.isNaN(location.longitude)
  ) {
    return {
      distance_d: null,
      accuracy_u: null,
      proximity_class: 'uncertain',
      interval: null,
      note: 'Location unavailable or denied — seek fresh reading or supervised verification.',
    };
  }

  // Reject stale readings older than 120 seconds if timestamp provided
  if (location.timestamp && Date.now() - Number(location.timestamp) > 120_000) {
    return {
      distance_d: null,
      accuracy_u: typeof location.accuracy === 'number' ? Number(location.accuracy.toFixed(1)) : null,
      proximity_class: 'uncertain',
      interval: null,
      note: 'Outdated location reading — seek a fresh reading or supervised verification.',
    };
  }

  const d = Number(
    haversineDistance(venue.latitude, venue.longitude, location.latitude, location.longitude).toFixed(1)
  );
  const u =
    typeof location.accuracy === 'number' && !Number.isNaN(location.accuracy) && location.accuracy >= 0
      ? Number(location.accuracy.toFixed(1))
      : null;

  if (u === null) {
    return {
      distance_d: d,
      accuracy_u: null,
      proximity_class: 'uncertain',
      interval: null,
      note: 'Horizontal accuracy u missing — seek a fresh reading or supervised verification.',
    };
  }

  const R = Number(venue.radius_r || 20);
  const minDist = Number(Math.max(0, d - u).toFixed(1));
  const maxDist = Number((d + u).toFixed(1));

  let proximity_class = 'uncertain';
  let note = 'Location evidence is inconclusive — seek a fresh reading or supervised verification.';

  if (maxDist <= R) {
    proximity_class = 'high';
    note = `Estimated range [${minDist}m, ${maxDist}m] fits inside R = ${R}m; review first.`;
  } else if (minDist > R) {
    proximity_class = 'low';
    note = `Estimated range [${minDist}m, ${maxDist}m] lies outside R = ${R}m; hold for review or retry.`;
  }

  return {
    distance_d: d,
    accuracy_u: u,
    proximity_class,
    interval: [minDist, maxDist],
    radius_r: R,
    note,
  };
}

const PRIORITY_RANK = {
  high: 1,
  na_online: 1,
  uncertain: 2,
  low: 3,
};

function sortAttendanceByProximity(records) {
  return [...records].sort((a, b) => {
    const ra = PRIORITY_RANK[a.proximity_class] || 9;
    const rb = PRIORITY_RANK[b.proximity_class] || 9;
    if (ra !== rb) return ra - rb;
    const da = a.distance_d ?? Number.MAX_SAFE_INTEGER;
    const db = b.distance_d ?? Number.MAX_SAFE_INTEGER;
    if (da !== db) return da - db;
    return new Date(a.checked_in_at) - new Date(b.checked_in_at);
  });
}

module.exports = {
  haversineDistance,
  evaluateProximity,
  sortAttendanceByProximity,
};
