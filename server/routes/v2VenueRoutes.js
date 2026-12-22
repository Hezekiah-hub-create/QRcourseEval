const express = require('express');
const dataStore = require('../db/dataStore');
const { protect, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

// GET /api/venues — list calibrated pilot venues
router.get('/', protect, async (_req, res, next) => {
  try {
    const venues = await dataStore.listVenues();
    res.json({ success: true, data: venues });
  } catch (err) {
    next(err);
  }
});

// POST /api/venues — ICT & Estates / Academic Affairs Admin registers surveyed lecture halls
router.post('/', protect, requireRole('admin'), async (req, res, next) => {
  try {
    const { code, name, building, latitude, longitude, radius_r } = req.body;
    if (!code || !name || !building || latitude === undefined || longitude === undefined) {
      return res.status(400).json({ success: false, message: 'Code, name, building, latitude and longitude are required.' });
    }
    const venue = await dataStore.createVenue({
      code,
      name,
      building,
      latitude: Number(latitude),
      longitude: Number(longitude),
      radius_r: Number(radius_r) || 20,
    });
    await dataStore.writeLog({
      actor_id: req.user.user_id,
      actor_role: req.user.role,
      action: 'CREATE_VENUE',
      target_type: 'venue',
      target_id: venue.venue_id,
    });
    res.status(201).json({ success: true, data: venue });
  } catch (err) {
    next(err);
  }
});

// PUT /api/venues/:venueId — ICT / Admin recalibrates coordinates or boundary radius R
router.put('/:venueId', protect, requireRole('admin'), async (req, res, next) => {
  try {
    const updated = await dataStore.updateVenue(req.params.venueId, req.body);
    if (!updated) return res.status(404).json({ success: false, message: 'Venue not found.' });
    await dataStore.writeLog({
      actor_id: req.user.user_id,
      actor_role: req.user.role,
      action: 'CALIBRATE_VENUE',
      target_type: 'venue',
      target_id: updated.venue_id,
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
