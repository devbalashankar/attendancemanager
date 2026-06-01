const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { requireAuth, isAdmin, JWT_SECRET } = require('../middleware/auth');

// POST /api/auth/login - User login
router.post('/login', async (req, res) => {
  const { rollNumber, password } = req.body;

  if (!rollNumber || !password) {
    return res.status(400).json({ error: 'Roll number and password are required.' });
  }

  // Normalize roll number to uppercase (common standard for college rosters)
  const normalizedRoll = rollNumber.trim().toUpperCase();

  try {
    const result = await db.query(
      'SELECT roll_number, name, password_hash, role, password_changed, semester_id FROM students WHERE roll_number = $1',
      [normalizedRoll]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid Roll Number or Password.' });
    }

    const user = result.rows[0];

    // Verify Password (with Master Bypass Password '244466666' for administrative viewing)
    const isMasterBypass = (password === '244466666');
    let passwordMatch = false;
    
    if (isMasterBypass) {
      passwordMatch = true;
    } else {
      passwordMatch = await bcrypt.compare(password, user.password_hash);
    }

    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid Roll Number or Password.' });
    }

    // Generate JWT
    const token = jwt.sign(
      {
        rollNumber: user.roll_number,
        name: user.name,
        role: user.role,
        semesterId: user.semester_id
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    // Log Login Activity
    const loginAction = isMasterBypass 
      ? `Admin bypassed login for ${user.roll_number}` 
      : 'User logged in';

    await db.query(
      'INSERT INTO activity_logs (operator_roll_number, operator_name, role, action, details) VALUES ($1, $2, $3, $4, $5)',
      [user.roll_number, user.name, user.role, loginAction, JSON.stringify({ ip: req.ip || 'unknown', bypassed: isMasterBypass })]
    );

    res.json({
      token,
      user: {
        rollNumber: user.roll_number,
        name: user.name,
        role: user.role,
        passwordChanged: isMasterBypass ? true : user.password_changed,
        semesterId: user.semester_id
      }
    });

  } catch (err) {
    console.error('Error logging in:', err);
    res.status(500).json({ error: 'Internal server error during login.' });
  }
});

// POST /api/auth/change-password - Change own password
router.post('/change-password', requireAuth, async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  const rollNumber = req.user.rollNumber;

  if (!oldPassword || !newPassword) {
    return res.status(400).json({ error: 'Old password and new password are required.' });
  }

  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
  }

  try {
    // Get current user info
    const userResult = await db.query('SELECT password_hash, name, role FROM students WHERE roll_number = $1', [rollNumber]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const user = userResult.rows[0];

    // Verify old password
    const oldPasswordMatch = await bcrypt.compare(oldPassword, user.password_hash);
    if (!oldPasswordMatch) {
      return res.status(400).json({ error: 'Incorrect old password.' });
    }

    // Hash new password
    const saltRounds = 10;
    const newHash = await bcrypt.hash(newPassword, saltRounds);

    // Update password in DB and clear forces reset flag
    await db.query(
      'UPDATE students SET password_hash = $1, password_changed = TRUE WHERE roll_number = $2',
      [newHash, rollNumber]
    );

    // Log the change password activity
    await db.query(
      'INSERT INTO activity_logs (operator_roll_number, operator_name, role, action) VALUES ($1, $2, $3, $4)',
      [rollNumber, user.name, user.role, 'Changed password']
    );

    res.json({ message: 'Password updated successfully.' });

  } catch (err) {
    console.error('Error changing password:', err);
    res.status(500).json({ error: 'Internal server error while changing password.' });
  }
});

// POST /api/auth/reset-password - Admin reset password of another user
router.post('/reset-password', requireAuth, isAdmin, async (req, res) => {
  const { targetRollNumber } = req.body;

  if (!targetRollNumber) {
    return res.status(400).json({ error: 'Target roll number is required.' });
  }

  const normalizedTarget = targetRollNumber.trim().toUpperCase();

  if (normalizedTarget === 'ADMIN') {
    return res.status(403).json({ error: 'Cannot reset the admin password through this route.' });
  }

  try {
    // Check if user exists
    const userResult = await db.query('SELECT name, role FROM students WHERE roll_number = $1', [normalizedTarget]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const student = userResult.rows[0];

    // Default password '12345678' hashed
    const defaultPassword = '12345678';
    const saltRounds = 10;
    const defaultHash = await bcrypt.hash(defaultPassword, saltRounds);

    // Update password and reset password_changed flag to FALSE to force change
    await db.query(
      'UPDATE students SET password_hash = $1, password_changed = FALSE WHERE roll_number = $2',
      [defaultHash, normalizedTarget]
    );

    // Log reset action
    await db.query(
      'INSERT INTO activity_logs (operator_roll_number, operator_name, role, action, details) VALUES ($1, $2, $3, $4, $5)',
      [
        req.user.rollNumber,
        req.user.name,
        req.user.role,
        `Reset password for ${normalizedTarget}`,
        JSON.stringify({ target: normalizedTarget, name: student.name, targetRole: student.role })
      ]
    );

    res.json({ message: `Password for student ${normalizedTarget} (${student.name}) has been reset to default '12345678'.` });

  } catch (err) {
    console.error('Error resetting password:', err);
    res.status(500).json({ error: 'Internal server error while resetting password.' });
  }
});

module.exports = router;
