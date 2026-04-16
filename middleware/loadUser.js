const prisma = require('../config/db');

// Attach full user + unread notification count to every request
async function loadUser(req, res, next) {
  if (req.session && req.session.userId) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.session.userId },
        include: { faculty: true }
      });
      if (user) {
        req.user = user;
        res.locals.user = user;
        res.locals.unreadCount = await prisma.notification.count({
          where: { userId: user.id, readAt: null }
        });
      } else {
        req.session.destroy(() => {});
      }
    } catch (e) {
      // ignore — db might not be ready
    }
  } else {
    res.locals.user = null;
    res.locals.unreadCount = 0;
  }
  next();
}

module.exports = loadUser;
