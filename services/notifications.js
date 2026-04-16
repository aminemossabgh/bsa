const prisma = require('../config/db');

let _io = null;

function setIO(io) {
  _io = io;
}

async function notify(userId, type, message, requestId = null) {
  const n = await prisma.notification.create({
    data: { userId, type, message, requestId }
  });
  if (_io) {
    _io.to(`user_${userId}`).emit('notification', {
      id: n.id,
      type,
      message,
      requestId,
      createdAt: n.createdAt
    });
  }
  return n;
}

async function notifyRole(role, type, message, requestId = null, excludeUserId = null) {
  const users = await prisma.user.findMany({ where: { role } });
  for (const u of users) {
    if (excludeUserId && u.id === excludeUserId) continue;
    await notify(u.id, type, message, requestId);
  }
}

module.exports = { setIO, notify, notifyRole };
