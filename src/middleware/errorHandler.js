const logger = require('../config/logger');
const { errorResponse } = require('../utils/response');

const errorHandler = (err, req, res, next) => {
  logger.error(`${err.status || 500} - ${err.message} - ${req.originalUrl} - ${req.method} - ${req.ip}`);
  logger.error(err.stack);

  if (err.name === 'ValidationError') {
    return errorResponse(res, err.message, 400);
  }
  if (err.code === 'ER_DUP_ENTRY') {
    return errorResponse(res, 'Duplicate entry. Record already exists.', 409);
  }
  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return errorResponse(res, 'Referenced record does not exist.', 400);
  }
  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return errorResponse(res, 'File too large. Max size is 10MB.', 400);
    }
    return errorResponse(res, err.message, 400);
  }

  return errorResponse(
    res,
    process.env.NODE_ENV === 'production' ? 'Internal Server Error' : err.message,
    err.status || 500
  );
};

const notFound = (req, res) => {
  return errorResponse(res, `Route ${req.originalUrl} not found`, 404);
};

module.exports = { errorHandler, notFound };
