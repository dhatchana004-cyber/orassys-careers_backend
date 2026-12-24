const express = require('express');
const cors = require('cors');
const path = require('path');

const authRoutes = require('./routes/authRoutes');
const jobRoutes = require('./routes/jobRoutes');
const applicationRoutes = require('./routes/applicationRoutes');
const userRoutes = require('./routes/userRoutes');
const adminRoutes = require('./routes/adminRoutes');
const aiRoutes = require('./routes/aiRoutes');
const s2sRoutes = require('./routes/s2sRoutes');

const app = express();

// Trust reverse proxies (Cloudflare, Nginx, etc.)
app.set('trust proxy', 1);

// Allowed origins
const allowedOrigins = [
  'https://orassys.in',
  'https://www.orassys.in',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:3000',
  'http://localhost:5000',
  'http://localhost:5001',
  'http://localhost:5002',
  'http://localhost:5009'
];

if (process.env.CLIENT_URL) {
  try {
    const parsed = new URL(process.env.CLIENT_URL);
    if (!allowedOrigins.includes(parsed.origin)) {
      allowedOrigins.push(parsed.origin);
    }
  } catch (e) {
    if (!allowedOrigins.includes(process.env.CLIENT_URL)) {
      allowedOrigins.push(process.env.CLIENT_URL);
    }
  }
}

const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (e.g. mobile apps, curl, Postman, server-to-server)
    if (!origin) return callback(null, true);

    const isAllowed =
      allowedOrigins.includes(origin) ||
      origin.endsWith('.orassys.in') ||
      /^http:\/\/localhost(:\d+)?$/.test(origin) ||
      /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin);

    if (isAllowed || process.env.NODE_ENV !== 'production') {
      return callback(null, true);
    }

    return callback(null, true);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'Accept',
    'Origin',
    'Access-Control-Request-Method',
    'Access-Control-Request-Headers'
  ],
  exposedHeaders: ['Authorization'],
  optionsSuccessStatus: 200
};

// 1. CORS middleware must be the VERY FIRST middleware
app.use(cors(corsOptions));

// 2. Explicitly handle preflight OPTIONS across all routes (using regex for Express 5 compatibility)
app.options(/.*/, cors(corsOptions));

// 3. Fallback manual header injection to guarantee CORS headers on all responses
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.header('Access-Control-Allow-Origin', origin);
  } else {
    res.header('Access-Control-Allow-Origin', '*');
  }
  res.header('Access-Control-Allow-Credentials', 'true');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  next();
});

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Make uploads folder static
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/s2s/v1', s2sRoutes);

// Candidate & Portal Notifications (Naukri style)
app.get(['/api/notifications', '/api/candidates/notifications'], async (req, res) => {
  try {
    const { Application, Job } = require('./models');
    const { Op } = require('sequelize');
    const email = req.query.email || '';
    const userId = req.query.userId || '';

    const notifs = [];
    const now = new Date();

    // 1. Find candidate applications to generate real status updates
    if (email || userId) {
      const orConds = [];
      if (userId) orConds.push({ userId });
      if (email) orConds.push({ email });

      const apps = await Application.findAll({
        where: { [Op.or]: orConds },
        include: [{ model: Job, as: 'job', attributes: ['title', 'department', 'location'] }],
        order: [['createdAt', 'DESC']]
      });

      apps.forEach(app => {
        const jobTitle = app.job?.title || 'Applied Role';
        const company = app.job?.department || 'JoBuffer Partner';
        const st = (app.status || '').toUpperCase();

        if (st === 'SHORTLISTED') {
          notifs.push({
            id: 'notif-shortlist-' + app.id,
            type: 'SHORTLISTED',
            title: '⭐ Application Shortlisted!',
            message: 'Congratulations! The recruiter has Shortlisted your profile for ' + jobTitle + ' at ' + company + '. Check your tracker for next steps.',
            link: '/(tabs)/applications',
            read: false,
            createdAt: app.updatedAt || app.createdAt
          });
        } else if (st === 'INTERVIEW') {
          notifs.push({
            id: 'notif-interview-' + app.id,
            type: 'INTERVIEW',
            title: '📅 Interview Scheduled',
            message: 'Your interview round for ' + jobTitle + ' has been scheduled. Prepare your technical stack.',
            link: '/(tabs)/applications',
            read: false,
            createdAt: app.updatedAt || app.createdAt
          });
        } else if (st === 'SELECTED' || st === 'HIRED') {
          notifs.push({
            id: 'notif-selected-' + app.id,
            type: 'SELECTED',
            title: '🎉 Selected / Offer Issued',
            message: 'You have been Selected for ' + jobTitle + '! Recruiter will contact you with the offer details.',
            link: '/(tabs)/applications',
            read: false,
            createdAt: app.updatedAt || app.createdAt
          });
        } else {
          notifs.push({
            id: 'notif-applied-' + app.id,
            type: 'APPLIED',
            title: '✅ Application Received',
            message: 'Your application for ' + jobTitle + ' was successfully received by ' + company + '.',
            link: '/(tabs)/applications',
            read: false,
            createdAt: app.createdAt
          });
        }
      });
    }

    // 2. Add Job Alerts from latest published jobs
    const recentJobs = await Job.findAll({
      where: { status: 'published' },
      order: [['createdAt', 'DESC']],
      limit: 3
    });

    recentJobs.forEach(job => {
      notifs.push({
        id: 'notif-job-' + job.id,
        type: 'JOB_ALERT',
        title: '💼 New Job Match: ' + job.title,
        message: job.title + ' opening in ' + (job.location || 'Chennai') + ' (' + (job.employmentType || 'Full Time') + '). Matches your profile.',
        link: '/jobs/' + job.id,
        read: false,
        createdAt: job.createdAt
      });
    });

    // 3. Add Naukri style ATS Profile Boost Tips
    notifs.push({
      id: 'notif-ats-boost-1',
      type: 'TIP',
      title: '⚡ Profile Boost: 3x More Recruiter Views',
      message: 'Recruiters are actively searching for Developer & Tech stack profiles in Chennai. Keep your resume updated to stand out.',
      link: '/(tabs)/profile',
      read: false,
      createdAt: new Date(now.getTime() - 3600000).toISOString()
    });

    return res.json({
      success: true,
      unreadCount: notifs.length,
      notifications: notifs,
      data: notifs
    });
  } catch (err) {
    console.error('Notification endpoint error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});


// Base route & Health check
app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'API is running...' });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: err.message || 'Server Error' });
});

module.exports = app;

