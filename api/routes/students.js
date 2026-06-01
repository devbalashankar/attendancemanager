const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireAuth, isAdmin, isCROrAdmin } = require('../middleware/auth');

// GET /api/students - List all students (Admin/CR only)
// Computes overall attendance percentage for each student in the active semester
router.get('/', requireAuth, isCROrAdmin, async (req, res) => {
  try {
    const queryText = `
      SELECT 
        s.roll_number, 
        s.name, 
        s.role, 
        s.password_changed,
        sem.semester_name,
        sem.academic_year,
        sem.section_name,
        ARRAY(
          SELECT subject_id FROM student_electives WHERE roll_number = s.roll_number
        ) as electives,
        COALESCE(
          ROUND(
            (COUNT(CASE WHEN a.status = 'Present' THEN 1 END)::DECIMAL / 
             NULLIF(COUNT(a.attendance_id), 0)) * 100, 
            2
          ), 
          0.00
        ) as attendance_percentage,
        COUNT(a.attendance_id) as total_sessions,
        COUNT(CASE WHEN a.status = 'Present' THEN 1 END) as present_sessions,
        COUNT(CASE WHEN a.status = 'Absent' THEN 1 END) as absent_sessions
      FROM students s
      LEFT JOIN semesters sem ON s.semester_id = sem.semester_id
      LEFT JOIN attendance a ON s.roll_number = a.roll_number
      WHERE s.role != 'Admin' AND sem.is_active = TRUE
      GROUP BY s.roll_number, sem.semester_id
      ORDER BY 
        CASE 
          WHEN s.roll_number LIKE '%[RA]%' THEN 2 
          WHEN s.roll_number LIKE '25021A%' THEN 1 
          ELSE 0 
        END ASC, 
        s.roll_number ASC
    `;
    
    const result = await db.query(queryText);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching students:', err);
    res.status(500).json({ error: 'Internal server error while fetching student list.' });
  }
});

// POST /api/students - Create single student (Admin only)
router.post('/', requireAuth, isAdmin, async (req, res) => {
  const { rollNumber, name, role } = req.body;

  if (!rollNumber || !name || !role) {
    return res.status(400).json({ error: 'Roll number, name, and role are required.' });
  }

  const normalizedRoll = rollNumber.trim().toUpperCase();
  const selectedRole = role.trim();

  if (!['CR', 'Student'].includes(selectedRole)) {
    return res.status(400).json({ error: 'Invalid role. Role must be CR or Student.' });
  }

  try {
    // 1. Enforce max 2 CRs rule
    if (selectedRole === 'CR') {
      const crCount = await db.query("SELECT COUNT(*) FROM students WHERE role = 'CR'");
      if (parseInt(crCount.rows[0].count) >= 2) {
        return res.status(400).json({ error: 'Maximum of 2 Class Representatives (CR) are allowed in the system.' });
      }
    }

    // 2. Check for duplicate roll number
    const dupCheck = await db.query('SELECT roll_number FROM students WHERE roll_number = $1', [normalizedRoll]);
    if (dupCheck.rows.length > 0) {
      return res.status(400).json({ error: `Student with Roll Number ${normalizedRoll} already exists.` });
    }

    // 3. Get active semester
    const semResult = await db.query('SELECT semester_id FROM semesters WHERE is_active = TRUE LIMIT 1');
    if (semResult.rows.length === 0) {
      return res.status(400).json({ error: 'No active semester set in the system. Create one first.' });
    }
    const semesterId = semResult.rows[0].semester_id;

    // 4. Default password hash (12345678)
    const saltRounds = 10;
    const defaultHash = await bcrypt.hash('12345678', saltRounds);

    // 5. Insert Student (using transaction for relational integrity)
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'INSERT INTO students (roll_number, name, password_hash, role, password_changed, semester_id) VALUES ($1, $2, $3, $4, FALSE, $5)',
        [normalizedRoll, name.trim(), defaultHash, selectedRole, semesterId]
      );

      // Register selected PE-1 and OE-1 electives
      const { peElective, oeElective } = req.body;
      if (peElective) {
        await client.query(
          'INSERT INTO student_electives (roll_number, subject_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [normalizedRoll, parseInt(peElective)]
        );
      }
      if (oeElective) {
        await client.query(
          'INSERT INTO student_electives (roll_number, subject_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [normalizedRoll, parseInt(oeElective)]
        );
      }

      // Log the action
      await client.query(
        'INSERT INTO activity_logs (operator_roll_number, operator_name, role, action, details) VALUES ($1, $2, $3, $4, $5)',
        [
          req.user.rollNumber,
          req.user.name,
          req.user.role,
          `Created student ${normalizedRoll}`,
          JSON.stringify({ rollNumber: normalizedRoll, name: name.trim(), role: selectedRole, peElective, oeElective })
        ]
      );

      await client.query('COMMIT');
      res.status(201).json({ message: `Student ${normalizedRoll} created successfully.` });

    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

  } catch (err) {
    console.error('Error creating student:', err);
    res.status(500).json({ error: 'Internal server error while creating student.' });
  }
});

// PUT /api/students/:roll_number - Update student (Admin only)
router.put('/:roll_number', requireAuth, isAdmin, async (req, res) => {
  const targetRoll = req.params.roll_number.trim().toUpperCase();
  const { name, role } = req.body;

  if (!name || !role) {
    return res.status(400).json({ error: 'Name and role are required.' });
  }

  const selectedRole = role.trim();

  if (!['CR', 'Student'].includes(selectedRole)) {
    return res.status(400).json({ error: 'Invalid role. Role must be CR or Student.' });
  }

  try {
    // Check if student exists
    const checkResult = await db.query('SELECT role, name FROM students WHERE roll_number = $1', [targetRoll]);
    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const currentStudent = checkResult.rows[0];

    // Enforce max 2 CRs rule if changing role to CR
    if (selectedRole === 'CR' && currentStudent.role !== 'CR') {
      const crCount = await db.query("SELECT COUNT(*) FROM students WHERE role = 'CR'");
      if (parseInt(crCount.rows[0].count) >= 2) {
        return res.status(400).json({ error: 'Maximum of 2 Class Representatives (CR) are allowed in the system.' });
      }
    }

    // Update student details & electives (using database transaction)
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      
      // Update name & role
      await client.query(
        'UPDATE students SET name = $1, role = $2 WHERE roll_number = $3',
        [name.trim(), selectedRole, targetRoll]
      );

      // Clear previous PE-1 and OE-1 electives mapping (IDs 4, 5, 6, 7)
      await client.query(
        'DELETE FROM student_electives WHERE roll_number = $1 AND subject_id IN (4, 5, 6, 7)',
        [targetRoll]
      );

      // Insert new elective mappings
      const { peElective, oeElective } = req.body;
      if (peElective) {
        await client.query(
          'INSERT INTO student_electives (roll_number, subject_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [targetRoll, parseInt(peElective)]
        );
      }
      if (oeElective) {
        await client.query(
          'INSERT INTO student_electives (roll_number, subject_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [targetRoll, parseInt(oeElective)]
        );
      }

      // Log the action
      await client.query(
        'INSERT INTO activity_logs (operator_roll_number, operator_name, role, action, details) VALUES ($1, $2, $3, $4, $5)',
        [
          req.user.rollNumber,
          req.user.name,
          req.user.role,
          `Updated student ${targetRoll}`,
          JSON.stringify({ 
            rollNumber: targetRoll, 
            name: name.trim(), 
            role: selectedRole, 
            previousRole: currentStudent.role,
            peElective,
            oeElective
          })
        ]
      );

      await client.query('COMMIT');
      res.json({ message: `Student ${targetRoll} updated successfully.` });

    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

  } catch (err) {
    console.error('Error updating student:', err);
    res.status(500).json({ error: 'Internal server error while updating student.' });
  }
});

// DELETE /api/students/:roll_number - Remove student (Admin only)
router.delete('/:roll_number', requireAuth, isAdmin, async (req, res) => {
  const targetRoll = req.params.roll_number.trim().toUpperCase();

  try {
    const checkResult = await db.query('SELECT name, role FROM students WHERE roll_number = $1', [targetRoll]);
    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const student = checkResult.rows[0];

    // Delete Student (Cascade constraint deletes relative electives and attendance)
    await db.query('DELETE FROM students WHERE roll_number = $1', [targetRoll]);

    // Log the action
    await db.query(
      'INSERT INTO activity_logs (operator_roll_number, operator_name, role, action, details) VALUES ($1, $2, $3, $4, $5)',
      [
        req.user.rollNumber,
        req.user.name,
        req.user.role,
        `Deleted student ${targetRoll}`,
        JSON.stringify({ rollNumber: targetRoll, name: student.name, role: student.role })
      ]
    );

    res.json({ message: `Student ${targetRoll} removed successfully from the system.` });

  } catch (err) {
    console.error('Error deleting student:', err);
    res.status(500).json({ error: 'Internal server error while deleting student.' });
  }
});

// POST /api/students/import - Bulk import students from JSON (parsed client-side from CSV/Excel)
router.post('/import', requireAuth, isAdmin, async (req, res) => {
  const { studentsList } = req.body; // Array of { rollNumber, name }

  if (!studentsList || !Array.isArray(studentsList) || studentsList.length === 0) {
    return res.status(400).json({ error: 'Invalid request. An array of students is required.' });
  }

  try {
    // Get active semester
    const semResult = await db.query('SELECT semester_id FROM semesters WHERE is_active = TRUE LIMIT 1');
    if (semResult.rows.length === 0) {
      return res.status(400).json({ error: 'No active semester set. Create one first.' });
    }
    const semesterId = semResult.rows[0].semester_id;

    // Default password hash (12345678)
    const saltRounds = 10;
    const defaultHash = await bcrypt.hash('12345678', saltRounds);

    let insertedCount = 0;
    let duplicateCount = 0;
    const duplicates = [];

    // Process list one-by-one or in transaction
    for (const student of studentsList) {
      const roll = student.rollNumber ? student.rollNumber.toString().trim().toUpperCase() : '';
      const name = student.name ? student.name.toString().trim() : '';

      if (!roll || !name) continue;

      // Check duplicates
      const dupResult = await db.query('SELECT roll_number FROM students WHERE roll_number = $1', [roll]);
      if (dupResult.rows.length > 0) {
        duplicateCount++;
        duplicates.push(roll);
        continue;
      }

      // Insert
      await db.query(
        'INSERT INTO students (roll_number, name, password_hash, role, password_changed, semester_id) VALUES ($1, $2, $3, $4, FALSE, $5)',
        [roll, name, defaultHash, 'Student', semesterId]
      );
      
      // Auto-register to default Core subjects by registering to electives as default
      // In seed, subjects 4 and 5 were added. We can map them.
      const subResult = await db.query('SELECT subject_id FROM subjects WHERE semester_id = $1', [semesterId]);
      for (const sub of subResult.rows) {
        await db.query(
          'INSERT INTO student_electives (roll_number, subject_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [roll, sub.subject_id]
        );
      }

      insertedCount++;
    }

    // Log the bulk import action
    await db.query(
      'INSERT INTO activity_logs (operator_roll_number, operator_name, role, action, details) VALUES ($1, $2, $3, $4, $5)',
      [
        req.user.rollNumber,
        req.user.name,
        req.user.role,
        `Bulk imported ${insertedCount} students`,
        JSON.stringify({ imported: insertedCount, duplicatesSkipped: duplicateCount })
      ]
    );

    res.json({
      message: `Roster import completed. Imported: ${insertedCount}. Duplicates skipped: ${duplicateCount}.`,
      duplicates
    });

  } catch (err) {
    console.error('Error importing students:', err);
    res.status(500).json({ error: 'Internal server error during bulk import.' });
  }
});

module.exports = router;
