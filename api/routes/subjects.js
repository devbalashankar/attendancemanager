const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth, isAdmin } = require('../middleware/auth');

// GET /api/subjects - Get all subjects in the active semester sorted by display_order
router.get('/', requireAuth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT subject_id, subject_name, subject_code, elective_type, display_order 
       FROM subjects 
       WHERE semester_id = (SELECT semester_id FROM semesters WHERE is_active = TRUE LIMIT 1)
       ORDER BY display_order ASC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching subjects:', err);
    res.status(500).json({ error: 'Internal server error while fetching subjects.' });
  }
});

// PUT /api/subjects/:subject_id - Update subject name/order (Admin only)
router.put('/:subject_id', requireAuth, isAdmin, async (req, res) => {
  const subjectId = parseInt(req.params.subject_id);
  const { subjectName, subjectCode, displayOrder } = req.body;

  if (!subjectName || displayOrder === undefined) {
    return res.status(400).json({ error: 'Subject name and display order are required.' });
  }

  try {
    // Check if subject exists
    const checkResult = await db.query('SELECT subject_name, display_order FROM subjects WHERE subject_id = $1', [subjectId]);
    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Subject not found.' });
    }

    const previous = checkResult.rows[0];

    // Update
    await db.query(
      'UPDATE subjects SET subject_name = $1, subject_code = COALESCE($2, subject_code), display_order = $3 WHERE subject_id = $4',
      [subjectName.trim(), subjectCode ? subjectCode.trim() : null, displayOrder, subjectId]
    );

    // Log update
    await db.query(
      'INSERT INTO activity_logs (operator_roll_number, operator_name, role, action, details) VALUES ($1, $2, $3, $4, $5)',
      [
        req.user.rollNumber,
        req.user.name,
        req.user.role,
        `Updated subject: ${subjectName.trim()}`,
        JSON.stringify({
          subjectId,
          previousName: previous.subject_name,
          newName: subjectName.trim(),
          previousOrder: previous.display_order,
          newOrder: displayOrder
        })
      ]
    );

    res.json({ message: 'Subject updated successfully.' });

  } catch (err) {
    console.error('Error updating subject:', err);
    res.status(500).json({ error: 'Internal server error while updating subject.' });
  }
});

module.exports = router;
