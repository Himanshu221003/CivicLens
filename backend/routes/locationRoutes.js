const express = require('express');
const locationController = require('../controllers/locationController');

const router = express.Router();

router.get('/search', locationController.searchPlaces);
router.get('/reverse', locationController.reverseGeocode);
router.get('/ip-locate', locationController.ipLocate);

module.exports = router;
