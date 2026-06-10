const { body } = require('express-validator');
const { pool } = require('../config/database');
const { successResponse, errorResponse, paginatedResponse } = require('../utils/response');

const employeeValidators = [
  body('first_name').trim().notEmpty().withMessage('First name is required'),
  body('last_name').trim().notEmpty().withMessage('Last name is required'),
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('phone').optional().isMobilePhone().withMessage('Valid phone number required'),
  body('department_id').optional().isInt().withMessage('Valid department ID required'),
  body('position').trim().notEmpty().withMessage('Position is required'),
  body('hire_date').isDate().withMessage('Valid hire date required'),
  body('salary').optional().isFloat({ min: 0 }).withMessage('Valid salary required'),
];

const getEmployees = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search = '', department_id, status } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const offset = (pageNum - 1) * limitNum;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (search) {
      whereClause += ' AND (e.first_name LIKE ? OR e.last_name LIKE ? OR e.email LIKE ? OR e.employee_id LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }
    if (department_id) {
      whereClause += ' AND e.department_id = ?';
      params.push(parseInt(department_id));
    }
    if (status) {
      whereClause += ' AND e.status = ?';
      params.push(status);
    }

    const countQuery = `SELECT COUNT(*) as total FROM employees e ${whereClause}`;
    const [countResult] = await pool.execute(countQuery, params);
    const total = countResult[0].total;

    const query = `
      SELECT e.*, d.name as department_name, u.email as user_email
      FROM employees e
      LEFT JOIN departments d ON e.department_id = d.id
      LEFT JOIN users u ON e.user_id = u.id
      ${whereClause}
      ORDER BY e.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const [employees] = await pool.execute(query, [...params, limitNum, offset]);

    return paginatedResponse(res, employees, total, pageNum, limitNum);
  } catch (error) {
    next(error);
  }
};

const getEmployee = async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT e.*, d.name as department_name
       FROM employees e
       LEFT JOIN departments d ON e.department_id = d.id
       WHERE e.id = ?`,
      [req.params.id]
    );
    if (rows.length === 0) return errorResponse(res, 'Employee not found', 404);
    return successResponse(res, rows[0]);
  } catch (error) {
    next(error);
  }
};

const createEmployee = async (req, res, next) => {
  try {
    const {
      first_name, last_name, email, phone, department_id, position,
      hire_date, salary, status = 'active', address, date_of_birth, gender, user_id
    } = req.body;

    const [existing] = await pool.execute('SELECT id FROM employees WHERE email = ?', [email]);
    if (existing.length > 0) return errorResponse(res, 'Employee email already exists', 409);

    const empIdPrefix = 'EMP';
    const [lastEmp] = await pool.execute('SELECT employee_id FROM employees ORDER BY id DESC LIMIT 1');
    const nextNum = lastEmp.length > 0
      ? parseInt(lastEmp[0].employee_id.replace(empIdPrefix, '')) + 1
      : 1001;
    const employee_id = `${empIdPrefix}${nextNum}`;

    const [result] = await pool.execute(
      `INSERT INTO employees (employee_id, first_name, last_name, email, phone, department_id, position, hire_date, salary, status, address, date_of_birth, gender, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [employee_id, first_name, last_name, email, phone || null, department_id || null, position, hire_date, salary || null, status, address || null, date_of_birth || null, gender || null, user_id || null]
    );

    const [created] = await pool.execute('SELECT * FROM employees WHERE id = ?', [result.insertId]);
    return successResponse(res, created[0], 'Employee created successfully', 201);
  } catch (error) {
    next(error);
  }
};

const updateEmployee = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [existing] = await pool.execute('SELECT id FROM employees WHERE id = ?', [id]);
    if (existing.length === 0) return errorResponse(res, 'Employee not found', 404);

    const {
      first_name, last_name, email, phone, department_id, position,
      hire_date, salary, status, address, date_of_birth, gender
    } = req.body;

    await pool.execute(
      `UPDATE employees SET first_name=?, last_name=?, email=?, phone=?, department_id=?, position=?, hire_date=?, salary=?, status=?, address=?, date_of_birth=?, gender=?, updated_at=NOW()
       WHERE id=?`,
      [first_name, last_name, email, phone || null, department_id || null, position, hire_date, salary || null, status, address || null, date_of_birth || null, gender || null, id]
    );

    const [updated] = await pool.execute('SELECT * FROM employees WHERE id = ?', [id]);
    return successResponse(res, updated[0], 'Employee updated successfully');
  } catch (error) {
    next(error);
  }
};

const deleteEmployee = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [existing] = await pool.execute('SELECT id FROM employees WHERE id = ?', [id]);
    if (existing.length === 0) return errorResponse(res, 'Employee not found', 404);

    await pool.execute('DELETE FROM employees WHERE id = ?', [id]);
    return successResponse(res, null, 'Employee deleted successfully');
  } catch (error) {
    next(error);
  }
};

module.exports = { getEmployees, getEmployee, createEmployee, updateEmployee, deleteEmployee, employeeValidators };
