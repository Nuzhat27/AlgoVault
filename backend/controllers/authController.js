const jwt = require('jsonwebtoken');
const User = require('../models/User');

function signToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: '30d' });
}

async function register(req, res) {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email, and password are all required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters.' });
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    return res.status(409).json({ message: 'An account with that email already exists.' });
  }

  const user = await User.create({ name, email, password });
  const token = signToken(user._id);
  res.status(201).json({ token, user: user.toSafeObject() });
}

async function login(req, res) {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }

  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }

  const match = await user.comparePassword(password);
  if (!match) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }

  const token = signToken(user._id);
  res.json({ token, user: user.toSafeObject() });
}

async function me(req, res) {
  const user = await User.findById(req.userId);
  if (!user) return res.status(404).json({ message: 'User not found.' });
  res.json({ user: user.toSafeObject() });
}

async function updateTheme(req, res) {
  const { theme } = req.body;
  if (!['dark', 'light'].includes(theme)) {
    return res.status(400).json({ message: 'theme must be "dark" or "light".' });
  }
  const user = await User.findByIdAndUpdate(req.userId, { theme }, { new: true });
  res.json({ user: user.toSafeObject() });
}

function cleanUrl(value) {
  const v = String(value || '').trim();
  if (!v) return '';
  const withProtocol = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    return new URL(withProtocol).toString();
  } catch {
    return null; // invalid
  }
}

// Update the editable profile fields. Only fields present in the body are changed.
async function updateProfile(req, res) {
  const b = req.body || {};
  const patch = {};

  if (b.name !== undefined) {
    const name = String(b.name).trim();
    if (name.length < 2 || name.length > 60) return res.status(400).json({ message: 'Name must be 2–60 characters.' });
    patch.name = name;
  }
  for (const [key, max] of [['headline', 120], ['bio', 500], ['college', 120], ['targetRole', 80]]) {
    if (b[key] !== undefined) {
      const v = String(b[key]).trim();
      if (v.length > max) return res.status(400).json({ message: `${key} must be at most ${max} characters.` });
      patch[key] = v;
    }
  }
  for (const key of ['githubUrl', 'leetcodeUrl', 'linkedinUrl']) {
    if (b[key] !== undefined) {
      const url = cleanUrl(b[key]);
      if (url === null) return res.status(400).json({ message: `${key} is not a valid link.` });
      patch[key] = url;
    }
  }
  if (b.targetCompanies !== undefined) {
    if (!Array.isArray(b.targetCompanies)) return res.status(400).json({ message: 'targetCompanies must be a list.' });
    patch.targetCompanies = [...new Set(b.targetCompanies.map((c) => String(c).trim()).filter(Boolean))]
      .slice(0, 10)
      .map((c) => c.slice(0, 40));
  }
  if (b.dailyGoal !== undefined) {
    const n = Math.round(Number(b.dailyGoal));
    if (!Number.isFinite(n) || n < 1 || n > 20) return res.status(400).json({ message: 'dailyGoal must be between 1 and 20.' });
    patch.dailyGoal = n;
  }
  if (b.interviewDate !== undefined) {
    if (!b.interviewDate) patch.interviewDate = null;
    else {
      const d = new Date(b.interviewDate);
      if (Number.isNaN(d.getTime())) return res.status(400).json({ message: 'interviewDate is not a valid date.' });
      patch.interviewDate = d;
    }
  }

  const user = await User.findByIdAndUpdate(req.userId, { $set: patch }, { new: true, runValidators: true });
  if (!user) return res.status(404).json({ message: 'User not found.' });
  res.json({ user: user.toSafeObject() });
}

async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: 'Current and new password are both required.' });
  }
  if (String(newPassword).length < 6) {
    return res.status(400).json({ message: 'New password must be at least 6 characters.' });
  }
  const user = await User.findById(req.userId).select('+password');
  if (!user) return res.status(404).json({ message: 'User not found.' });
  if (!(await user.comparePassword(currentPassword))) {
    return res.status(401).json({ message: 'Current password is incorrect.' });
  }
  user.password = newPassword; // hashed by the pre-save hook
  await user.save();
  res.json({ message: 'Password updated.' });
}

module.exports = { register, login, me, updateTheme, updateProfile, changePassword };
