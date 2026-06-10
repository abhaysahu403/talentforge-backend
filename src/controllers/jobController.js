const { body } = require('express-validator');
const { pool } = require('../config/database');
const { successResponse, errorResponse, paginatedResponse } = require('../utils/response');

const jobValidators = [
  body('title').trim().notEmpty().withMessage('Job title is required'),
  body('department_id').isInt().withMessage('Valid department ID required'),
  body('description').trim().notEmpty().withMessage('Description is required'),
  body('requirements').trim().notEmpty().withMessage('Requirements are required'),
  body('employment_type').isIn(['full_time', 'part_time', 'contract', 'internship']).withMessage('Invalid employment type'),
  body('status').optional().isIn(['open', 'closed', 'draft']).withMessage('Invalid status'),
  body('salary_min').optional().isFloat({ min: 0 }).withMessage('Valid salary min required'),
  body('salary_max').optional().isFloat({ min: 0 }).withMessage('Valid salary max required'),
];

const getJobs = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search = '', status, department_id } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const offset = (pageNum - 1) * limitNum;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (search) {
      whereClause += ' AND (j.title LIKE ? OR j.description LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s);
    }
    if (status) { whereClause += ' AND j.status = ?'; params.push(status); }
    if (department_id) { whereClause += ' AND j.department_id = ?'; params.push(parseInt(department_id, 10)); }

    const [countResult] = await pool.execute(`SELECT COUNT(*) as total FROM jobs j ${whereClause}`, params);
    const total = countResult[0].total;

    const [jobs] = await pool.execute(
      `SELECT j.*, d.name as department_name,
              (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) as application_count
       FROM jobs j
       LEFT JOIN departments d ON j.department_id = d.id
       ${whereClause}
       ORDER BY j.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    return paginatedResponse(res, jobs, total, pageNum, limitNum);
  } catch (error) {
    next(error);
  }
};

const getJob = async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT j.*, d.name as department_name,
              (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) as application_count
       FROM jobs j LEFT JOIN departments d ON j.department_id = d.id
       WHERE j.id = ?`,
      [req.params.id]
    );
    if (rows.length === 0) return errorResponse(res, 'Job not found', 404);
    return successResponse(res, rows[0]);
  } catch (error) {
    next(error);
  }
};

const createJob = async (req, res, next) => {
  try {
    const {
      title, department_id, description, requirements, employment_type,
      location, salary_min, salary_max, status = 'open', closing_date, benefits
    } = req.body;

    const [result] = await pool.execute(
      `INSERT INTO jobs (title, department_id, description, requirements, employment_type, location, salary_min, salary_max, status, closing_date, benefits, posted_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [title, department_id, description, requirements, employment_type, location || null, salary_min || null, salary_max || null, status, closing_date || null, benefits || null, req.user.id]
    );

    const [created] = await pool.execute('SELECT * FROM jobs WHERE id = ?', [result.insertId]);
    return successResponse(res, created[0], 'Job created successfully', 201);
  } catch (error) {
    next(error);
  }
};

const updateJob = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [existing] = await pool.execute('SELECT id FROM jobs WHERE id = ?', [id]);
    if (existing.length === 0) return errorResponse(res, 'Job not found', 404);

    const {
      title, department_id, description, requirements, employment_type,
      location, salary_min, salary_max, status, closing_date, benefits
    } = req.body;

    await pool.execute(
      `UPDATE jobs SET title=?, department_id=?, description=?, requirements=?, employment_type=?, location=?, salary_min=?, salary_max=?, status=?, closing_date=?, benefits=?, updated_at=NOW() WHERE id=?`,
      [title, department_id, description, requirements, employment_type, location || null, salary_min || null, salary_max || null, status, closing_date || null, benefits || null, id]
    );

    const [updated] = await pool.execute('SELECT * FROM jobs WHERE id = ?', [id]);
    return successResponse(res, updated[0], 'Job updated successfully');
  } catch (error) {
    next(error);
  }
};

const deleteJob = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [existing] = await pool.execute('SELECT id FROM jobs WHERE id = ?', [id]);
    if (existing.length === 0) return errorResponse(res, 'Job not found', 404);
    await pool.execute('DELETE FROM jobs WHERE id = ?', [id]);
    return successResponse(res, null, 'Job deleted successfully');
  } catch (error) {
    next(error);
  }
};

module.exports = { getJobs, getJob, createJob, updateJob, deleteJob, jobValidators };
