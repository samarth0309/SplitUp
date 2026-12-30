// routes/auth.js - sign up, log in, log out, and the profile.
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Group = require('../models/Group');
const requireAuth = require('../middleware/auth');
const router = express.Router();

const ah = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const EMAIL = /^\S+@\S+\.\S+$/;

// What we send back to the browser (never the password)
const pub = u => ({ username: u.username, displayName: u.displayName || u.username, email: u.email || '', upiId: u.upiId || '', avatar: u.avatar || '' });

// Logs the person in by giving the browser a signed cookie
function sendToken(res, user) {
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie('token', token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 24 * 3600 * 1000 });
}

// Basic protection against guessing passwords: 8 wrong tries blocks that username for 15 minutes
const fails = new Map();
const blocked = key => { const f = fails.get(key); return f && f.count >= 8 && Date.now() - f.t < 15 * 60 * 1000; };

router.post('/signup', ah(async (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const displayName = String(req.body.displayName || '').trim().slice(0, 40) || username;
  const email = String(req.body.email || '').trim().toLowerCase().slice(0, 100);
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return bad(res, 'Username must be 3 to 20 letters, numbers or underscores');
  if (password.length < 6) return bad(res, 'Password must be at least 6 characters');
  if (email && !EMAIL.test(email)) return bad(res, 'That email does not look right');
  try {
    const user = await User.create({ username, displayName, email, passwordHash: await bcrypt.hash(password, 10) });
    // The very first account adopts the groups made before accounts existed
    if (await User.countDocuments() === 1) await Group.updateMany({ owner: { $exists: false } }, { owner: username });
    sendToken(res, user);
    res.status(201).json(pub(user));
  } catch (err) {
    if (err.code === 11000) return bad(res, 'That username is taken');
    throw err;
  }
}));

router.post('/login', ah(async (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const key = username + '|' + req.ip;
  if (blocked(key)) return bad(res, 'Too many wrong tries. Please wait 15 minutes.', 429);
  const user = await User.findOne({ username });
  const ok = user && await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    const f = fails.get(key) || { count: 0 };
    fails.set(key, { count: f.count + 1, t: Date.now() });
    return bad(res, 'Wrong username or password', 401);
  }
  fails.delete(key);
  sendToken(res, user);
  res.json(pub(user));
}));

router.post('/logout', (req, res) => { res.clearCookie('token'); res.json({ ok: true }); });

router.get('/me', requireAuth, (req, res) => res.json(pub(req.user)));

router.put('/profile', requireAuth, ah(async (req, res) => {
  const u = req.user, b = req.body;
  if ('displayName' in b) {
    const d = String(b.displayName).trim().slice(0, 40);
    if (!d) return bad(res, 'Display name cannot be empty');
    u.displayName = d;
  }
  if ('email' in b) {
    const e = String(b.email).trim().toLowerCase().slice(0, 100);
    if (e && !EMAIL.test(e)) return bad(res, 'That email does not look right');
    u.email = e;
  }
  if ('upiId' in b) {
    const v = String(b.upiId).trim().slice(0, 60);
    if (v && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(v)) return bad(res, 'A UPI ID looks like name@bank');
    u.upiId = v;
  }
  if ('avatar' in b) {
    const a = String(b.avatar);
    if (a && !(a.length < 200000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(a))) return bad(res, 'The photo must be a small JPEG');
    u.avatar = a;
  }
  await u.save();
  res.json(pub(u));
}));

module.exports = router;
