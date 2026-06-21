const express = require('express');
const router = express.Router();
const { db } = require('../db/database');
const { generateQuestions } = require('../services/claude');

function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

// POST /api/cases — create case + generate questions
router.post('/', async (req, res) => {
  try {
    const { mode, description, relationshipType, nonNegotiables, dealbreakers } = req.body;
    if (!mode || !['solo', 'duo'].includes(mode)) {
      return res.status(400).json({ error: 'mode must be "solo" or "duo"' });
    }
    if (!description || description.trim().length < 10) {
      return res.status(400).json({ error: 'description is required' });
    }

    let code, attempts = 0;
    do {
      code = makeCode();
      attempts++;
    } while (db.prepare('SELECT id FROM cases WHERE code = ?').get(code) && attempts < 20);

    const { lastInsertRowid: caseId } = db.prepare(
      `INSERT INTO cases (code, mode, creator_description, relationship_type, non_negotiables, dealbreakers)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(code, mode, description.trim(), relationshipType || null, nonNegotiables || null, dealbreakers || null);

    const rawQuestions = await generateQuestions({ description, relationshipType, nonNegotiables, dealbreakers });

    const insertQ = db.prepare('INSERT INTO questions (case_id, number, scenario, options) VALUES (?, ?, ?, ?)');
    db.transaction(qs => {
      for (const q of qs) insertQ.run(caseId, q.number, q.scenario, JSON.stringify(q.options));
    })(rawQuestions);

    const questions = db.prepare('SELECT * FROM questions WHERE case_id = ? ORDER BY number').all(caseId)
      .map(q => ({ id: q.id, number: q.number, scenario: q.scenario, options: JSON.parse(q.options) }));

    res.json({ code, mode, questions });
  } catch (err) {
    console.error('POST /api/cases:', err);
    res.status(500).json({ error: 'Failed to create case', detail: err.message });
  }
});

// GET /api/cases/:code
router.get('/:code', (req, res) => {
  const caseRow = db.prepare('SELECT * FROM cases WHERE code = ?').get(req.params.code.toUpperCase());
  if (!caseRow) return res.status(404).json({ error: 'Case not found' });

  const questions = db.prepare('SELECT * FROM questions WHERE case_id = ? ORDER BY number').all(caseRow.id)
    .map(q => ({ id: q.id, number: q.number, scenario: q.scenario, options: JSON.parse(q.options) }));

  const answeredRoles = db.prepare('SELECT DISTINCT role FROM answers WHERE case_id = ?')
    .all(caseRow.id).map(r => r.role);

  res.json({
    code: caseRow.code,
    mode: caseRow.mode,
    status: caseRow.status,
    answeredRoles,
    questions
  });
});

// GET /api/cases/:code/report
router.get('/:code/report', (req, res) => {
  const caseRow = db.prepare('SELECT * FROM cases WHERE code = ?').get(req.params.code.toUpperCase());
  if (!caseRow) return res.status(404).json({ error: 'Case not found' });
  if (caseRow.status !== 'complete') {
    return res.status(202).json({ ready: false, status: caseRow.status });
  }
  res.json({ ready: true, mode: caseRow.mode, report: JSON.parse(caseRow.report_content) });
});

module.exports = router;
