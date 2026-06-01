const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth, isCROrAdmin, isStudent } = require('../middleware/auth');

// GET /api/attendance/session - Retrieve attendance roster and status for a subject & date
router.get('/session', requireAuth, isCROrAdmin, async (req, res) => {
  const { subjectId, date } = req.query;

  if (!subjectId || !date) {
    return res.status(400).json({ error: 'Subject ID and date are required.' });
  }

  try {
    // 1. Get all students registered for this subject (Core automatically includes all, Electives check table)
    const subjectResult = await db.query('SELECT elective_type FROM subjects WHERE subject_id = $1', [subjectId]);
    if (subjectResult.rows.length === 0) {
      return res.status(404).json({ error: 'Subject not found.' });
    }

    const isElective = subjectResult.rows[0].elective_type !== 'Core';
    
    let studentsQuery;
    let studentsParams = [];

    if (isElective) {
      studentsQuery = `
        SELECT s.roll_number, s.name 
        FROM students s
        INNER JOIN student_electives se ON s.roll_number = se.roll_number
        WHERE se.subject_id = $1 AND s.role != 'Admin'
        ORDER BY 
          CASE 
            WHEN s.roll_number LIKE '%[RA]%' THEN 2 
            WHEN s.roll_number LIKE '25021A%' THEN 1 
            ELSE 0 
          END ASC, 
          s.roll_number ASC
      `;
      studentsParams = [subjectId];
    } else {
      studentsQuery = `
        SELECT s.roll_number, s.name 
        FROM students s
        WHERE s.role != 'Admin' AND s.semester_id = (SELECT semester_id FROM semesters WHERE is_active = TRUE LIMIT 1)
        ORDER BY 
          CASE 
            WHEN s.roll_number LIKE '%[RA]%' THEN 2 
            WHEN s.roll_number LIKE '25021A%' THEN 1 
            ELSE 0 
          END ASC, 
          s.roll_number ASC
      `;
    }

    const studentsList = await db.query(studentsQuery, studentsParams);

    // 2. Fetch existing session & marks
    const sessionResult = await db.query(
      'SELECT session_id FROM attendance_sessions WHERE subject_id = $1 AND date = $2',
      [subjectId, date]
    );

    let attendanceMap = {};
    let sessionId = null;

    if (sessionResult.rows.length > 0) {
      sessionId = sessionResult.rows[0].session_id;
      const marksResult = await db.query(
        'SELECT roll_number, status FROM attendance WHERE session_id = $1',
        [sessionId]
      );
      marksResult.rows.forEach(row => {
        attendanceMap[row.roll_number] = row.status;
      });
    }

    // 3. Map students to statuses
    const roster = studentsList.rows.map(student => ({
      rollNumber: student.roll_number,
      name: student.name,
      status: attendanceMap[student.roll_number] || 'Unmarked' // Present, Absent, Unmarked
    }));

    res.json({
      sessionId,
      roster
    });

  } catch (err) {
    console.error('Error fetching attendance session:', err);
    res.status(500).json({ error: 'Internal server error while fetching session.' });
  }
});

// POST /api/attendance/mark - Create/Upsert attendance using the Absent-Only list model
router.post('/mark', requireAuth, isCROrAdmin, async (req, res) => {
  const { subjectId, date, absentRollNumbers } = req.body;

  if (!subjectId || !date || !Array.isArray(absentRollNumbers)) {
    return res.status(400).json({ error: 'Subject ID, date, and absent roll numbers array are required.' });
  }

  const client = await db.pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Fetch Subject Name
    const subResult = await client.query('SELECT subject_name, elective_type FROM subjects WHERE subject_id = $1', [subjectId]);
    if (subResult.rows.length === 0) {
      throw new Error('Subject not found');
    }
    const subjectName = subResult.rows[0].subject_name;
    const isElective = subResult.rows[0].elective_type !== 'Core';

    // 2. Fetch active students enrolled in this class
    let enrolledStudents = [];
    if (isElective) {
      const studRes = await client.query(
        'SELECT roll_number FROM student_electives WHERE subject_id = $1',
        [subjectId]
      );
      enrolledStudents = studRes.rows.map(r => r.roll_number);
    } else {
      const studRes = await client.query(
        'SELECT roll_number FROM students WHERE role != ' + "'Admin'" + ' AND semester_id = (SELECT semester_id FROM semesters WHERE is_active = TRUE LIMIT 1)'
      );
      enrolledStudents = studRes.rows.map(r => r.roll_number);
    }

    if (enrolledStudents.length === 0) {
      throw new Error('No students enrolled in this subject/semester.');
    }

    // Convert absent array to uppercase matching
    const absentsSet = new Set(absentRollNumbers.map(r => r.trim().toUpperCase()));

    // 3. Upsert session
    const sessionRes = await client.query(
      `INSERT INTO attendance_sessions (subject_id, date, marked_by)
       VALUES ($1, $2, $3)
       ON CONFLICT (subject_id, date) 
       DO UPDATE SET marked_by = EXCLUDED.marked_by, created_at = NOW()
       RETURNING session_id`,
      [subjectId, date, req.user.rollNumber]
    );
    const sessionId = sessionRes.rows[0].session_id;

    // 4. Save/Overwrite individual records
    // Clear old marks first for this session
    await client.query('DELETE FROM attendance WHERE session_id = $1', [sessionId]);

    // Insert new marks
    for (const roll of enrolledStudents) {
      const status = absentsSet.has(roll) ? 'Absent' : 'Present';
      await client.query(
        'INSERT INTO attendance (session_id, roll_number, status) VALUES ($1, $2, $3)',
        [sessionId, roll, status]
      );
    }

    // 5. Log activity
    await client.query(
      'INSERT INTO activity_logs (operator_roll_number, operator_name, role, action, details) VALUES ($1, $2, $3, $4, $5)',
      [
        req.user.rollNumber,
        req.user.name,
        req.user.role,
        `Marked attendance for ${subjectName}`,
        JSON.stringify({
          subjectId,
          subjectName,
          date,
          totalStudents: enrolledStudents.length,
          absentCount: absentsSet.size
        })
      ]
    );

    await client.query('COMMIT');
    res.json({ message: `Attendance for ${subjectName} on ${date} saved. Present: ${enrolledStudents.length - absentsSet.size}, Absent: ${absentsSet.size}.` });

  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error saving attendance:', err);
    res.status(500).json({ error: err.message || 'Internal server error while saving attendance.' });
  } finally {
    client.release();
  }
});

// PUT /api/attendance/correct - Edit a single record and write a detailed audit log
router.put('/correct', requireAuth, isCROrAdmin, async (req, res) => {
  const { sessionId, rollNumber, status } = req.body;

  if (!sessionId || !rollNumber || !status) {
    return res.status(400).json({ error: 'Session ID, roll number, and status are required.' });
  }

  if (!['Present', 'Absent'].includes(status)) {
    return res.status(400).json({ error: 'Status must be Present or Absent.' });
  }

  const normalizedRoll = rollNumber.trim().toUpperCase();

  try {
    // 1. Fetch current status
    const currentMarkRes = await db.query(
      `SELECT a.status, s.date, sub.subject_name 
       FROM attendance a
       INNER JOIN attendance_sessions s ON a.session_id = s.session_id
       INNER JOIN subjects sub ON s.subject_id = sub.subject_id
       WHERE a.session_id = $1 AND a.roll_number = $2`,
      [sessionId, normalizedRoll]
    );

    if (currentMarkRes.rows.length === 0) {
      return res.status(404).json({ error: 'Attendance record not found for this student/session.' });
    }

    const record = currentMarkRes.rows[0];
    const previousStatus = record.status;

    if (previousStatus === status) {
      return res.json({ message: 'Attendance status is already set to ' + status });
    }

    // 2. Update status
    await db.query(
      'UPDATE attendance SET status = $1 WHERE session_id = $2 AND roll_number = $3',
      [status, sessionId, normalizedRoll]
    );

    // 3. Log detailed correction
    await db.query(
      'INSERT INTO activity_logs (operator_roll_number, operator_name, role, action, details) VALUES ($1, $2, $3, $4, $5)',
      [
        req.user.rollNumber,
        req.user.name,
        req.user.role,
        `Corrected attendance for ${normalizedRoll}`,
        JSON.stringify({
          sessionId,
          rollNumber: normalizedRoll,
          subjectName: record.subject_name,
          date: record.date,
          previousValue: previousStatus,
          updatedValue: status
        })
      ]
    );

    res.json({ message: `Attendance for ${normalizedRoll} corrected to ${status}.` });

  } catch (err) {
    console.error('Error correcting attendance:', err);
    res.status(500).json({ error: 'Internal server error while correcting attendance.' });
  }
});

// GET /api/attendance/student/:roll_number - Get detailed student dashboard data
router.get('/student/:roll_number', requireAuth, async (req, res) => {
  const targetRoll = req.params.roll_number.trim().toUpperCase();

  // Security check: Students can only view their own record. Admin and CR can view anyone.
  if (req.user.role === 'Student' && req.user.rollNumber !== targetRoll) {
    return res.status(403).json({ error: 'Forbidden. You can only view your own attendance data.' });
  }

  try {
    // 1. Fetch student info
    const infoResult = await db.query(
      `SELECT s.roll_number, s.name, sem.semester_name, sem.academic_year, sem.section_name
       FROM students s
       LEFT JOIN semesters sem ON s.semester_id = sem.semester_id
       WHERE s.roll_number = $1`,
      [targetRoll]
    );

    if (infoResult.rows.length === 0) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const studentInfo = infoResult.rows[0];

    // 2. Fetch subject-wise stats for this student
    // Connects student electives / core subjects, counting their individual present/total sessions
    const statsQuery = `
      SELECT 
        sub.subject_id,
        sub.subject_name,
        sub.subject_code,
        sub.elective_type,
        COUNT(asess.session_id) as total_conducted,
        COUNT(CASE WHEN att.status = 'Present' THEN 1 END) as present_count,
        COUNT(CASE WHEN att.status = 'Absent' THEN 1 END) as absent_count,
        COALESCE(
          ROUND(
            (COUNT(CASE WHEN att.status = 'Present' THEN 1 END)::DECIMAL / 
             NULLIF(COUNT(asess.session_id), 0)) * 100, 
            2
          ),
          0.00
        ) as attendance_percentage
      FROM subjects sub
      LEFT JOIN student_electives se ON sub.subject_id = se.subject_id AND se.roll_number = $1
      LEFT JOIN attendance_sessions asess ON sub.subject_id = asess.subject_id
      LEFT JOIN attendance att ON asess.session_id = att.session_id AND att.roll_number = $1
      WHERE sub.semester_id = (SELECT semester_id FROM students WHERE roll_number = $1)
        AND (sub.elective_type = 'Core' OR se.roll_number IS NOT NULL)
      GROUP BY sub.subject_id
      ORDER BY sub.display_order ASC
    `;

    const statsRes = await db.query(statsQuery, [targetRoll]);
    const subjectStats = statsRes.rows;

    // 3. Compute overall stats
    let totalConducted = 0;
    let totalPresent = 0;
    let totalAbsent = 0;

    subjectStats.forEach(sub => {
      totalConducted += parseInt(sub.total_conducted);
      totalPresent += parseInt(sub.present_count);
      totalAbsent += parseInt(sub.absent_count);
    });

    const overallPercentage = totalConducted > 0 
      ? parseFloat(((totalPresent / totalConducted) * 100).toFixed(2)) 
      : 0.00;

    // 4. Recovery Calculator: consecutive classes to attend to reach 75%
    // Formula: X = max(0, ceil((0.75 * T - P) / 0.25)) -> X = 3*T - 4*P
    let classesTo75 = 0;
    if (totalConducted > 0) {
      const currentPct = (totalPresent / totalConducted) * 100;
      if (currentPct < 75) {
        classesTo75 = Math.max(0, Math.ceil(3 * totalConducted - 4 * totalPresent));
      }
    }

    // 5. Fetch date-wise attendance timeline (recent 50 marks)
    const timelineQuery = `
      SELECT 
        s.date,
        sub.subject_name,
        sub.subject_code,
        a.status
      FROM attendance a
      INNER JOIN attendance_sessions s ON a.session_id = s.session_id
      INNER JOIN subjects sub ON s.subject_id = sub.subject_id
      WHERE a.roll_number = $1
      ORDER BY s.date DESC, sub.display_order ASC
      LIMIT 50
    `;
    const timelineRes = await db.query(timelineQuery, [targetRoll]);

    res.json({
      student: studentInfo,
      overall: {
        percentage: overallPercentage,
        totalConducted,
        present: totalPresent,
        absent: totalAbsent,
        classesTo75
      },
      subjects: subjectStats,
      timeline: timelineRes.rows
    });

  } catch (err) {
    console.error('Error fetching student dashboard stats:', err);
    res.status(500).json({ error: 'Internal server error while building student dashboard.' });
  }
});

module.exports = router;
