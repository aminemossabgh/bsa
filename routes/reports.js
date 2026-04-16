const express = require('express');
const prisma = require('../config/db');
const requireRole = require('../middleware/requireRole');

const router = express.Router();

router.get('/', requireRole('PROCUREMENT', 'CO_PRINCIPAL'), async (req, res) => {
  // Top requested materials
  const topItems = await prisma.requestItem.groupBy({
    by: ['materialId'],
    _sum: { quantityRequested: true },
    orderBy: { _sum: { quantityRequested: 'desc' } },
    take: 10,
    where: { materialId: { not: null } }
  });

  const topMaterials = await Promise.all(
    topItems.map(async (t) => {
      const mat = await prisma.material.findUnique({ where: { id: t.materialId } });
      return { name: mat ? mat.name : 'Unknown', total: t._sum.quantityRequested };
    })
  );

  // Spend per faculty
  const requests = await prisma.request.findMany({
    where: { status: { notIn: ['DRAFT', 'REJECTED'] } },
    include: { faculty: true }
  });
  const spendByFaculty = {};
  for (const r of requests) {
    const name = r.faculty ? r.faculty.name : 'Unknown';
    spendByFaculty[name] = (spendByFaculty[name] || 0) + r.totalEstimatedCost;
  }

  // Request status counts
  const statusCounts = await prisma.request.groupBy({
    by: ['status'],
    _count: { id: true }
  });

  // Avg approval time (submitted → approved)
  const approved = await prisma.request.findMany({
    where: { status: { in: ['APPROVED', 'COLLECTING', 'COLLECTED', 'CLOSED'] } },
    include: { approvals: true }
  });
  let totalMs = 0, count = 0;
  for (const r of approved) {
    const lastApproval = r.approvals[r.approvals.length - 1];
    if (lastApproval) {
      totalMs += lastApproval.decidedAt.getTime() - r.createdAt.getTime();
      count++;
    }
  }
  const avgApprovalHours = count > 0 ? Math.round(totalMs / count / 1000 / 3600) : 0;

  res.render('shared/reports', {
    title: 'Reports & Analytics',
    topMaterials,
    spendByFaculty,
    statusCounts,
    avgApprovalHours
  });
});

module.exports = router;
