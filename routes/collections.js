const express = require('express');
const prisma = require('../config/db');
const requireAuth = require('../middleware/requireAuth');
const stock = require('../services/stock');
const notifications = require('../services/notifications');
const audit = require('../services/audit');

const router = express.Router();

// GET /collections/confirm/:requestId  — pickup confirmation page
router.get('/confirm/:requestId', requireAuth, async (req, res) => {
  const requestId = parseInt(req.params.requestId);
  if (isNaN(requestId)) {
    return res.status(400).render('shared/error', { user: req.user, title: 'Invalid ID', message: 'Invalid request ID.' });
  }

  const request = await prisma.request.findUnique({
    where: { id: requestId },
    include: {
      teacher: true,
      items: { include: { material: true, collections: true } }
    }
  });

  if (!request) {
    return res.status(404).render('shared/error', { user: req.user, title: 'Not found', message: 'Request not found.' });
  }

  // Authorization check: only the teacher, their HOF, or procurement/principal can collect
  const isAuthorized =
    req.user.id === request.teacherId ||
    (req.user.role === 'HOF' && req.user.facultyId === request.facultyId) ||
    ['PROCUREMENT', 'CO_PRINCIPAL'].includes(req.user.role);

  if (!isAuthorized) {
    return res.status(403).render('shared/error', {
      user: req.user, title: 'Forbidden',
      message: 'You do not have permission to collect this request.'
    });
  }

  if (request.status !== 'READY_FOR_PICKUP') {
    return res.status(400).render('shared/error', { user: req.user, title: 'Not ready', message: 'This request is not ready for pickup.' });
  }

  const pin = String(requestId).padStart(4, '0') + String(request.teacherId).padStart(4, '0');
  res.render('shared/collection-confirm', {
    title: `Collect Request #${requestId}`,
    request,
    pin
  });
});

// POST /collections/confirm/:requestId  — log pickup
router.post('/confirm/:requestId', requireAuth, async (req, res) => {
  const requestId = parseInt(req.params.requestId);
  if (isNaN(requestId)) {
    return res.status(400).render('shared/error', { user: req.user, title: 'Invalid ID', message: 'Invalid request ID.' });
  }

  const { pin, quantities } = req.body;

  try {
    const request = await prisma.request.findUnique({
      where: { id: requestId },
      include: { items: { include: { material: true } }, teacher: true }
    });

    if (!request) {
      return res.status(404).render('shared/error', { user: req.user, title: 'Not found', message: 'Request not found.' });
    }

    // Authorization check
    const isAuthorized =
      req.user.id === request.teacherId ||
      (req.user.role === 'HOF' && req.user.facultyId === request.facultyId) ||
      ['PROCUREMENT', 'CO_PRINCIPAL'].includes(req.user.role);

    if (!isAuthorized) {
      return res.status(403).render('shared/error', {
        user: req.user, title: 'Forbidden',
        message: 'You do not have permission to collect this request.'
      });
    }

    if (request.status !== 'READY_FOR_PICKUP') {
      return res.status(400).render('shared/error', { user: req.user, title: 'Not ready', message: 'This request is not ready for pickup.' });
    }

    const expectedPin = String(requestId).padStart(4, '0') + String(request.teacherId).padStart(4, '0');
    const pinOk = pin === expectedPin;

    // Use transaction for atomicity
    await prisma.$transaction(async (tx) => {
      for (const item of request.items) {
        const qty = quantities && quantities[item.id]
          ? parseInt(quantities[item.id])
          : (item.quantityApproved || item.quantityRequested);

        if (qty < 1 || qty > 10000) continue; // Add upper limit

        const collection = await tx.collection.create({
          data: {
            requestItemId: item.id,
            collectedById: request.teacherId,
            handedOverById: req.user.id,
            quantity: qty,
            pinConfirmed: pinOk,
            pin: expectedPin
          }
        });

        // Move stock out
        if (item.materialId) {
          await tx.stockMovement.create({
            data: {
              materialId: item.materialId,
              delta: -qty,
              reason: 'COLLECTION',
              referenceId: collection.id,
              performedById: req.user.id
            }
          });

          await tx.material.update({
            where: { id: item.materialId },
            data: { stockQty: { increment: -qty } }
          });
        }

        // Create loan if returnable
        if (item.material && item.material.isReturnable) {
          const dueDate = new Date();
          dueDate.setDate(dueDate.getDate() + (item.material.defaultLoanDays || 7));
          await tx.loan.create({
            data: { collectionId: collection.id, dueDate }
          });
        }
      }

      await tx.request.update({
        where: { id: requestId },
        data: { status: 'COLLECTED' }
      });
    });

    await audit.log(req.user.id, 'COLLECT', 'Request', requestId, { pinOk });
    await notifications.notify(request.teacherId, 'COLLECTED', `Request #${requestId} has been collected. Thank you!`, requestId);

    res.redirect(`/requests/${requestId}`);
  } catch (err) {
    console.error('Collection error:', err);
    return res.status(500).render('shared/error', {
      user: req.user,
      title: 'Server Error',
      message: 'Failed to process collection. Please try again.'
    });
  }
});

// GET /collections/loans — overdue returnable items
router.get('/loans', requireAuth, async (req, res) => {
  const now = new Date();
  const loans = await prisma.loan.findMany({
    where: { returnedAt: null, dueDate: { lt: now } },
    include: {
      collection: {
        include: {
          collectedBy: true,
          requestItem: { include: { material: true, request: { include: { faculty: true } } } }
        }
      }
    },
    orderBy: { dueDate: 'asc' }
  });
  res.render('shared/loans-overdue', { title: 'Overdue Loans', loans });
});

// POST /collections/loans/:loanId/return
router.post('/loans/:loanId/return', requireAuth, async (req, res) => {
  const loanId = parseInt(req.params.loanId);
  const { condition, note } = req.body;

  const loan = await prisma.loan.findUnique({
    where: { id: loanId },
    include: { collection: { include: { requestItem: { include: { material: true } } } } }
  });
  if (!loan || loan.returnedAt) return res.status(400).json({ error: 'Already returned or not found' });

  await prisma.loan.update({
    where: { id: loanId },
    data: { returnedAt: new Date(), conditionOnReturn: condition || 'GOOD', note: note || '' }
  });

  // Return stock if in good condition
  const mat = loan.collection.requestItem.material;
  if (mat && condition !== 'LOST') {
    await stock.move(mat.id, loan.collection.quantity, 'RETURN', loanId, req.user.id);
  }

  await audit.log(req.user.id, 'RETURN_ITEM', 'Loan', loanId, { condition });
  res.redirect('/collections/loans');
});

module.exports = router;
