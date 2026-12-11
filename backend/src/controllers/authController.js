const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const asyncHandler = require('express-async-handler');
const { usesMongoStorage } = require('../config/db');
const localUserStore = require('../utils/localUserStore');

const formatAuthResponse = (user) => ({
  _id: user._id,
  username: user.username,
  email: user.email,
  isAdmin: Boolean(user.isAdmin),
  age: user.age !== undefined ? user.age : null,
  gender: user.gender || '',
  height: user.height !== undefined ? user.height : null,
  weight: user.weight !== undefined ? user.weight : null,
  activityLevel: user.activityLevel || '',
  healthGoals: user.healthGoals || '',
  diet: user.diet || '',
  bodyType: user.bodyType || '',
  latestHealthRiskAssessment: user.latestHealthRiskAssessment || null,
  wellnessPlan: user.wellnessPlan || null,
  token: generateToken(user._id),
});

const registerUser = asyncHandler(async (req, res) => {
  const { username, email, password } = req.body;

  if (!username || !email || !password) {
    res.status(400);
    throw new Error('Please provide username, email, and password');
  }

  if (usesMongoStorage()) {
    const userExists = await User.findOne({
      $or: [{ email: email.toLowerCase() }, { username }],
    });

    if (userExists) {
      res.status(400);
      throw new Error('User already exists');
    }

    const user = await User.create({
      username,
      email,
      password,
    });

    if (user) {
      res.status(201).json(formatAuthResponse(user));
    } else {
      res.status(400);
      throw new Error('Invalid user data');
    }
    return;
  }

  try {
    const user = await localUserStore.createUser({ username, email, password });
    res.status(201).json(formatAuthResponse(user));
  } catch (error) {
    res.status(error.statusCode || 400);
    throw new Error(error.message || 'Invalid user data');
  }
});

const loginUser = asyncHandler(async (req, res) => {
  const identifier = String(req.body.email || req.body.username || '').trim();
  const { password } = req.body;

  if (!identifier || !password) {
    res.status(400);
    throw new Error('Please provide email/username and password');
  }

  if (usesMongoStorage()) {
    const user = await User.findOne({
      $or: [
        { email: identifier.toLowerCase() },
        { username: identifier },
      ],
    });

    if (user && (await user.matchPassword(password))) {
      res.json(formatAuthResponse(user));
      return;
    }

    res.status(401);
    throw new Error('Invalid email or password');
  }

  const user = localUserStore.findUser(identifier);
  if (user && (await localUserStore.matchPassword(user, password))) {
    res.json(formatAuthResponse(user));
    return;
  }

  res.status(401);
  throw new Error('Invalid email or password');
});

const getUserProfile = asyncHandler(async (req, res) => {
  if (!req.user) {
    res.status(404);
    throw new Error('User not found');
  }

  if (usesMongoStorage()) {
    const user = await User.findById(req.user._id).select('-password');
    if (user) {
      return res.json(formatAuthResponse(user));
    }
  }

  const user = localUserStore.findUserById(req.user._id);
  if (user) {
    return res.json(formatAuthResponse(user));
  }

  res.json(formatAuthResponse(req.user));
});

const updateUserProfile = asyncHandler(async (req, res) => {
  if (!req.user) {
    res.status(401);
    throw new Error('Not authorized');
  }

  const allowedFields = [
    'age', 'gender', 'height', 'weight', 'activityLevel',
    'healthGoals', 'diet', 'bodyType', 'wellnessPlan',
  ];

  const updates = {};
  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) {
      if (['age', 'height', 'weight'].includes(field)) {
        updates[field] = req.body[field] === '' ? null : Number(req.body[field]);
      } else {
        updates[field] = req.body[field];
      }
    }
  });

  if (usesMongoStorage()) {
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('-password');

    if (updatedUser) {
      return res.json(formatAuthResponse(updatedUser));
    }
    res.status(404);
    throw new Error('User not found');
  }

  const updatedLocal = localUserStore.updateUserProfile(req.user._id, updates);
  if (updatedLocal) {
    return res.json(formatAuthResponse(updatedLocal));
  }

  res.status(404);
  throw new Error('User not found');
});

module.exports = { registerUser, loginUser, getUserProfile, updateUserProfile };
