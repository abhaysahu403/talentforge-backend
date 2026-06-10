const { pool } = require('../config/database');
const { successResponse } = require('../utils/response');

const getDashboardStats = async (req, res, next) => {
  try {
    const [[empCount]] = await pool.execute(
      "SELECT COUNT(*) as total, SUM(status='active') as active, SUM(status='inactive') as inactive FROM employees"
    );
    const [[jobCount]] = await pool.execute(
      "SELECT COUNT(*) as total, SUM(status='open') as open, SUM(status='closed') as closed FROM jobs"
    );
    const [[appCount]] = await pool.execute(
      "SELECT COUNT(*) as total, SUM(status='pending') as pending, SUM(status='hired') as hired, SUM(status='rejected') as rejected FROM applications"
    );
    const [[leaveCount]] = await pool.execute(
      "SELECT COUNT(*) as total, SUM(status='pending') as pending, SUM(status='approved') as approved FROM leave_requests"
    );
    const [[deptCount]] = await pool.execute('SELECT COUNT(*) as total FROM departments');

    // Monthly hires (last 6 months)
    const [monthlyHires] = await pool.execute(`
      SELECT DATE_FORMAT(hire_date, '%Y-%m') as month, COUNT(*) as count
      FROM employees
      WHERE hire_date >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
      GROUP BY month ORDER BY month ASC
    `);

    // Applications by status
    const [appsByStatus] = await pool.execute(`
      SELECT status, COUNT(*) as count FROM applications GROUP BY status
    `);

    // Top departments by headcount
    const [deptHeadcount] = await pool.execute(`
      SELECT d.name, COUNT(e.id) as count
      FROM departments d
      LEFT JOIN employees e ON e.department_id = d.id AND e.status = 'active'
      GROUP BY d.id, d.name ORDER BY count DESC LIMIT 5
    `);

    // Recent applications
    const [recentApplications] = await pool.execute(`
      SELECT a.candidate_name, a.candidate_email, a.status, a.applied_at, j.title as job_title
      FROM applications a
      LEFT JOIN jobs j ON a.job_id = j.id
      ORDER BY a.applied_at DESC LIMIT 5
    `);

    // Recent leave requests
    const [recentLeaves] = await pool.execute(`
      SELECT lr.*, CONCAT(e.first_name, ' ', e.last_name) as employee_name, lr.leave_type, lr.status
      FROM leave_requests lr
      LEFT JOIN employees e ON lr.employee_id = e.id
      ORDER BY lr.created_at DESC LIMIT 5
    `);

    return successResponse(res, {
      summary: {
        employees: empCount,
        jobs: jobCount,
        applications: appCount,
        leaveRequests: leaveCount,
        departments: deptCount,
      },
      charts: {
        monthlyHires,
        applicationsByStatus: appsByStatus,
        departmentHeadcount: deptHeadcount,
      },
      recent: {
        applications: recentApplications,
        leaveRequests: recentLeaves,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getEmployeeReport = async (req, res, next) => {
  try {
    const { department_id, status = 'active' } = req.query;
    
    let whereClause = 'WHERE 1=1';
    const params = [];
    
    if (department_id) {
      whereClause += ' AND e.department_id = ?';
      params.push(department_id);
    }
    if (status) {
      whereClause += ' AND e.status = ?';
      params.push(status);
    }
    
    const [employees] = await pool.execute(`
      SELECT e.*, d.name as department_name,
             DATEDIFF(NOW(), e.hire_date) as days_employed,
             (SELECT COUNT(*) FROM leave_requests lr WHERE lr.employee_id = e.id AND lr.status = 'approved') as total_leaves
      FROM employees e
      LEFT JOIN departments d ON e.department_id = d.id
      ${whereClause}
      ORDER BY e.hire_date DESC
    `, params);
    
    // Department summary
    const [deptSummary] = await pool.execute(`
      SELECT d.name, COUNT(e.id) as count, AVG(e.salary) as avg_salary
      FROM departments d
      LEFT JOIN employees e ON e.department_id = d.id AND e.status = 'active'
      GROUP BY d.id, d.name
      ORDER BY count DESC
    `);
    
    return successResponse(res, {
      employees,
      departmentSummary: deptSummary,
      totalCount: employees.length
    });
  } catch (error) {
    next(error);
  }
};

const getRecruitmentReport = async (req, res, next) => {
  try {
    const { start_date, end_date } = req.query;
    
    let dateFilter = '';
    const params = [];
    
    if (start_date && end_date) {
      dateFilter = 'WHERE a.applied_at BETWEEN ? AND ?';
      params.push(start_date, end_date);
    }
    
    // Applications by job
    const [appsByJob] = await pool.execute(`
      SELECT j.title, COUNT(a.id) as application_count,
             SUM(a.status = 'hired') as hired_count,
             SUM(a.status = 'rejected') as rejected_count,
             SUM(a.status = 'pending') as pending_count
      FROM jobs j
      LEFT JOIN applications a ON a.job_id = j.id ${dateFilter ? 'AND a.applied_at BETWEEN ? AND ?' : ''}
      GROUP BY j.id, j.title
      ORDER BY application_count DESC
    `, dateFilter ? params : []);
    
    // Hiring funnel
    const [hiringFunnel] = await pool.execute(`
      SELECT status, COUNT(*) as count
      FROM applications ${dateFilter}
      GROUP BY status
      ORDER BY FIELD(status, 'pending', 'reviewing', 'shortlisted', 'interview_scheduled', 'hired', 'rejected')
    `, params);
    
    // Average time to hire
    const [[avgTimeToHire]] = await pool.execute(`
      SELECT AVG(DATEDIFF(updated_at, applied_at)) as avg_days
      FROM applications
      WHERE status = 'hired' ${dateFilter ? 'AND applied_at BETWEEN ? AND ?' : ''}
    `, params);
    
    return successResponse(res, {
      applicationsByJob: appsByJob,
      hiringFunnel,
      avgTimeToHire: avgTimeToHire?.avg_days || 0
    });
  } catch (error) {
    next(error);
  }
};

const getLeaveReport = async (req, res, next) => {
  try {
    const { year = new Date().getFullYear(), department_id } = req.query;
    
    let whereClause = 'WHERE YEAR(lr.start_date) = ?';
    const params = [year];
    
    if (department_id) {
      whereClause += ' AND e.department_id = ?';
      params.push(department_id);
    }
    
    // Leave requests by type
    const [leavesByType] = await pool.execute(`
      SELECT lr.leave_type, COUNT(*) as count,
             SUM(DATEDIFF(lr.end_date, lr.start_date) + 1) as total_days
      FROM leave_requests lr
      LEFT JOIN employees e ON lr.employee_id = e.id
      ${whereClause}
      GROUP BY lr.leave_type
    `, params);
    
    // Leave requests by status
    const [leavesByStatus] = await pool.execute(`
      SELECT lr.status, COUNT(*) as count
      FROM leave_requests lr
      LEFT JOIN employees e ON lr.employee_id = e.id
      ${whereClause}
      GROUP BY lr.status
    `, params);
    
    // Top employees by leave days
    const [topLeaveUsers] = await pool.execute(`
      SELECT CONCAT(e.first_name, ' ', e.last_name) as employee_name,
             e.employee_id,
             COUNT(lr.id) as request_count,
             SUM(DATEDIFF(lr.end_date, lr.start_date) + 1) as total_days
      FROM employees e
      LEFT JOIN leave_requests lr ON lr.employee_id = e.id AND lr.status = 'approved'
      ${whereClause}
      GROUP BY e.id, e.first_name, e.last_name, e.employee_id
      ORDER BY total_days DESC
      LIMIT 10
    `, params);
    
    return successResponse(res, {
      leavesByType,
      leavesByStatus,
      topLeaveUsers,
      year
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { 
  getDashboardStats, 
  getEmployeeReport, 
  getRecruitmentReport, 
  getLeaveReport 
};
