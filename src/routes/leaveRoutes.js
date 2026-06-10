const express = require('express');
const router = express.Router();
const { getLeaveRequests, createLeaveRequest, updateLeaveRequest, leaveValidators } = require('../controllers/leaveController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

router.use(authenticate);
router.get('/', getLeaveRequests);
router.post('/', leaveValidators, validate, createLeaveRequest);
router.put('/:id', updateLeaveRequest);

module.exports = router;
