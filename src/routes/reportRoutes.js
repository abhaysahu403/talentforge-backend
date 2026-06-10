const express = require('express');
const router = express.Router();
const { 
  getDashboardStats, 
  getEmployeeReport, 
  getRecruitmentReport, 
  getLeaveReport 
} = require('../controllers/reportController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);
router.get('/dashboard', authorize('admin', 'hr', 'manager'), getDashboardStats);
router.get('/employees', authorize('admin', 'hr', 'manager'), getEmployeeReport);
router.get('/recruitment', authorize('admin', 'hr'), getRecruitmentReport);
router.get('/leave', authorize('admin', 'hr', 'manager'), getLeaveReport);

module.exports = router;
