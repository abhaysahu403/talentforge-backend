const express = require('express');
const router = express.Router();
const { 
  getUsers, 
  updateUser, 
  deleteUser, 
  getSystemStats,
  getDepartments, 
  createDepartment,
  getAuditLogs
} = require('../controllers/adminController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);
router.get('/users', authorize('admin'), getUsers);
router.put('/users/:id', authorize('admin'), updateUser);
router.delete('/users/:id', authorize('admin'), deleteUser);
router.get('/stats', authorize('admin'), getSystemStats);
router.get('/audit-logs', authorize('admin'), getAuditLogs);
router.get('/departments', getDepartments);
router.post('/departments', authorize('admin', 'hr'), createDepartment);

module.exports = router;
