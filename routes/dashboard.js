const express = require('express');
const prisma = require('../config/db');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const role = req.user.role;
  const userId = req.user.id;

  let data = {};

  if (role === 'TEACHER') {
    const requests = await prisma.request.findMany({
      where: { teacherId: userId },
      include: {
        items: { include: { material: true }, take: 3 }, // Limit items to prevent N+1
        approvals: { include: { reviewer: true }, take: 1, orderBy: { decidedAt: 'desc' } }
      },
      orderBy: { updatedAt: 'desc' },
      take: 10 // Limit to recent requests
    });
    const readyForPickup = requests.filter(r => r.status === 'READY_FOR_PICKUP');

    // Check for overdue loans
    const now = new Date();
    const overdueLoans = await prisma.loan.count({
      where: {
        collection: {
          collectedById: userId
        },
        returnedAt: null,
        dueDate: { lt: now }
      }
    });

    data = { requests, readyForPickup, overdueLoans };

  } else if (role === 'HOF') {
    const pending = await prisma.request.findMany({
      where: { facultyId: req.user.facultyId, status: 'PENDING_HOF' },
      include: { teacher: true, items: { include: { material: true } } },
      orderBy: { createdAt: 'asc' }
    });
    const recent = await prisma.request.findMany({
      where: { facultyId: req.user.facultyId },
      include: { teacher: true },
      orderBy: { updatedAt: 'desc' },
      take: 10
    });
    data = { pending, recent };

  } else if (role === 'PROCUREMENT') {
    const pendingProc = await prisma.request.findMany({
      where: { status: 'PENDING_PROCUREMENT' },
      include: { teacher: true, faculty: true, items: { include: { material: true } } },
      orderBy: { createdAt: 'asc' }
    });
    const approved = await prisma.request.findMany({
      where: { status: 'APPROVED' },
      include: { teacher: true, faculty: true },
      orderBy: { updatedAt: 'asc' }
    });
    const lowStock = await prisma.material.findMany({
      where: { isActive: true, stockQty: { lte: 5 } },
      include: { category: true },
      orderBy: { stockQty: 'asc' }
    });
    data = { pendingProc, approved, lowStock };

  } else if (role === 'CO_PRINCIPAL') {
    const pendingPrincipal = await prisma.request.findMany({
      where: { status: 'PENDING_PRINCIPAL' },
      include: { teacher: true, faculty: true, items: { include: { material: true } } },
      orderBy: { createdAt: 'asc' }
    });
    const recentAll = await prisma.request.findMany({
      include: { teacher: true, faculty: true },
      orderBy: { updatedAt: 'desc' },
      take: 15
    });
    const userCount = await prisma.user.count();
    const requestCount = await prisma.request.count();
    const materialCount = await prisma.material.count({ where: { isActive: true } });
    data = { pendingPrincipal, recentAll, userCount, requestCount, materialCount };
  }

  res.render(`${rolePath(role)}/dashboard`, {
    title: 'Dashboard',
    ...data
  });
});

function rolePath(role) {
  const map = {
    TEACHER: 'teacher',
    HOF: 'hof',
    PROCUREMENT: 'procurement',
    CO_PRINCIPAL: 'principal'
  };
  return map[role] || 'shared';
}

module.exports = router;
