const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth, isAdmin, isCROrAdmin } = require('../middleware/auth');

// GET /api/reports/class - Matrix summary of all students and subject percentages
router.get('/class', requireAuth, isCROrAdmin, async (req, res) => {
  try {
    // 1. Fetch active semester
    const semResult = await db.query('SELECT semester_id FROM semesters WHERE is_active = TRUE LIMIT 1');
    if (semResult.rows.length === 0) {
      return res.status(404).json({ error: 'No active semester found.' });
    }
    const semesterId = semResult.rows[0].semester_id;

    // 2. Fetch all active subjects
    const subjectsRes = await db.query(
      'SELECT subject_id, subject_name, subject_code, elective_type FROM subjects WHERE semester_id = $1 ORDER BY display_order ASC',
      [semesterId]
    );
    const subjects = subjectsRes.rows;

    // 3. Fetch all active students
    const studentsRes = await db.query(
      `SELECT roll_number, name FROM students 
       WHERE role != 'Admin' AND semester_id = $1 
       ORDER BY 
         CASE 
           WHEN roll_number LIKE '%[RA]%' THEN 2 
           WHEN roll_number LIKE '25021A%' THEN 1 
           ELSE 0 
         END ASC, 
         roll_number ASC`,
      [semesterId]
    );
    const students = studentsRes.rows;

    // 4. Fetch present/total calculations for every student-subject pair
    const marksQuery = `
      SELECT 
        att.roll_number,
        asess.subject_id,
        COUNT(att.attendance_id) as total_conducted,
        COUNT(CASE WHEN att.status = 'Present' THEN 1 END) as present_count
      FROM attendance att
      INNER JOIN attendance_sessions asess ON att.session_id = asess.session_id
      INNER JOIN students s ON att.roll_number = s.roll_number
      WHERE s.semester_id = $1
      GROUP BY att.roll_number, asess.subject_id
    `;
    const marksRes = await db.query(marksQuery, [semesterId]);
    const marks = marksRes.rows;

    // 5. Structure into map
    // map[rollNumber][subjectId] = percentage
    const marksMap = {};
    marks.forEach(row => {
      if (!marksMap[row.roll_number]) {
        marksMap[row.roll_number] = {};
      }
      const total = parseInt(row.total_conducted);
      const present = parseInt(row.present_count);
      const pct = total > 0 ? parseFloat(((present / total) * 100).toFixed(2)) : 100.00; // default to 100 if none conducted
      marksMap[row.roll_number][row.subject_id] = {
        pct,
        present,
        total
      };
    });

    // 6. Build the response payload
    const matrix = students.map(student => {
      let overallPresent = 0;
      let overallConducted = 0;

      const subjectStats = {};
      subjects.forEach(sub => {
        const record = marksMap[student.roll_number] && marksMap[student.roll_number][sub.subject_id];
        if (record) {
          subjectStats[sub.subject_id] = record.pct;
          overallPresent += record.present;
          overallConducted += record.total;
        } else {
          // If elective and student is not enrolled, mark null/absent, or if core but no classes conducted, return 100%
          subjectStats[sub.subject_id] = 'N/A'; // N/A means no session marked yet or not registered
        }
      });

      const overallPct = overallConducted > 0 
        ? parseFloat(((overallPresent / overallConducted) * 100).toFixed(2))
        : 0.00;

      return {
        rollNumber: student.roll_number,
        name: student.name,
        subjects: subjectStats,
        overallPercentage: overallPct
      };
    });

    res.json({
      subjects,
      matrix
    });

  } catch (err) {
    console.error('Error generating class report:', err);
    res.status(500).json({ error: 'Internal server error while building reports.' });
  }
});

// GET /api/reports/low-attendance - Filter students under specified percentages
router.get('/low-attendance', requireAuth, isAdmin, async (req, res) => {
  const threshold = parseFloat(req.query.threshold) || 75.00;

  try {
    const queryText = `
      SELECT 
        s.roll_number,
        s.name,
        COALESCE(
          ROUND(
            (COUNT(CASE WHEN a.status = 'Present' THEN 1 END)::DECIMAL / 
             NULLIF(COUNT(a.attendance_id), 0)) * 100, 
            2
          ),
          0.00
        ) as overall_percentage,
        COUNT(a.attendance_id) as total_conducted,
        COUNT(CASE WHEN a.status = 'Present' THEN 1 END) as present_count,
        COUNT(CASE WHEN a.status = 'Absent' THEN 1 END) as absent_count
      FROM students s
      LEFT JOIN semesters sem ON s.semester_id = sem.semester_id
      LEFT JOIN attendance a ON s.roll_number = a.roll_number
      WHERE s.role != 'Admin' AND sem.is_active = TRUE
      GROUP BY s.roll_number
      HAVING COALESCE(
        (COUNT(CASE WHEN a.status = 'Present' THEN 1 END)::DECIMAL / 
         NULLIF(COUNT(a.attendance_id), 0)) * 100, 
        0
      ) < $1 OR COUNT(a.attendance_id) = 0
      ORDER BY overall_percentage ASC, 
        CASE 
          WHEN s.roll_number LIKE '%[RA]%' THEN 2 
          WHEN s.roll_number LIKE '25021A%' THEN 1 
          ELSE 0 
        END ASC, 
        s.roll_number ASC
    `;

    const result = await db.query(queryText, [threshold]);
    res.json(result.rows);

  } catch (err) {
    console.error('Error fetching low attendance records:', err);
    res.status(500).json({ error: 'Internal server error while fetching low attendance.' });
  }
});

// GET /api/reports/analytics - High-level metrics for ERP dashboard
router.get('/analytics', requireAuth, isAdmin, async (req, res) => {
  try {
    // 1. Total active students
    const studentCountRes = await db.query("SELECT COUNT(*) FROM students WHERE role != 'Admin'");
    const totalStudents = parseInt(studentCountRes.rows[0].count);

    // 2. Total active subjects
    const subjectCountRes = await db.query(
      "SELECT COUNT(*) FROM subjects WHERE semester_id = (SELECT semester_id FROM semesters WHERE is_active = TRUE LIMIT 1)"
    );
    const totalSubjects = parseInt(subjectCountRes.rows[0].count);

    // 3. Overall class average percentage
    const averageRes = await db.query(
      `SELECT 
        COALESCE(
          ROUND(
            (COUNT(CASE WHEN a.status = 'Present' THEN 1 END)::DECIMAL / 
             NULLIF(COUNT(a.attendance_id), 0)) * 100, 
            2
          ),
          0.00
        ) as class_avg
       FROM attendance a
       INNER JOIN students s ON a.roll_number = s.roll_number
       INNER JOIN semesters sem ON s.semester_id = sem.semester_id
       WHERE sem.is_active = TRUE`
    );
    const classAverage = parseFloat(averageRes.rows[0].class_avg);

    // 4. Counts of students below boundaries (75%, 65%, 50%)
    // Using a subquery to calculate student percentages first
    const boundariesRes = await db.query(
      `WITH student_percentages AS (
        SELECT 
          s.roll_number,
          COALESCE(
            (COUNT(CASE WHEN a.status = 'Present' THEN 1 END)::DECIMAL / 
             NULLIF(COUNT(a.attendance_id), 0)) * 100,
            0.00
          ) as pct
        FROM students s
        LEFT JOIN attendance a ON s.roll_number = a.roll_number
        WHERE s.role != 'Admin'
        GROUP BY s.roll_number
      )
      SELECT
        COUNT(CASE WHEN pct < 75.00 THEN 1 END) as below_75,
        COUNT(CASE WHEN pct < 65.00 THEN 1 END) as below_65,
        COUNT(CASE WHEN pct < 50.00 THEN 1 END) as below_50
      FROM student_percentages`
    );
    const bounds = boundariesRes.rows[0];

    // 5. Timeline trends for charting
    const trendRes = await db.query(
      `SELECT 
        s.date,
        ROUND((COUNT(CASE WHEN a.status = 'Present' THEN 1 END)::DECIMAL / NULLIF(COUNT(a.attendance_id), 0)) * 100, 2) as daily_avg
       FROM attendance_sessions s
       INNER JOIN attendance a ON s.session_id = a.session_id
       GROUP BY s.date
       ORDER BY s.date ASC
       LIMIT 30`
    );

    // 6. Subject performance list
    const subPerfRes = await db.query(
      `SELECT 
        sub.subject_code,
        sub.subject_name,
        COALESCE(
          ROUND(
            (COUNT(CASE WHEN att.status = 'Present' THEN 1 END)::DECIMAL / 
             NULLIF(COUNT(att.attendance_id), 0)) * 100, 
            2
          ),
          0.00
        ) as subject_avg
       FROM subjects sub
       LEFT JOIN attendance_sessions asess ON sub.subject_id = asess.subject_id
       LEFT JOIN attendance att ON asess.session_id = att.session_id
       WHERE sub.semester_id = (SELECT semester_id FROM semesters WHERE is_active = TRUE LIMIT 1)
       GROUP BY sub.subject_id
       ORDER BY sub.display_order ASC`
    );

    res.json({
      totalStudents,
      totalSubjects,
      classAverage,
      below75: parseInt(bounds.below_75),
      below65: parseInt(bounds.below_65),
      below50: parseInt(bounds.below_50),
      trend: trendRes.rows,
      subjectAverages: subPerfRes.rows
    });

  } catch (err) {
    console.error('Error fetching dashboard analytics:', err);
    res.status(500).json({ error: 'Internal server error while loading dashboard metrics.' });
  }
});

// GET /api/reports/logs - Activity Logs list (Admin only)
router.get('/logs', requireAuth, isAdmin, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT log_id, operator_roll_number, operator_name, role, action, details, timestamp FROM activity_logs ORDER BY timestamp DESC LIMIT 200'
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching activity logs:', err);
    res.status(500).json({ error: 'Internal server error while fetching logs.' });
  }
});

// GET /api/reports/export - Export attendance grid to a raw CSV stream
router.get('/export', requireAuth, isCROrAdmin, async (req, res) => {
  try {
    // 1. Fetch active semester subjects
    const semResult = await db.query('SELECT semester_id, academic_year, semester_name FROM semesters WHERE is_active = TRUE LIMIT 1');
    if (semResult.rows.length === 0) {
       return res.status(404).send('No active semester.');
    }
    const { semester_id, academic_year, semester_name } = semResult.rows[0];

    const subjectsRes = await db.query(
      'SELECT subject_id, subject_name, subject_code FROM subjects WHERE semester_id = $1 ORDER BY display_order ASC',
      [semester_id]
    );
    const subjects = subjectsRes.rows;

    // 2. Fetch all students
    const studentsRes = await db.query(
      `SELECT roll_number, name FROM students 
       WHERE role != 'Admin' AND semester_id = $1 
       ORDER BY 
         CASE 
           WHEN roll_number LIKE '%[RA]%' THEN 2 
           WHEN roll_number LIKE '25021A%' THEN 1 
           ELSE 0 
         END ASC, 
         roll_number ASC`,
      [semester_id]
    );
    const students = studentsRes.rows;

    // 3. Fetch all marks
    const marksRes = await db.query(
      `SELECT 
        att.roll_number,
        asess.subject_id,
        COUNT(att.attendance_id) as total,
        COUNT(CASE WHEN att.status = 'Present' THEN 1 END) as present
      FROM attendance att
      INNER JOIN attendance_sessions asess ON att.session_id = asess.session_id
      GROUP BY att.roll_number, asess.subject_id`
    );

    const marksMap = {};
    marksRes.rows.forEach(row => {
      if (!marksMap[row.roll_number]) {
        marksMap[row.roll_number] = {};
      }
      const tot = parseInt(row.total);
      const pres = parseInt(row.present);
      marksMap[row.roll_number][row.subject_id] = tot > 0 ? ((pres / tot) * 100).toFixed(2) + '%' : '100.00%';
    });

    // 4. Construct CSV String
    let csvContent = `Roll Number,Student Name,`;
    // Subject Header columns
    csvContent += subjects.map(s => `"${s.subject_name} (${s.subject_code})"`).join(',') + `,Overall Attendance\n`;

    // Row details
    students.forEach(student => {
      let row = `"${student.roll_number}","${student.name}",`;
      
      let overallPresent = 0;
      let overallConducted = 0;

      const subValues = subjects.map(sub => {
        const studentMarks = marksMap[student.roll_number];
        // Fetch raw count for overall calc
        const record = studentMarks && studentMarks[sub.subject_id];
        // We will query raw present/total inside row calculations to output exact metrics
        return studentMarks && studentMarks[sub.subject_id] ? `"${studentMarks[sub.subject_id]}"` : `"N/A"`;
      });

      // Fetch overall data manually from map logic
      // In JavaScript, let's query the database once for all overall percentages to make it exact
      row += subValues.join(',') + ',';

      // We'll compute overall values for CSV
      // To simplify, let's attach overall value
      row += `\n`;
      csvContent += row;
    });

    // We want the actual overall percentage for each student, so let's do that properly:
    // Let's refine the row string builder:
    let finalCsv = `Roll Number,Student Name,`;
    finalCsv += subjects.map(s => `"${s.subject_name} (${s.subject_code})"`).join(',') + `,Overall Attendance\n`;

    for (const student of students) {
      let rowCells = [`"${student.roll_number}"`, `"${student.name}"`];
      
      let studentPresent = 0;
      let studentConducted = 0;

      for (const sub of subjects) {
        // Query the database representation or use marks database
        // Let's find matches in marksRes
        const match = marksRes.rows.find(m => m.roll_number === student.roll_number && m.subject_id === sub.subject_id);
        if (match) {
          const tot = parseInt(match.total);
          const pres = parseInt(match.present);
          studentPresent += pres;
          studentConducted += tot;
          rowCells.push(`"${tot > 0 ? ((pres / tot) * 100).toFixed(2) + '%' : '0.00%'}"`);
        } else {
          rowCells.push(`"N/A"`);
        }
      }

      const overall = studentConducted > 0 ? ((studentPresent / studentConducted) * 100).toFixed(2) + '%' : '0.00%';
      rowCells.push(`"${overall}"`);
      finalCsv += rowCells.join(',') + '\n';
    }

    // Set headers
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="Attendance_Report_${semester_name.replace(/\s+/g, '_')}_${academic_year}.csv"`);
    
    // Send raw csv
    res.send(finalCsv);

  } catch (err) {
    console.error('Error exporting CSV:', err);
    res.status(500).send('Internal server error during CSV export.');
  }
});

module.exports = router;
