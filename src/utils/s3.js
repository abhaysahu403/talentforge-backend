const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const logger = require('../config/logger');

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

// Ensure upload directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

/**
 * Upload a file — uses AWS S3 in production, local storage in development
 * @param {Buffer|string} fileContent - File content or path
 * @param {string} originalName - Original file name
 * @param {string} mimeType - File MIME type
 * @param {string} folder - Storage folder/prefix
 * @returns {Promise<{key: string, url: string, bucket: string}>}
 */
const uploadFile = async (fileContent, originalName, mimeType, folder = 'documents') => {
  try {
    if (process.env.NODE_ENV === 'production' && process.env.AWS_S3_BUCKET) {
      return await uploadToS3(fileContent, originalName, mimeType, folder);
    }
    return await uploadToLocal(fileContent, originalName, folder);
  } catch (error) {
    logger.error('File upload error:', error);
    throw new Error(`File upload failed: ${error.message}`);
  }
};

/**
 * Delete a file from storage
 * @param {string} key - File key/path
 * @returns {Promise<void>}
 */
const deleteFile = async (key) => {
  try {
    if (process.env.NODE_ENV === 'production' && process.env.AWS_S3_BUCKET) {
      return await deleteFromS3(key);
    }
    return await deleteFromLocal(key);
  } catch (error) {
    logger.error('File delete error:', error);
    throw new Error(`File delete failed: ${error.message}`);
  }
};

/**
 * Generate a pre-signed URL for temporary file access
 * @param {string} key - File key/path
 * @param {number} expiresIn - Expiry in seconds (default: 3600)
 * @returns {Promise<string>} - Pre-signed URL
 */
const generatePresignedUrl = async (key, expiresIn = 3600) => {
  try {
    if (process.env.NODE_ENV === 'production' && process.env.AWS_S3_BUCKET) {
      return await generateS3PresignedUrl(key, expiresIn);
    }
    return generateLocalUrl(key);
  } catch (error) {
    logger.error('Presigned URL generation error:', error);
    throw new Error(`Failed to generate URL: ${error.message}`);
  }
};

// ─── AWS S3 Implementations ───────────────────────────────────────────────────

const uploadToS3 = async (fileContent, originalName, mimeType, folder) => {
  const AWS = require('aws-sdk');
  const s3 = new AWS.S3({
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    region: process.env.AWS_REGION || 'us-east-1',
  });

  const ext = path.extname(originalName);
  const key = `${folder}/${uuidv4()}${ext}`;

  const params = {
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key,
    Body: fileContent,
    ContentType: mimeType,
    ServerSideEncryption: 'AES256',
  };

  const result = await s3.upload(params).promise();
  logger.info(`File uploaded to S3: ${key}`);

  return {
    key,
    url: result.Location,
    bucket: process.env.AWS_S3_BUCKET,
    storage: 's3',
  };
};

const deleteFromS3 = async (key) => {
  const AWS = require('aws-sdk');
  const s3 = new AWS.S3({
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    region: process.env.AWS_REGION || 'us-east-1',
  });

  await s3.deleteObject({
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key,
  }).promise();

  logger.info(`File deleted from S3: ${key}`);
};

const generateS3PresignedUrl = async (key, expiresIn) => {
  const AWS = require('aws-sdk');
  const s3 = new AWS.S3({
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    region: process.env.AWS_REGION || 'us-east-1',
  });

  const url = await s3.getSignedUrlPromise('getObject', {
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key,
    Expires: expiresIn,
  });

  return url;
};

// ─── Local Storage Implementations ───────────────────────────────────────────

const uploadToLocal = async (fileContent, originalName, folder) => {
  const folderPath = path.join(UPLOAD_DIR, folder);
  if (!fs.existsSync(folderPath)) {
    fs.mkdirSync(folderPath, { recursive: true });
  }

  const ext = path.extname(originalName);
  const fileName = `${uuidv4()}${ext}`;
  const filePath = path.join(folderPath, fileName);
  const key = `${folder}/${fileName}`;

  if (typeof fileContent === 'string' && fs.existsSync(fileContent)) {
    fs.copyFileSync(fileContent, filePath);
  } else if (Buffer.isBuffer(fileContent)) {
    fs.writeFileSync(filePath, fileContent);
  } else {
    fs.writeFileSync(filePath, fileContent);
  }

  logger.info(`File uploaded locally: ${key}`);

  return {
    key,
    url: `/uploads/${folder}/${fileName}`,
    bucket: 'local',
    storage: 'local',
  };
};

const deleteFromLocal = async (key) => {
  const filePath = path.join(UPLOAD_DIR, key);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
    logger.info(`File deleted locally: ${key}`);
  }
};

const generateLocalUrl = (key) => {
  const baseUrl = process.env.BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
  return `${baseUrl}/uploads/${key}`;
};

module.exports = { uploadFile, deleteFile, generatePresignedUrl };
