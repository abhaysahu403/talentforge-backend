const express = require('express');
const router = express.Router();
const { getJobs, getJob, createJob, updateJob, deleteJob, jobValidators } = require('../controllers/jobController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

router.get('/', getJobs);
router.get('/:id', getJob);
router.use(authenticate);
router.post('/', authorize('admin', 'hr'), jobValidators, validate, createJob);
router.put('/:id', authorize('admin', 'hr'), jobValidators, validate, updateJob);
router.delete('/:id', authorize('admin', 'hr'), deleteJob);

module.exports = router;
