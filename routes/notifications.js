const express = require('express');
const prisma = require('../config/db');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

// GET /notifications
router.get('/', requireAuth, async (req, res) => {
  const notifs = await prisma.notification.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
    take: 50
  });
  // Mark all as read
  await prisma.notification.updateMany({
    where: { userId: req.user.id, readAt: null },
    data: { readAt: new Date() }
  });
  res.render('shared/notifications', { title: 'Notifications', notifications: notifs });
});

// POST /notifications/mark-read
router.post('/mark-read', requireAuth, async (req, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.user.id, readAt: null },
    data: { readAt: new Date() }
  });
  res.json({ ok: true });
});

module.exports = router;
