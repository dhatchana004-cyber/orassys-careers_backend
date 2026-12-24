const { User, Job, Application } = require('../models');
const { sendOfferLetterEmail } = require('../utils/mailer');

// --- JOB MANAGEMENT ---

exports.createJob = async (req, res) => {
  try {
    req.body.createdBy = req.user.id;
    if (req.body.location === undefined || req.body.location === null) {
      req.body.location = '';
    }
    if (!req.body.experience) {
      req.body.experience = '0-1 Years';
    }
    if (!req.body.status) {
      req.body.status = 'published';
    }
    const job = await Job.create(req.body);
    res.status(201).json({ success: true, data: job });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getJobs = async (req, res) => {
  try {
    const jobs = await Job.findAll({ order: [['createdAt', 'DESC']] });
    res.status(200).json({ success: true, count: jobs.length, data: jobs });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getJob = async (req, res) => {
  try {
    const job = await Job.findByPk(req.params.id);
    if (!job) return res.status(404).json({ success: false, message: 'Job not found' });
    res.status(200).json({ success: true, data: job });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateJob = async (req, res) => {
  try {
    const job = await Job.findByPk(req.params.id);
    if (!job) return res.status(404).json({ success: false, message: 'Job not found' });
    if (req.body.location === null) req.body.location = '';
    if (req.body.experience === null) req.body.experience = '0-1 Years';
    await job.update(req.body);
    res.status(200).json({ success: true, data: job });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteJob = async (req, res) => {
  try {
    const job = await Job.findByPk(req.params.id);
    if (!job) return res.status(404).json({ success: false, message: 'Job not found' });
    
    // Also delete associated applications
    await Application.destroy({ where: { jobId: req.params.id } });
    await job.destroy();
    
    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateJobStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!['draft', 'published', 'closed'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }
    const job = await Job.findByPk(req.params.id);
    if (!job) return res.status(404).json({ success: false, message: 'Job not found' });
    await job.update({ status });
    res.status(200).json({ success: true, data: job });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// --- USER MANAGEMENT ---

exports.getUsers = async (req, res) => {
  try {
    const users = await User.findAll({ 
      where: { role: 'user' },
      attributes: { exclude: ['password'] },
      order: [['createdAt', 'DESC']]
    });
    res.status(200).json({ success: true, count: users.length, data: users });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getUser = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, {
      attributes: { exclude: ['password'] }
    });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.status(200).json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateUserStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!['active', 'inactive'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }
    const user = await User.findByPk(req.params.id, {
      attributes: { exclude: ['password'] }
    });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    await user.update({ status });
    res.status(200).json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    await Application.destroy({ where: { userId: req.params.id } });
    await user.destroy();
    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// --- APPLICATION MANAGEMENT ---

exports.getApplications = async (req, res) => {
  try {
    const applications = await Application.findAll({
      include: [
        { model: Job, as: 'job', attributes: ['title', 'department', 'requiredSkills', 'location'] },
        { model: User, as: 'user', attributes: ['name', 'email', 'phone'] }
      ],
      order: [['createdAt', 'DESC']]
    });
    res.status(200).json({ success: true, count: applications.length, data: applications });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getApplication = async (req, res) => {
  try {
    const application = await Application.findByPk(req.params.id, {
      include: [
        { model: Job, as: 'job' },
        { model: User, as: 'user', attributes: ['name', 'email'] }
      ]
    });
    if (!application) return res.status(404).json({ success: false, message: 'Application not found' });
    res.status(200).json({ success: true, data: application });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateApplicationStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['Applied', 'Under Review', 'Shortlisted', 'Interview', 'Selected', 'Rejected'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }
    const application = await Application.findByPk(req.params.id);
    if (!application) return res.status(404).json({ success: false, message: 'Application not found' });
    await application.update({ status });
    res.status(200).json({ success: true, data: application });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteApplication = async (req, res) => {
  try {
    const application = await Application.findByPk(req.params.id);
    if (!application) return res.status(404).json({ success: false, message: 'Application not found' });
    
    if (application.resume) {
      const fs = require('fs');
      const path = require('path');
      const filePath = path.join(__dirname, '../../uploads', application.resume.split(/[\\/]/).pop());
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    if (application.offerLetter) {
      const fs = require('fs');
      const path = require('path');
      const offerPath = path.join(__dirname, '../../uploads', application.offerLetter.split(/[\\/]/).pop());
      if (fs.existsSync(offerPath)) {
        fs.unlinkSync(offerPath);
      }
    }

    await application.destroy();
    res.status(200).json({ success: true, message: 'Application deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Scan ATS score for a single application
// @route   POST /api/admin/applications/:id/scan-ats
// @access  Admin
exports.scanApplicationATS = async (req, res) => {
  try {
    const application = await Application.findByPk(req.params.id, {
      include: [{ model: Job, as: 'job' }]
    });

    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    if (!application.resume) {
      return res.status(400).json({ success: false, message: 'No resume associated with this application' });
    }

    // Resolve resume file path
    const fs = require('fs');
    const path = require('path');
    let resumePath = application.resume;
    if (!fs.existsSync(resumePath)) {
      const fileName = resumePath.split(/[\\/]/).pop();
      resumePath = path.join(__dirname, '../../uploads', fileName);
    }

    if (!fs.existsSync(resumePath)) {
      return res.status(404).json({ success: false, message: 'Resume file not found on server' });
    }

    const { extractTextFromResume, calculateATSScore } = require('../services/atsService');
    const resumeText = await extractTextFromResume(resumePath);

    const atsResult = calculateATSScore({
      resumeText,
      candidate: application,
      job: application.job || {}
    });

    await application.update({
      atsScore: atsResult.totalScore,
      atsBreakdown: atsResult
    });

    res.status(200).json({
      success: true,
      message: 'ATS score evaluated successfully',
      data: application
    });
  } catch (error) {
    console.error('Error scanning ATS for application:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Batch scan ATS for multiple applications
// @route   POST /api/admin/applications/batch-scan-ats
// @access  Admin
exports.batchScanApplicationsATS = async (req, res) => {
  try {
    const { forceRescan = false, jobId = null } = req.body || {};
    const fs = require('fs');
    const path = require('path');
    const { extractTextFromResume, calculateATSScore } = require('../services/atsService');

    const whereClause = {};
    if (!forceRescan) {
      whereClause.atsScore = null;
    }
    if (jobId && jobId !== 'All') {
      whereClause.jobId = jobId;
    }

    const apps = await Application.findAll({
      where: whereClause,
      include: [{ model: Job, as: 'job' }]
    });

    let updatedCount = 0;
    for (const app of apps) {
      try {
        if (!app.resume) continue;
        let resumePath = app.resume;
        if (!fs.existsSync(resumePath)) {
          const fileName = resumePath.split(/[\\/]/).pop();
          resumePath = path.join(__dirname, '../../uploads', fileName);
        }
        if (!fs.existsSync(resumePath)) continue;

        const resumeText = await extractTextFromResume(resumePath);
        const atsResult = calculateATSScore({
          resumeText,
          candidate: app,
          job: app.job || {}
        });

        await app.update({
          atsScore: atsResult.totalScore,
          atsBreakdown: atsResult
        });
        updatedCount++;
      } catch (err) {
        console.error(`Failed to scan ATS for app ${app.id}:`, err.message);
      }
    }

    res.status(200).json({
      success: true,
      message: `Successfully evaluated ATS for ${updatedCount} applications`,
      updatedCount
    });
  } catch (error) {
    console.error('Error batch scanning ATS:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Upload and send Offer Letter to candidate
// @route   POST /api/admin/applications/:id/offer-letter
// @access  Admin
exports.uploadOfferLetter = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload an offer letter file (PDF, DOC, DOCX)' });
    }

    const application = await Application.findByPk(req.params.id, {
      include: [{ model: Job, as: 'job' }]
    });

    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    // Remove previous offer letter file if replacing
    if (application.offerLetter) {
      const fs = require('fs');
      const path = require('path');
      const prevPath = path.join(__dirname, '../../uploads', application.offerLetter.split(/[\\/]/).pop());
      if (fs.existsSync(prevPath)) {
        fs.unlinkSync(prevPath);
      }
    }

    const markSelected = req.body?.markSelected !== 'false';
    const updates = {
      offerLetter: req.file.path,
      offerLetterSentAt: new Date(),
    };
    if (markSelected) {
      updates.status = 'Selected';
    }

    await application.update(updates);

    try {
      await sendOfferLetterEmail({
        applicantName: application.fullName,
        applicantEmail: application.email,
        roleTitle: application.job?.title || 'Selected Role',
        offerAttachment: {
          filename: req.file.originalname,
          path: req.file.path,
        },
      });
    } catch (emailErr) {
      console.error('Offer letter email error:', emailErr.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Offer letter uploaded and sent to candidate',
      data: application,
    });
  } catch (error) {
    console.error('Error uploading offer letter:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// --- DASHBOARD ---

exports.getDashboardStats = async (req, res) => {
  try {
    const totalUsers = await User.count({ where: { role: 'user' } });
    const totalJobs = await Job.count();
    const activeJobs = await Job.count({ where: { status: 'published' } });
    const totalApplications = await Application.count();
    
    const pendingApplications = await Application.count({ where: { status: 'Applied' } });
    const shortlistedApplications = await Application.count({ where: { status: 'Shortlisted' } });
    const selectedApplications = await Application.count({ where: { status: 'Selected' } });
    const rejectedApplications = await Application.count({ where: { status: 'Rejected' } });

    res.status(200).json({
      success: true,
      data: {
        totalUsers,
        totalJobs,
        activeJobs,
        totalApplications,
        pendingApplications,
        shortlistedApplications,
        selectedApplications,
        rejectedApplications
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
