const express = require('express');
const router = express.Router();
const { getEmployees, getEmployee, createEmployee, updateEmployee, deleteEmployee, employeeValidators } = require('../controllers/employeeController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

router.use(authenticate);

router.get('/', getEmployees);
router.get('/:id', getEmployee);
router.post('/', authorize('admin', 'hr'), employeeValidators, validate, createEmployee);
router.put('/:id', authorize('admin', 'hr'), employeeValidators, validate, updateEmployee);
router.delete('/:id', authorize('admin'), deleteEmployee);

module.exports = router;
