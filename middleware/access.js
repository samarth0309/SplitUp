// middleware/access.js - a person can only open groups they own or belong to.
const Group = require('../models/Group');

const canAccess = (group, user) => Boolean(group) && (group.owner === user.username || group.members.includes(user.username));

// Finds the group named in the URL (/groups/:id/...). Returns null if it does not exist or the person is not in it.
async function findAccessible(req) {
  const group = await Group.findById(req.params.id);
  return canAccess(group, req.user) ? group : null;
}

module.exports = { findAccessible, canAccess };
