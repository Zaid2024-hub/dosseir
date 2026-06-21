const express = require('express');
const router = express.Router();
const { generateProfile } = require('../services/claude');

router.post('/', async (req, res) => {
  try {
    const { answers } = req.body;
    if (!Array.isArray(answers) || answers.length === 0) {
      return res.status(400).json({ error: 'answers array required' });
    }
    const result = await generateProfile(answers);
    res.json(result);
  } catch (err) {
    console.error('POST /api/self-discovery:', err);
    res.status(500).json({ error: 'Failed to generate profile', detail: err.message });
  }
});

module.exports = router;
