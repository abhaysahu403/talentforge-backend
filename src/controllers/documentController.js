const { pool } = require('../config/database');
const { successResponse, errorResponse, paginatedResponse } = require('../utils/response');
const { uploadFile, deleteFile, generatePresignedUrl } = require('../utils/s3');
const path = require('path');

const uploadDocument = async (req, res, next) => {
  try {
    if (!req.file) return errorResponse(res, 'No file uploaded', 400);

    const { employee_id, document_type = 'other', description } = req.body;

    if (employee_id) {
      const [emp] = await pool.execute('SELECT id FROM employees WHERE id = ?', [employee_id]);
      if (emp.length === 0) return errorResponse(res, 'Employee not found', 404);
    }

    const uploadResult = await uploadFile(
      req.file.path,
      req.file.originalname,
      req.file.mimetype,
      employee_id ? `employees/${employee_id}` : 'general'
    );

    const [result] = await pool.execute(
      `INSERT INTO documents (employee_id, document_type, file_name, original_name, file_path, file_size, mime_type, description, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employee_id || null,
        document_type,
        path.basename(uploadResult.key),
        req.file.originalname,
        uploadResult.key,
        req.file.size,
        req.file.mimetype,
        description || null,
        req.user.id,
      ]
    );

    const [created] = await pool.execute('SELECT * FROM documents WHERE id = ?', [result.insertId]);
    return successResponse(res, created[0], 'Document uploaded successfully', 201);
  } catch (error) {
    next(error);
  }
};

const getDocuments = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, employee_id, document_type } = req.query;
    const offset = (page - 1) * limit;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (employee_id) { whereClause += ' AND d.employee_id = ?'; params.push(employee_id); }
    if (document_type) { whereClause += ' AND d.document_type = ?'; params.push(document_type); }

    const [countResult] = await pool.execute(
      `SELECT COUNT(*) as total FROM documents d ${whereClause}`, params
    );

    const [documents] = await pool.execute(
      `SELECT d.*, CONCAT(e.first_name, ' ', e.last_name) as employee_name, u.name as uploaded_by_name
       FROM documents d
       LEFT JOIN employees e ON d.employee_id = e.id
       LEFT JOIN users u ON d.uploaded_by = u.id
       ${whereClause}
       ORDER BY d.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );

    return paginatedResponse(res, documents, countResult[0].total, page, limit);
  } catch (error) {
    next(error);
  }
};

const getDocumentUrl = async (req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM documents WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return errorResponse(res, 'Document not found', 404);

    const url = await generatePresignedUrl(rows[0].file_path, 3600);
    return successResponse(res, { url, document: rows[0] });
  } catch (error) {
    next(error);
  }
};

const deleteDocument = async (req, res, next) => {
  try {
    const { id } = req.params;
    const [rows] = await pool.execute('SELECT * FROM documents WHERE id = ?', [id]);
    if (rows.length === 0) return errorResponse(res, 'Document not found', 404);

    await deleteFile(rows[0].file_path);
    await pool.execute('DELETE FROM documents WHERE id = ?', [id]);

    return successResponse(res, null, 'Document deleted successfully');
  } catch (error) {
    next(error);
  }
};

module.exports = { uploadDocument, getDocuments, getDocumentUrl, deleteDocument };
