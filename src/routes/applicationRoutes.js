const express = require('express');
const router = express.Router();
const { getApplications, createApplication, updateApplication, applicationValidators } = require('../controllers/applicationController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const upload = require('../middleware/upload');

router.post('/', upload.single('resume'), applicationValidators, validate, createApplication);
router.use(authenticate);
router.get('/', authorize('admin', 'hr', 'manager'), getApplications);
router.put('/:id', authorize('admin', 'hr', 'manager'), updateApplication);

module.exports = router;
