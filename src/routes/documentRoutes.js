const express = require('express');
const router = express.Router();
const { uploadDocument, getDocuments, getDocumentUrl, deleteDocument } = require('../controllers/documentController');
const { authenticate, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.use(authenticate);
router.post('/upload', upload.single('file'), uploadDocument);
router.get('/', getDocuments);
router.get('/:id/url', getDocumentUrl);
router.delete('/:id', authorize('admin', 'hr'), deleteDocument);

module.exports = router;
