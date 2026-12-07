const { Op } = require('sequelize');
const { User, Job, Application } = require('../models');

const JOB_PUBLIC_ATTRIBUTES = [
  'id',
  'title',
  'department',
  'location',
  'employmentType',
  'experience',
  'salaryRange',
  'vacancies',
  'badgeLabel',
  'description',
  'responsibilities',
  'requiredSkills',
  'qualifications',
  'benefits',
  'applicationDeadline',
  'status',
  'createdAt',
  'updatedAt',
];

const CANDIDATE_SAFE_ATTRIBUTES = [
  'id',
  'name',
  'email',
  'skills',
  'experience',
  'status',
  'createdAt',
  'updatedAt',
];

const APPLICATION_SAFE_ATTRIBUTES = [
  'id',
  'jobId',
  'userId',
  'fullName',
  'highestQualification',
  'totalExperience',
  'currentLocation',
  'noticePeriod',
  'availableToWorkInChennai',
  'expectedCTC',
  'keyTechStack',
  'portfolioLink',
  'status',
  'atsScore',
  'atsBreakdown',
  'createdAt',
  'updatedAt',
];

const parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 50));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
};

/**
 * GET /api/s2s/v1/jobs
 * Scope: read:jobs
 */
exports.getJobs = async (req, res) => {
  try {
    const where = {};
    const statusFilter = req.query.status || 'published';
    if (statusFilter !== 'all' && ['draft', 'published', 'closed'].includes(statusFilter)) {
      where.status = statusFilter;
    }

    if (req.query.department) where.department = req.query.department;
    if (req.query.location) where.location = req.query.location;
    if (req.query.employmentType) where.employmentType = req.query.employmentType;
    if (req.query.search) {
      where[Op.or] = [
        { title: { [Op.iLike]: `%${req.query.search}%` } },
        { description: { [Op.iLike]: `%${req.query.search}%` } },
      ];
    }

    const { page, limit, offset } = parsePagination(req.query);
    const { count, rows } = await Job.findAndCountAll({
      where,
      attributes: JOB_PUBLIC_ATTRIBUTES,
      limit,
      offset,
      order: [['createdAt', 'DESC']],
    });

    return res.status(200).json({
      success: true,
      page,
      limit,
      count: rows.length,
      total: count,
      data: rows,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch jobs.' });
  }
};

/**
 * GET /api/s2s/v1/jobs/:id
 * Scope: read:jobs
 */
exports.getJobById = async (req, res) => {
  try {
    const job = await Job.findByPk(req.params.id, {
      attributes: JOB_PUBLIC_ATTRIBUTES,
    });
    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found.' });
    }
    return res.status(200).json({ success: true, data: job });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch job.' });
  }
};

/**
 * GET /api/s2s/v1/candidates
 * Scope: read:candidates
 */
exports.getCandidates = async (req, res) => {
  try {
    const where = { role: 'user' };
    if (req.query.status && ['active', 'inactive'].includes(req.query.status)) {
      where.status = req.query.status;
    }
    if (req.query.search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${req.query.search}%` } },
        { email: { [Op.iLike]: `%${req.query.search}%` } },
      ];
    }

    const { page, limit, offset } = parsePagination(req.query);
    const { count, rows } = await User.findAndCountAll({
      where,
      attributes: CANDIDATE_SAFE_ATTRIBUTES,
      limit,
      offset,
      order: [['createdAt', 'DESC']],
    });

    return res.status(200).json({
      success: true,
      page,
      limit,
      count: rows.length,
      total: count,
      data: rows,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch candidates.' });
  }
};

/**
 * GET /api/s2s/v1/candidates/:id
 * Scope: read:candidates
 */
exports.getCandidateById = async (req, res) => {
  try {
    const candidate = await User.findOne({
      where: { id: req.params.id, role: 'user' },
      attributes: CANDIDATE_SAFE_ATTRIBUTES,
    });
    if (!candidate) {
      return res.status(404).json({ success: false, message: 'Candidate not found.' });
    }
    return res.status(200).json({ success: true, data: candidate });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch candidate.' });
  }
};

/**
 * GET /api/s2s/v1/applications
 * Scope: read:applications
 */
exports.getApplications = async (req, res) => {
  try {
    const where = {};
    if (req.query.jobId) where.jobId = req.query.jobId;
    if (req.query.status) where.status = req.query.status;
    if (req.query.minAtsScore) {
      const minScore = parseInt(req.query.minAtsScore, 10);
      if (!Number.isNaN(minScore)) {
        where.atsScore = { [Op.gte]: minScore };
      }
    }

    const { page, limit, offset } = parsePagination(req.query);
    const { count, rows } = await Application.findAndCountAll({
      where,
      attributes: APPLICATION_SAFE_ATTRIBUTES,
      include: [
        {
          model: Job,
          as: 'job',
          attributes: ['id', 'title', 'department', 'location', 'employmentType'],
        },
      ],
      limit,
      offset,
      order: [['createdAt', 'DESC']],
    });

    return res.status(200).json({
      success: true,
      page,
      limit,
      count: rows.length,
      total: count,
      data: rows,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch applications.' });
  }
};

/**
 * GET /api/s2s/v1/applications/:id
 * Scope: read:applications
 */
exports.getApplicationById = async (req, res) => {
  try {
    const application = await Application.findByPk(req.params.id, {
      attributes: APPLICATION_SAFE_ATTRIBUTES,
      include: [
        {
          model: Job,
          as: 'job',
          attributes: ['id', 'title', 'department', 'location', 'employmentType'],
        },
      ],
    });
    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }
    return res.status(200).json({ success: true, data: application });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch application.' });
  }
};

/**
 * GET /api/s2s/v1/dashboard/stats
 * Scope: read:dashboard
 */
exports.getDashboardStats = async (req, res) => {
  try {
    const [
      totalCandidates,
      totalJobs,
      activeJobs,
      totalApplications,
      appliedCount,
      underReviewCount,
      shortlistedCount,
      interviewCount,
      selectedCount,
      rejectedCount,
    ] = await Promise.all([
      User.count({ where: { role: 'user' } }),
      Job.count(),
      Job.count({ where: { status: 'published' } }),
      Application.count(),
      Application.count({ where: { status: 'Applied' } }),
      Application.count({ where: { status: 'Under Review' } }),
      Application.count({ where: { status: 'Shortlisted' } }),
      Application.count({ where: { status: 'Interview' } }),
      Application.count({ where: { status: 'Selected' } }),
      Application.count({ where: { status: 'Rejected' } }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        totalCandidates,
        totalJobs,
        activeJobs,
        totalApplications,
        applicationsByStatus: {
          applied: appliedCount,
          underReview: underReviewCount,
          shortlisted: shortlistedCount,
          interview: interviewCount,
          selected: selectedCount,
          rejected: rejectedCount,
        },
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch dashboard stats.' });
  }
};
