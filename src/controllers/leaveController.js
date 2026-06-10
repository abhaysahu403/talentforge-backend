const { body } = require('express-validator');
const { pool } = require('../config/database');
const { successResponse, errorResponse, paginatedResponse } = require('../utils/response');

const leaveValidators = [
  body('employee_id').isInt().withMessage('Valid employee ID required'),
  body('leave_type').isIn(['annual', 'sick', 'maternity', 'paternity', 'unpaid', 'emergency']).withMessage('Invalid leave type'),
  body('start_date').isDate().withMessage('Valid start date required'),
  body('end_date').isDate().withMessage('Valid end date required'),
  body('reason').trim().notEmpty().withMessage('Reason is required'),
];

const getLeaveRequests = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, employee_id, status, leave_type } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const offset = (pageNum - 1) * limitNum;

    let whereClause = 'WHERE 1=1';
    const params = [];

    // Non-admin/hr can only see their own leaves
    if (req.user.role === 'employee') {
      const [emp] = await pool.execute('SELECT id FROM employees WHERE user_id = ?', [req.user.id]);
      if (emp.length > 0) {
        whereClause += ' AND lr.employee_id = ?';
        params.push(emp[0].id);
      }
    } else if (employee_id) {
      whereClause += ' AND lr.employee_id = ?';
      params.push(parseInt(employee_id));
    }

    if (status) { whereClause += ' AND lr.status = ?'; params.push(status); }
    if (leave_type) { whereClause += ' AND lr.leave_type = ?'; params.push(leave_type); }

    const [countResult] = await pool.execute(
      `SELECT COUNT(*) as total FROM leave_requests lr ${whereClause}`, params
    );

    const [leaves] = await pool.execute(
      `SELECT lr.*, CONCAT(e.first_name, ' ', e.last_name) as employee_name,
              e.employee_id as emp_id, d.name as department_name,
              DATEDIFF(lr.end_date, lr.start_date) + 1 as days_count
       FROM leave_requests lr
       LEFT JOIN employees e ON lr.employee_id = e.id
       LEFT JOIN departments d ON e.department_id = d.id
       ${whereClause}
       ORDER BY lr.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    return paginatedResponse(res, leaves, countResult[0].total, pageNum, limitNum);
  } catch (error) {
    next(error);
  }
};

const createLeaveRequest = async (req, res, next) => {
  try {
    const { employee_id, leave_type, start_date, end_date, reason } = req.body;

    const [emp] = await pool.execute('SELECT id FROM employees WHERE id = ?', [employee_id]);
    if (emp.length === 0) return errorResponse(res, 'Employee not found', 404);

    if (new Date(start_date) > new Date(end_date)) {
      return errorResponse(res, 'Start date must be before end date', 400);
    }

    const [overlap] = await pool.execute(
      `SELECT id FROM leave_requests
       WHERE employee_id = ? AND status NOT IN ('rejected', 'cancelled')
       AND ((start_date <= ? AND end_date >= ?) OR (start_date <= ? AND end_date >= ?) OR (start_date >= ? AND end_date <= ?))`,
      [employee_id, end_date, start_date, start_date, start_date, start_date, end_date]
    );
    if (overlap.length > 0) return errorResponse(res, 'Leave request overlaps with existing request', 409);

    const [result] = await pool.execute(
      'INSERT INTO leave_requests (employee_id, leave_type, start_date, end_date, reason) VALUES (?, ?, ?, ?, ?)',
      [employee_id, leave_type, start_date, end_date, reason]
    );

    const [created] = await pool.execute('SELECT * FROM leave_requests WHERE id = ?', [result.insertId]);
    return successResponse(res, created[0], 'Leave request submitted successfully', 201);
  } catch (error) {
    next(error);
  }
};

const updateLeaveRequest = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, rejection_reason } = req.body;

    const [existing] = await pool.execute('SELECT * FROM leave_requests WHERE id = ?', [id]);
    if (existing.length === 0) return errorResponse(res, 'Leave request not found', 404);

    const validStatuses = ['pending', 'approved', 'rejected', 'cancelled'];
    if (!validStatuses.includes(status)) return errorResponse(res, 'Invalid status', 400);

    if (existing[0].status !== 'pending' && req.user.role === 'employee') {
      return errorResponse(res, 'Cannot modify processed leave request', 403);
    }

    await pool.execute(
      'UPDATE leave_requests SET status=?, rejection_reason=?, reviewed_by=?, reviewed_at=NOW(), updated_at=NOW() WHERE id=?',
      [status, rejection_reason || null, req.user.id, id]
    );

    const [updated] = await pool.execute('SELECT * FROM leave_requests WHERE id = ?', [id]);
    return successResponse(res, updated[0], 'Leave request updated successfully');
  } catch (error) {
    next(error);
  }
};

module.exports = { getLeaveRequests, createLeaveRequest, updateLeaveRequest, leaveValidators };
