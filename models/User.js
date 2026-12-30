// A User document: the account of a real person who can log in.
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username:     { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9_]{3,20}$/ },  // the person's unique ID
  displayName:  { type: String, trim: true, maxlength: 40 },
  passwordHash: { type: String, required: true },     // the password is never stored, only this scrambled version
  email:        { type: String, trim: true, lowercase: true, maxlength: 100, default: '' },   // for daily reminders
  upiId:        { type: String, trim: true, maxlength: 60, default: '' },                     // so friends can pay this person
  avatar:       { type: String, default: '' }          // small profile photo stored as a data URL
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
