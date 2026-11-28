const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/authRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const complaintRoutes = require('./routes/complaintRoutes');
const adminRoutes = require('./routes/adminRoutes');
const workerRoutes = require('./routes/workerRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const locationRoutes = require('./routes/locationRoutes');
const { UPLOAD_DIR } = require('./middleware/uploadMiddleware');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

// Security headers configured to allow CDN scripts/styles and OpenStreetMap tiles
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://cdn.jsdelivr.net',
          'https://unpkg.com',
          'https://cdnjs.cloudflare.com'
        ],
        styleSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://cdn.jsdelivr.net',
          'https://unpkg.com',
          'https://cdnjs.cloudflare.com',
          'https://fonts.googleapis.com'
        ],
        fontSrc: [
          "'self'",
          'https://cdnjs.cloudflare.com',
          'https://fonts.gstatic.com',
          'data:'
        ],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://tile.openstreetmap.org',
          'https://*.tile.openstreetmap.org',
          'https://tile.openstreetmap.fr',
          'https://*.tile.openstreetmap.fr',
          'https://tile.openstreetmap.de',
          'https://server.arcgisonline.com',
          'https://res.cloudinary.com',
          'https://unpkg.com',
          'https://cdn.jsdelivr.net'
        ],
        connectSrc: [
          "'self'",
          'ws:',
          'wss:',
          'https://nominatim.openstreetmap.org',
          'https://cdn.jsdelivr.net',
          'https://unpkg.com'
        ]
      }
    },
    referrerPolicy: { policy: 'origin' },
    crossOriginEmbedderPolicy: false
  })
);

const allowedOrigin = process.env.CLIENT_URL || '*';
app.use(
  cors({
    origin: allowedOrigin === '*' ? true : allowedOrigin.split(',').map((o) => o.trim()),
    credentials: true
  })
);

// General API rate limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api', apiLimiter);

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Static assets & uploaded files
app.use('/uploads', express.static(UPLOAD_DIR));

const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');
app.use(
  express.static(FRONTEND_DIR, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html') || filePath.endsWith('.js')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      }
    }
  })
);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    service: 'CivicLens API',
    timestamp: new Date().toISOString()
  });
});

// REST API routes
app.use('/api/auth', authRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/worker', workerRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/location', locationRoutes);

// API 404 handler
app.use('/api', notFound);

// Frontend clean routes & 404 page
app.get('*', (req, res) => {
  const cleanPath = req.path.replace(/^\/+/, '');
  if (cleanPath) {
    const candidate = path.join(FRONTEND_DIR, cleanPath.endsWith('.html') ? cleanPath : `${cleanPath}.html`);
    if (candidate.startsWith(FRONTEND_DIR) && fs.existsSync(candidate)) {
      return res.sendFile(candidate);
    }
  }
  return res.status(404).sendFile(path.join(FRONTEND_DIR, '404.html'));
});

app.use(errorHandler);

module.exports = app;
