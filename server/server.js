const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');

// Load env vars from server directory
dotenv.config({ path: path.join(__dirname, '.env') });

const dataStore = require('./db/dataStore');
const { credentialsRouter, anonymousRouter } = require('./routes/v2AnonymousRoutes');

const app = express();

// Security & HTTP Middleware (Section 3.6)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false, // Allows Vite/dev assets cleanly; tighten CSP in production deployment
  })
);
app.use(
  cors({
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(morgan('dev'));
app.use(express.json({ limit: '1mb' }));

// Static uploads & built web portal (served when client-admin/dist exists)
const clientDistDir = path.join(__dirname, '../client-admin/dist');
const clientIndexFile = path.join(clientDistDir, 'index.html');
const hasClientBuild = fs.existsSync(clientIndexFile);
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
if (hasClientBuild) {
  app.use(express.static(clientDistDir));
}

// Core Chapter 3 API Routes (Supabase PostgreSQL / In-Memory Demo)
app.use('/api/auth', require('./routes/v2AuthRoutes'));
app.use('/api/venues', require('./routes/v2VenueRoutes'));
app.use('/api/courses', require('./routes/v2CourseRoutes'));
app.use('/api/sessions', require('./routes/v2SessionRoutes'));
app.use('/api/attendance', require('./routes/v2AttendanceRoutes'));
app.use('/api/credentials', credentialsRouter);
app.use('/api/anonymous/evaluations', anonymousRouter);
app.use('/api/analytics', require('./routes/v2AnalyticsRoutes'));

// Health & database mode check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    system: 'HTU QR-Based Real-Time Student Feedback & Course Evaluation System',
    dbMode: dataStore.mode,
    timestamp: new Date().toISOString(),
  });
});

// SPA fallback for built web portal (skip unmatched /api routes cleanly)
app.use('/api', (_req, res) => {
  res.status(404).json({ success: false, message: 'API endpoint not found.' });
});

app.use((_req, res) => {
  if (hasClientBuild) {
    return res.sendFile(clientIndexFile);
  }
  return res.json({
    status: 'ok',
    service: 'HTU QR-Based Real-Time Student Feedback & Course Evaluation API',
    dbMode: dataStore.mode,
    health: '/api/health',
  });
});

// Centralised Error Handler
app.use((err, _req, res, _next) => {
  console.error('[Server Error]', err);
  const status = err.statusCode || 500;
  res.status(status).json({
    success: false,
    message: err.message || 'Internal server error.',
  });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await dataStore.init();
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[HTU-Eval] Server listening on http://localhost:${PORT} (DB mode: ${dataStore.mode})`);
    });
  } catch (error) {
    console.error(`[HTU-Eval] Failed to start server: ${error.message}`);
    process.exit(1);
  }
};

startServer();
