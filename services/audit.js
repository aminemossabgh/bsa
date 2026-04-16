const prisma = require('../config/db');

async function log(userId, action, entityType, entityId = null, metadata = {}) {
  return prisma.auditLog.create({
    data: {
      userId,
      action,
      entityType,
      entityId,
      metadata: JSON.stringify(metadata)
    }
  });
}

module.exports = { log };
