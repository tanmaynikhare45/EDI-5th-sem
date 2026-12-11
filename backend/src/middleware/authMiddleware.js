const jwt = require('jsonwebtoken');
const asyncHandler = require('express-async-handler');
const mongoose = require('mongoose');
const User = require('../models/User');
const { usesMongoStorage } = require('../config/db');
const localUserStore = require('../utils/localUserStore');

const findUserForToken = async (id) => {
  if (usesMongoStorage()) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    return User.findById(id).select('-password');
  }
  return localUserStore.publicUser(localUserStore.findUserById(id));
};

const protect = asyncHandler(async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.headers['x-auth-token']) {
    token = req.headers['x-auth-token'];
  }

  if (!token) {
    res.status(401);
    throw new Error('Not authorized, no token');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET || 'ayuraksha_dev_jwt_secret');
  } catch {
    res.status(401);
    throw new Error('Not authorized, token failed');
  }

  req.user = await findUserForToken(decoded.id);
  if (!req.user) {
    res.status(401);
    throw new Error('Not authorized, user not found');
  }
  next();
});

const optionalProtect = asyncHandler(async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.headers['x-auth-token']) {
    token = req.headers['x-auth-token'];
  }

  if (!token) {
    return next();
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET || 'ayuraksha_dev_jwt_secret');
  } catch {
    // If token is invalid or expired, continue as guest
    req.user = null;
    return next();
  }

  req.user = await findUserForToken(decoded.id);
  next();
});

module.exports = { protect, optionalProtect };
