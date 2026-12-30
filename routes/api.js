// routes/api.js - groups, members and expenses. Every route needs a logged-in person.
const express = require('express');
const Group = require('../models/Group');
const Expense = require('../models/Expense');
const User = require('../models/User');
const requireAuth = require('../middleware/auth');
const { findAccessible, canAccess } = require('../middleware/access');
const router = express.Router();

router.use(requireAuth);   // everything below needs a login

const ah = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });

// ---------- Groups ----------
router.get('/groups', ah(async (req, res) => {
  const u = req.user.username;
  res.json(await Group.find({ $or: [{ owner: u }, { members: u }] }).sort({ createdAt: 1 }));
}));

router.post('/groups', ah(async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) return bad(res, 'Group name is required');
  res.status(201).json(await Group.create({ name, owner: req.user.username, members: [req.user.username] }));
}));

router.delete('/groups/:id', ah(async (req, res) => {
  const group = await findAccessible(req);
  if (!group) return bad(res, 'Group not found', 404);
  if (group.owner !== req.user.username) return bad(res, 'Only the group owner can delete it', 403);
  await Expense.deleteMany({ groupId: group._id });
  await group.deleteOne();
  res.json({ ok: true });
}));

// Add a member. If the text matches a registered username, that account is added; otherwise a guest name is added.
router.post('/groups/:id/members', ah(async (req, res) => {
  const group = await findAccessible(req);
  if (!group) return bad(res, 'Group not found', 404);
  const typed = String(req.body.name || '').trim();
  if (!typed) return bad(res, 'Type a username or a name');
  const account = await User.findOne({ username: typed.toLowerCase() });
  const name = account ? account.username : typed.slice(0, 30);
  if (group.members.some(m => m.toLowerCase() === name.toLowerCase())) return bad(res, 'That member already exists');
  group.members.push(name);
  await group.save();
  res.json(group);
}));

// Profiles (name, photo, UPI ID) of the members who have accounts. Only people in the group can ask.
router.get('/groups/:id/people', ah(async (req, res) => {
  const group = await findAccessible(req);
  if (!group) return bad(res, 'Group not found', 404);
  const users = await User.find({ username: { $in: group.members } }).select('username displayName avatar upiId');
  res.json(users.map(u => ({ username: u.username, displayName: u.displayName || u.username, avatar: u.avatar || '', upiId: u.upiId || '' })));
}));

// ---------- Expenses ----------
router.get('/groups/:id/expenses', ah(async (req, res) => {
  const group = await findAccessible(req);
  if (!group) return bad(res, 'Group not found', 404);
  res.json(await Expense.find({ groupId: group._id }).sort({ date: 1 }));
}));

router.post('/groups/:id/expenses', ah(async (req, res) => {
  const group = await findAccessible(req);
  if (!group) return bad(res, 'Group not found', 404);

  const { type = 'expense', description, payer, to, split } = req.body;
  const amount = Number(req.body.amount);
  const has = m => group.members.includes(m);

  if (!Number.isInteger(amount) || amount <= 0) return bad(res, 'Amount must be a positive whole number of paise');
  if (!has(payer)) return bad(res, 'Payer must be a member of the group');

  let doc;
  if (type === 'settle') {
    if (!has(to) || to === payer) return bad(res, 'Pick a different member to pay');
    doc = { groupId: group._id, type, amount, payer, to };
  } else {
    if (!String(description || '').trim()) return bad(res, 'Description is required');
    if (!Array.isArray(split) || !split.length || !split.every(has)) return bad(res, 'Split must be a list of group members');
    doc = { groupId: group._id, type: 'expense', description, amount, payer, split };
  }
  res.status(201).json(await Expense.create(doc));
}));

router.delete('/expenses/:id', ah(async (req, res) => {
  const expense = await Expense.findById(req.params.id);
  if (!expense) return res.json({ ok: true });
  const group = await Group.findById(expense.groupId);
  if (!canAccess(group, req.user)) return bad(res, 'Not allowed', 403);
  await expense.deleteOne();
  res.json({ ok: true });
}));

module.exports = router;
