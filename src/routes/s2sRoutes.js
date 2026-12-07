const express = require('express');
const {
  s2sMethodGuard,
  s2sAuditLogger,
  s2sRateLimiter,
  authenticateS2S,
  requireS2SScope,
} = require('../middleware/s2sAuth');
const {
  getJobs,
  getJobById,
  getCandidates,
  getCandidateById,
  getApplications,
  getApplicationById,
  getDashboardStats,
} = require('../controllers/s2sController');

const router = express.Router();

// Audit logging, strict GET-only guard, rate limiting, and dedicated S2S API-key auth
router.use(s2sAuditLogger);
router.use(s2sMethodGuard);
router.use(s2sRateLimiter);
router.use(authenticateS2S);

// Read-only S2S endpoints with granular scopes
router.get('/jobs', requireS2SScope('read:jobs'), getJobs);
router.get('/jobs/:id', requireS2SScope('read:jobs'), getJobById);

router.get('/candidates', requireS2SScope('read:candidates'), getCandidates);
router.get('/candidates/:id', requireS2SScope('read:candidates'), getCandidateById);

router.get('/applications', requireS2SScope('read:applications'), getApplications);
router.get('/applications/:id', requireS2SScope('read:applications'), getApplicationById);

router.get('/dashboard/stats', requireS2SScope('read:dashboard'), getDashboardStats);

module.exports = router;
