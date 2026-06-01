const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const db = require('./db');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve static files when running locally
// In Vercel, the `routes` config in `vercel.json` directs to public/ naturally, 
// but this ensures local execution works out of the box.
app.use(express.static(path.join(__dirname, '../public')));

// Mount API Routes
const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/students');
const subjectRoutes = require('./routes/subjects');
const attendanceRoutes = require('./routes/attendance');
const reportRoutes = require('./routes/reports');

app.use('/api/auth', authRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/reports', reportRoutes);

// GET /api/health - Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Attendance API is running' });
});

// POST /api/admin/initialize-db - One-click Database setup and seeding
// Reads db/schema.sql and db/seed.sql and executes them sequentially.
app.all('/api/admin/initialize-db', async (req, res) => {
  const secretKey = req.query.secret;
  
  // Basic protection: check secret or allow if DB has 0 students
  const INIT_SECRET = process.env.DB_INIT_SECRET || 'initialize';
  let shouldAllow = false;

  if (secretKey === INIT_SECRET) {
    shouldAllow = true;
  } else {
    try {
      // Test if students table has rows. If it errors (table doesn't exist) or has 0 rows, allow initialization
      const countRes = await db.query("SELECT COUNT(*) FROM students");
      if (parseInt(countRes.rows[0].count) === 0) {
        shouldAllow = true;
      }
    } catch (err) {
      // If table doesn't exist, count query will fail, meaning DB is empty, so we should allow
      shouldAllow = true;
    }
  }

  if (!shouldAllow) {
    return res.status(403).json({ 
      error: 'Database is already initialized. To re-initialize and reset all data, pass the secret key in the query: /api/admin/initialize-db?secret=YOUR_SECRET' 
    });
  }

  try {
    const schemaPath = path.join(__dirname, '../db/schema.sql');
    const seedPath = path.join(__dirname, '../db/seed.sql');
    
    if (!fs.existsSync(schemaPath) || !fs.existsSync(seedPath)) {
      return res.status(500).json({ error: 'Schema or Seed files are missing on the server.' });
    }

    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    const seedSql = fs.readFileSync(seedPath, 'utf8');

    // Run Schema in database
    console.log('Executing database schema...');
    await db.query(schemaSql);

    // Dynamic password hashing for seeding
    const bcrypt = require('bcryptjs');
    console.log('Hashing default credentials dynamically...');
    const adminHash = await bcrypt.hash('9247628606', 10);
    const studentHash = await bcrypt.hash('12345678', 10);

    const processedSeedSql = seedSql
      .replace(/__ADMIN_PASSWORD_HASH__/g, adminHash)
      .replace(/__STUDENT_PASSWORD_HASH__/g, studentHash);

    // Run Seed in database
    console.log('Executing seed data...');
    await db.query(processedSeedSql);

    res.json({ 
      success: true, 
      message: 'Database tables created and seeded successfully. Default Admin user created: ID "admin", password "admin12345". Please log in and change your password.' 
    });

  } catch (err) {
    console.error('Error initializing database:', err);
    res.status(500).json({ 
      error: 'Failed to initialize database.', 
      details: err.message 
    });
  }
});

// Fallback error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

// Start listening if run directly (local development)
const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server is running locally at http://localhost:${PORT}`);
  });
}

// Export for Vercel serverless environment
module.exports = app;
