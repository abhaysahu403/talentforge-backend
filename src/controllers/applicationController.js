const { body } = require('express-validator');
const { pool } = require('../config/database');
const { successResponse, errorResponse, paginatedResponse } = require('../utils/response');

const applicationValidators = [
  body('job_id').isInt().withMessage('Valid job ID required'),
  body('candidate_name').trim().notEmpty().withMessage('Candidate name is required'),
  body('candidate_email').trim().isEmail().withMessage('Valid email required').normalizeEmail(),
  body('candidate_phone').optional().isMobilePhone().withMessage('Valid phone required'),
];

const getApplications = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, job_id, status, search } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const offset = (pageNum - 1) * limitNum;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (job_id) { whereClause += ' AND a.job_id = ?'; params.push(parseInt(job_id)); }
    if (status) { whereClause += ' AND a.status = ?'; params.push(status); }
    if (search) {
      whereClause += ' AND (a.candidate_name LIKE ? OR a.candidate_email LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s);
    }

    const [countResult] = await pool.execute(
      `SELECT COUNT(*) as total FROM applications a ${whereClause}`, params
    );

    const [applications] = await pool.execute(
      `SELECT a.*, j.title as job_title, j.department_id,
              d.name as department_name
       FROM applications a
       LEFT JOIN jobs j ON a.job_id = j.id
       LEFT JOIN departments d ON j.department_id = d.id
       ${whereClause}
       ORDER BY a.applied_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    return paginatedResponse(res, applications, countResult[0].total, pageNum, limitNum);
  } catch (error) {
    next(error);
  }
};

const createApplication = async (req, res, next) => {
  try {
    const {
      job_id, candidate_name, candidate_email, candidate_phone,
      cover_letter, experience_years, current_company, linkedin_url, portfolio_url
    } = req.body;

    const [job] = await pool.execute('SELECT id, status FROM jobs WHERE id = ?', [job_id]);
    if (job.length === 0) return errorResponse(res, 'Job not found', 404);
    if (job[0].status !== 'open') return errorResponse(res, 'Job is not accepting applications', 400);

    const [dup] = await pool.execute(
      'SELECT id FROM applications WHERE job_id = ? AND candidate_email = ?',
      [job_id, candidate_email]
    );
    if (dup.length > 0) return errorResponse(res, 'You have already applied for this job', 409);

    let resume_url = null;
    if (req.file) {
      resume_url = `/uploads/resumes/${req.file.filename}`;
    }

    const [result] = await pool.execute(
      `INSERT INTO applications (job_id, candidate_name, candidate_email, candidate_phone, cover_letter, resume_url, experience_years, current_company, linkedin_url, portfolio_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [job_id, candidate_name, candidate_email, candidate_phone || null, cover_letter || null, resume_url, experience_years || null, current_company || null, linkedin_url || null, portfolio_url || null]
    );

    const [created] = await pool.execute('SELECT * FROM applications WHERE id = ?', [result.insertId]);
    return successResponse(res, created[0], 'Application submitted successfully', 201);
  } catch (error) {
    next(error);
  }
};

const updateApplication = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, notes, interview_date } = req.body;

    const [existing] = await pool.execute('SELECT id FROM applications WHERE id = ?', [id]);
    if (existing.length === 0) return errorResponse(res, 'Application not found', 404);

    const validStatuses = ['pending', 'reviewing', 'shortlisted', 'interview_scheduled', 'rejected', 'hired'];
    if (status && !validStatuses.includes(status)) {
      return errorResponse(res, 'Invalid status', 400);
    }

    await pool.execute(
      `UPDATE applications SET status=COALESCE(?, status), notes=COALESCE(?, notes), interview_date=COALESCE(?, interview_date), reviewed_by=?, updated_at=NOW() WHERE id=?`,
      [status || null, notes || null, interview_date || null, req.user.id, id]
    );

    const [updated] = await pool.execute('SELECT * FROM applications WHERE id = ?', [id]);
    return successResponse(res, updated[0], 'Application updated successfully');
  } catch (error) {
    next(error);
  }
};

module.exports = { getApplications, createApplication, updateApplication, applicationValidators };
