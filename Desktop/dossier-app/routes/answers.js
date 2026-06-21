const express = require('express');
const router = express.Router();
const { db } = require('../db/database');
const { generateReport } = require('../services/claude');

// POST /api/cases/:code/answers/:role
router.post('/:code/answers/:role', async (req, res) => {
  try {
    const code = req.params.code.toUpperCase();
    const role = req.params.role.toUpperCase();
    const { answers } = req.body;

    if (!['A', 'B'].includes(role)) return res.status(400).json({ error: 'role must be A or B' });
    if (!Array.isArray(answers) || answers.length === 0) return res.status(400).json({ error: 'answers array required' });

    const caseRow = db.prepare('SELECT * FROM cases WHERE code = ?').get(code);
    if (!caseRow) return res.status(404).json({ error: 'Case not found' });
    if (caseRow.status === 'complete') return res.status(409).json({ error: 'Case is already complete' });
    if (caseRow.mode === 'solo' && role === 'B') return res.status(400).json({ error: 'This is a solo case' });

    const alreadyAnswered = db.prepare('SELECT COUNT(*) as n FROM answers WHERE case_id = ? AND role = ?').get(caseRow.id, role).n;
    if (alreadyAnswered > 0) return res.status(409).json({ error: `${role} has already submitted answers` });

    // Validate question IDs belong to this case
    const validIds = new Set(db.prepare('SELECT id FROM questions WHERE case_id = ?').all(caseRow.id).map(q => q.id));
    for (const a of answers) {
      if (!validIds.has(a.questionId)) return res.status(400).json({ error: `Invalid question id: ${a.questionId}` });
      if (!['A', 'B', 'C', 'D'].includes(a.selectedOption)) return res.status(400).json({ error: 'selectedOption must be A–D' });
    }

    const insertA = db.prepare('INSERT INTO answers (case_id, role, question_id, selected_option) VALUES (?, ?, ?, ?)');
    db.transaction(ans => {
      for (const a of ans) insertA.run(caseRow.id, role, a.questionId, a.selectedOption);
    })(answers);

    // Determine new status
    const aCount = db.prepare('SELECT COUNT(*) as n FROM answers WHERE case_id = ? AND role = ?').get(caseRow.id, 'A').n;
    const bCount = db.prepare('SELECT COUNT(*) as n FROM answers WHERE case_id = ? AND role = ?').get(caseRow.id, 'B').n;

    let newStatus;
    if (caseRow.mode === 'solo' && aCount > 0) {
      newStatus = 'complete';
    } else if (caseRow.mode === 'duo' && aCount > 0 && bCount > 0) {
      newStatus = 'complete';
    } else if (caseRow.mode === 'duo' && role === 'A') {
      newStatus = 'awaiting_b';
    } else {
      newStatus = caseRow.status; // B answered first — keep 'open', A still pending
    }

    if (newStatus === 'complete') {
      const questions = db.prepare('SELECT * FROM questions WHERE case_id = ? ORDER BY number').all(caseRow.id);
      const aAnswers = db.prepare('SELECT * FROM answers WHERE case_id = ? AND role = ? ORDER BY question_id').all(caseRow.id, 'A');
      const bAnswers = caseRow.mode === 'duo'
        ? db.prepare('SELECT * FROM answers WHERE case_id = ? AND role = ? ORDER BY question_id').all(caseRow.id, 'B')
        : null;

      const report = await generateReport({
        mode: caseRow.mode,
        description: caseRow.creator_description,
        relationshipType: caseRow.relationship_type,
        questions,
        aAnswers,
        bAnswers
      });

      db.prepare('UPDATE cases SET status = ?, report_content = ? WHERE id = ?')
        .run(newStatus, JSON.stringify(report), caseRow.id);
    } else {
      db.prepare('UPDATE cases SET status = ? WHERE id = ?').run(newStatus, caseRow.id);
    }

    res.json({ status: newStatus, reportReady: newStatus === 'complete' });
  } catch (err) {
    console.error('POST answers:', err);
    res.status(500).json({ error: 'Failed to submit answers', detail: err.message });
  }
});

module.exports = router;
