const { validationResult } = require('express-validator');
const { createHttpError } = require('../utils/apiError');

const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const messages = errors.array().map((e) => e.msg);
    return next(createHttpError(400, messages[0], messages));
  }
  next();
};

module.exports = { validateRequest };
