const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { cloudinary, isCloudinaryConfigured } = require('../config/cloudinary');
const { createHttpError } = require('../utils/apiError');

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp'
]);

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB per image
    files: 5
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(
        createHttpError(400, 'Invalid file type. Only JPEG, PNG, and WebP images are allowed.')
      );
    }
    cb(null, true);
  }
});

const uploadBufferToCloudinary = (buffer, folder = 'civiclens') =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }]
      },
      (error, result) => {
        if (error) return reject(error);
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          filename: result.original_filename || result.public_id
        });
      }
    );
    stream.end(buffer);
  });

const saveBufferLocally = async (file, subfolder = 'complaints') => {
  const targetDir = path.join(UPLOAD_DIR, subfolder);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  const extByMime = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp'
  };
  const ext = extByMime[file.mimetype] || path.extname(file.originalname) || '.jpg';
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const fullPath = path.join(targetDir, uniqueName);
  await fs.promises.writeFile(fullPath, file.buffer);

  return {
    url: `/uploads/${subfolder}/${uniqueName}`,
    publicId: '',
    filename: uniqueName
  };
};

/**
 * Persist uploaded Multer files to Cloudinary (if configured) or local uploads folder.
 */
const persistUploadedImages = async (files = [], subfolder = 'complaints') => {
  if (!files || files.length === 0) return [];
  const useCloud = isCloudinaryConfigured();

  return Promise.all(
    files.map((file) =>
      useCloud
        ? uploadBufferToCloudinary(file.buffer, `civiclens/${subfolder}`)
        : saveBufferLocally(file, subfolder)
    )
  );
};

module.exports = {
  upload,
  persistUploadedImages,
  UPLOAD_DIR
};
