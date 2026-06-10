const bcrypt = require('bcryptjs');
const { body } = require('express-validator');
const { pool } = require('../config/database');
const { successResponse, errorResponse, paginatedResponse } = require('../utils/response');

const getUsers = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search = '', role } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const offset = (pageNum - 1) * limitNum;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (search) {
      whereClause += ' AND (name LIKE ? OR email LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s);
    }
    if (role) { whereClause += ' AND role = ?'; params.push(role); }

    const [countResult] = await pool.execute(`SELECT COUNT(*) as total FROM users ${whereClause}`, params);

    const [users] = await pool.execute(
      `SELECT id, name, email, role, is_active, last_login, created_at FROM users ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    return paginatedResponse(res, users, countResult[0].total, pageNum, limitNum);
  } catch (error) {
    next(error);
  }
};

const updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, email, role, is_active } = req.body;

    const [existing] = await pool.execute('SELECT id FROM users WHERE id = ?', [id]);
    if (existing.length === 0) return errorResponse(res, 'User not found', 404);

    await pool.execute(
      'UPDATE users SET name=?, email=?, role=?, is_active=?, updated_at=NOW() WHERE id=?',
      [name, email, role, is_active, id]
    );

    const [updated] = await pool.execute(
      'SELECT id, name, email, role, is_active, created_at FROM users WHERE id = ?', [id]
    );
    return successResponse(res, updated[0], 'User updated successfully');
  } catch (error) {
    next(error);
  }
};

const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (parseInt(id) === req.user.id) return errorResponse(res, 'Cannot delete own account', 400);

    const [existing] = await pool.execute('SELECT id FROM users WHERE id = ?', [id]);
    if (existing.length === 0) return errorResponse(res, 'User not found', 404);

    await pool.execute('DELETE FROM users WHERE id = ?', [id]);
    return successResponse(res, null, 'User deleted successfully');
  } catch (error) {
    next(error);
  }
};

const getSystemStats = async (req, res, next) => {
  try {
    // User statistics
    const [[userStats]] = await pool.execute(`
      SELECT COUNT(*) as total,
             SUM(role='admin') as admins,
             SUM(role='hr') as hr,
             SUM(role='manager') as managers,
             SUM(role='employee') as employees,
             SUM(is_active=1) as active_users
      FROM users
    `);
    
    // Recent user activity
    const [recentLogins] = await pool.execute(`
      SELECT name, email, role, last_login
      FROM users
      WHERE last_login IS NOT NULL
      ORDER BY last_login DESC
      LIMIT 10
    `);
    
    // System health
    const [[tableStats]] = await pool.execute(`
      SELECT 
        (SELECT COUNT(*) FROM users) as total_users,
        (SELECT COUNT(*) FROM employees) as total_employees,
        (SELECT COUNT(*) FROM jobs) as total_jobs,
        (SELECT COUNT(*) FROM applications) as total_applications,
        (SELECT COUNT(*) FROM leave_requests) as total_leave_requests,
        (SELECT COUNT(*) FROM departments) as total_departments,
        (SELECT COUNT(*) FROM audit_logs) as total_audit_logs
    `);
    
    // Recent audit logs
    const [recentAudits] = await pool.execute(`
      SELECT al.*, u.name as user_name, u.email as user_email
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      ORDER BY al.created_at DESC
      LIMIT 10
    `);
    
    return successResponse(res, {
      users: userStats,
      tables: tableStats,
      recentLogins,
      recentAudits
    });
  } catch (error) {
    next(error);
  }
};

const getDepartments = async (req, res, next) => {
  try {
    const [departments] = await pool.execute(
      `SELECT d.*, COUNT(e.id) as employee_count
       FROM departments d LEFT JOIN employees e ON e.department_id = d.id AND e.status = 'active'
       GROUP BY d.id ORDER BY d.name ASC`
    );
    return successResponse(res, departments);
  } catch (error) {
    next(error);
  }
};

const createDepartment = async (req, res, next) => {
  try {
    const { name, description } = req.body;
    const [result] = await pool.execute(
      'INSERT INTO departments (name, description) VALUES (?, ?)',
      [name, description || null]
    );
    const [created] = await pool.execute('SELECT * FROM departments WHERE id = ?', [result.insertId]);
    return successResponse(res, created[0], 'Department created', 201);
  } catch (error) {
    next(error);
  }
};

const getAuditLogs = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, user_id, action, table_name } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const offset = (pageNum - 1) * limitNum;
    
    let whereClause = 'WHERE 1=1';
    const params = [];
    
    if (user_id) { whereClause += ' AND al.user_id = ?'; params.push(parseInt(user_id)); }
    if (action) { whereClause += ' AND al.action = ?'; params.push(action); }
    if (table_name) { whereClause += ' AND al.table_name = ?'; params.push(table_name); }
    
    const [countResult] = await pool.execute(`SELECT COUNT(*) as total FROM audit_logs al ${whereClause}`, params);
    
    const [logs] = await pool.execute(`
      SELECT al.*, u.name as user_name, u.email as user_email
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      ${whereClause}
      ORDER BY al.created_at DESC
      LIMIT ? OFFSET ?
    `, [...params, limitNum, offset]);
    
    return paginatedResponse(res, logs, countResult[0].total, pageNum, limitNum);
  } catch (error) {
    next(error);
  }
};

module.exports = { 
  getUsers, 
  updateUser, 
  deleteUser, 
  getSystemStats,
  getDepartments, 
  createDepartment,
  getAuditLogs
};
