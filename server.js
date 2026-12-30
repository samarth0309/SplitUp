// server.js - entry point. Starts Express and connects to MongoDB.
require('dotenv').config();               // loads values from the .env file
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const cookieParser = require('cookie-parser');

const app = express();
app.set('trust proxy', 1);                         // needed when hosted behind a proxy (Render)
app.use(express.json({ limit: '8mb' }));   // 8mb so receipt photos fit
app.use(cookieParser());                                    // lets us read the login cookie                                    // lets us read JSON sent by the browser
app.use(express.static(path.join(__dirname, 'public')));    // serves the frontend (public/index.html)
app.use('/api/auth', require('./routes/auth'));              // sign up, log in, profile
app.use('/api', require('./routes/api'));                   // all API routes start with /api
app.use('/api', require('./routes/ai'));                    // AI routes (Gemini)

// Error handler: any error thrown in a route ends up here
app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(err.status || (err.name === 'CastError' ? 400 : 500)).json({ error: err.message });
});

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is missing. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing in .env. Add a line like JWT_SECRET=any-long-random-text');
  process.exit(1);
}

const PORT = process.env.PORT || 3000;
mongoose.connect(process.env.MONGODB_URI)
  .then(() => {
    console.log('Connected to MongoDB');
    const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Running on ${PORT}`));
  })
  .catch(err => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
