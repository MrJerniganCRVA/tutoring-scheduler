const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const schoolSettings = require('../utils/schoolSettings');

// @route   GET api/settings
// @desc    The school settings the app needs to render (labels, priority
//          days, no-tutoring days, school year start)
// @access  Private
router.get('/', auth, (req, res) => {
  res.json(schoolSettings.getAll({ publicOnly: true }));
});

// @route   GET api/settings/branding
// @desc    What the sign-in page shows before anyone is signed in: the
//          school name only
// @access  Public
router.get('/branding', (req, res) => {
  res.json({ schoolName: schoolSettings.get('schoolName') });
});

module.exports = router;
