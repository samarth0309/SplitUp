// A Group document: { _id, name, owner, members: [...], createdAt, updatedAt }
// "members" holds usernames of real accounts, or plain names for guests who have no account.
const mongoose = require('mongoose');

const groupSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  owner: { type: String, index: true },     // username of the person who created the group
  members: [{ type: String, trim: true, maxlength: 30 }]
}, { timestamps: true });

module.exports = mongoose.model('Group', groupSchema);
