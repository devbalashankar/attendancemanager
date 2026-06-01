const jwt = require('jsonwebtoken');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-super-secret-key-change-in-production';

// Verify JWT and populate req.user
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { rollNumber, name, role, semesterId }
    next();
  } catch (ex) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

// Restrict access to specific roles
function requireRole(allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }
    
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Access forbidden. Insufficient permissions.' });
    }
    
    next();
  };
}

// Role-specific shortcut helpers
const isAdmin = requireRole(['Admin']);
const isCR = requireRole(['CR']);
const isCROrAdmin = requireRole(['Admin', 'CR']);
const isStudent = requireRole(['Student', 'CR', 'Admin']); // Any authenticated user

module.exports = {
  requireAuth,
  requireRole,
  isAdmin,
  isCR,
  isCROrAdmin,
  isStudent,
  JWT_SECRET
};
