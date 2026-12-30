// middleware/auth.js - runs before protected routes. Lets the request through only if the person is logged in.
const jwt = require('jsonwebtoken');
const User = require('../models/User');

module.exports = async function requireAuth(req, res, next) {
  try {
    const token = req.cookies && req.cookies.token;
    if (!token) return res.status(401).json({ error: 'Please log in' });
    const { id } = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(id);
    if (!user) return res.status(401).json({ error: 'Please log in again' });
    req.user = user;          // routes can now use req.user
    next();
  } catch (err) {
    res.status(401).json({ error: 'Please log in again' });
  }
};
