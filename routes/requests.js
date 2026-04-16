const express = require('express');
const prisma = require('../config/db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const notifications = require('../services/notifications');
const audit = require('../services/audit');
const qrService = require('../services/qr');

const router = express.Router();

// ── Helper: parse items from qs (can be sparse array OR plain object) ──────────
function parseItems(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (typeof raw === 'object') return Object.values(raw).filter(Boolean);
  return [];
}

// ── Helper: parse quantities object from qs ────────────────────────────────────
function parseQuantities(raw) {
  if (!raw) return {};
  if (Array.isArray(raw)) {
    // sparse array — convert to { id: qty } map, skipping holes
    const out = {};
    raw.forEach((val, idx) => { if (val !== undefined && val !== null) out[idx] = val; });
    return out;
  }
  return raw; // plain object already
}

// ── GET /requests ─────────────────────────────────────────────────────────────
router.get('/', requireAuth, async (req, res) => {
  const { status } = req.query;
  let where = {};
  const role = req.user.role;

  if (role === 'TEACHER') {
    where.teacherId = req.user.id;
  } else if (role === 'HOF') {
    where.facultyId = req.user.facultyId;
  }
  // PROCUREMENT and CO_PRINCIPAL see all

  if (status) where.status = status;

  const requests = await prisma.request.findMany({
    where,
    include: {
      teacher: true,
      faculty: true,
      items: { include: { material: true } },
      approvals: { include: { reviewer: true } }
    },
    orderBy: { updatedAt: 'desc' }
  });

  res.render('shared/requests-list', {
    title: 'Requests',
    requests,
    filterStatus: status || ''
  });
});

// ── GET /requests/new ─────────────────────────────────────────────────────────
router.get('/new', requireRole('TEACHER', 'HOF'), async (req, res) => {
  const materials = await prisma.material.findMany({
    where: { isActive: true },
    include: { category: true },
    orderBy: { name: 'asc' }
  });
  res.render('teacher/request-new', { title: 'New Request', materials, error: null });
});

// ── POST /requests ────────────────────────────────────────────────────────────
router.post('/', requireRole('TEACHER', 'HOF'), async (req, res) => {
  const MAX_QUANTITY = 10000;
  const MIN_QUANTITY = 1;
  const MAX_JUSTIFICATION_LENGTH = 1000;
  const MAX_ITEM_NAME_LENGTH = 200;

  const { justification, priority, neededBy } = req.body;

  // Validate inputs
  if (justification && justification.length > MAX_JUSTIFICATION_LENGTH) {
    return reRender('Justification is too long (max 1000 characters).');
  }

  if (priority && !['LOW', 'NORMAL', 'HIGH', 'URGENT'].includes(priority)) {
    return reRender('Invalid priority level.');
  }

  if (neededBy) {
    const neededDate = new Date(neededBy);
    const now = new Date();
    if (isNaN(neededDate.getTime()) || neededDate < now) {
      return reRender('Needed by date must be in the future.');
    }
  }

  // qs can give us a sparse array OR a plain object — normalise either
  const itemList = parseItems(req.body.items);

  const reRender = async (error) => {
    const materials = await prisma.material.findMany({
      where: { isActive: true }, include: { category: true }, orderBy: { name: 'asc' }
    });
    res.render('teacher/request-new', { title: 'New Request', materials, error });
  };

  if (itemList.length === 0) {
    return reRender('Add at least one item to your request.');
  }

  const teacher = req.user;
  let totalCost = 0;
  const itemData = [];

  for (const item of itemList) {
    if (!item || !item.quantityRequested) continue;

    let qty = parseInt(item.quantityRequested);
    if (isNaN(qty) || qty < MIN_QUANTITY || qty > MAX_QUANTITY) {
      return reRender(`Quantity must be between ${MIN_QUANTITY} and ${MAX_QUANTITY}.`);
    }

    const materialId = item.materialId ? parseInt(item.materialId) : null;
    let unitPrice = 0;

    if (materialId) {
      const mat = await prisma.material.findUnique({ where: { id: materialId } });
      if (mat) {
        unitPrice = mat.unitPrice || 0;

        // Duplicate check: same teacher, same material, active pending request
        const dup = await prisma.requestItem.findFirst({
          where: {
            materialId,
            request: {
              teacherId: teacher.id,
              status: { notIn: ['REJECTED', 'CLOSED', 'COLLECTED'] }
            }
          }
        });
        if (dup) {
          return reRender(`You already have a pending request for "${mat.name}". Wait for it to resolve before requesting again.`);
        }
      }
    } else {
      // Custom item — validate custom name and price
      if (!item.customName || item.customName.trim().length === 0 || item.customName.length > MAX_ITEM_NAME_LENGTH) {
        return reRender('Custom item name is required and must be less than 200 characters.');
      }
      unitPrice = parseFloat(item.unitPrice) || 0;
      if (unitPrice < 0) {
        return reRender('Unit price cannot be negative.');
      }
    }

    totalCost += unitPrice * qty;
    itemData.push({
      materialId: materialId || null,
      customName: item.customName ? item.customName.trim() : null,
      quantityRequested: qty,
      unitPriceAtRequest: unitPrice,
      note: item.note ? item.note.trim().substring(0, 500) : '' // Limit note length
    });
  }

  if (itemData.length === 0) {
    return reRender('Add at least one valid item with a quantity ≥ 1.');
  }

  try {
    const request = await prisma.request.create({
      data: {
        teacherId: teacher.id,
        facultyId: teacher.facultyId,
        status: 'PENDING_HOF',
        priority: priority || 'NORMAL',
        neededBy: neededBy ? new Date(neededBy) : null,
        justification: justification || '',
        totalEstimatedCost: totalCost,
        items: { create: itemData }
      }
    });

    await audit.log(teacher.id, 'SUBMIT_REQUEST', 'Request', request.id, { priority });

    // Notify HoFs in teacher's faculty
    const hofs = await prisma.user.findMany({
      where: { role: 'HOF', facultyId: teacher.facultyId }
    });
    for (const hof of hofs) {
      await notifications.notify(
        hof.id, 'NEW_REQUEST',
        `New ${priority === 'URGENT' ? '🚨 URGENT ' : ''}request from ${teacher.name} needs your review.`,
        request.id
      );
    }

    res.redirect(`/requests/${request.id}`);
  } catch (err) {
    console.error('Request submit error:', err);
    return reRender('Failed to submit request. Please try again.');
  }
});

// ── GET /requests/:id ─────────────────────────────────────────────────────────
router.get('/:id', requireAuth, async (req, res) => {
  const id = parseInt(req.params.id);
  const request = await prisma.request.findUnique({
    where: { id },
    include: {
      teacher: true,
      faculty: true,
      items: { include: { material: true, collections: true } },
      approvals: { include: { reviewer: true }, orderBy: { decidedAt: 'asc' } }
    }
  });

  if (!request) {
    return res.status(404).render('shared/error', {
      user: req.user, title: '404', message: 'Request not found.'
    });
  }

  // Teachers can only see their own
  if (req.user.role === 'TEACHER' && request.teacherId !== req.user.id) {
    return res.status(403).render('shared/error', {
      user: req.user, title: 'Forbidden', message: 'Not your request.'
    });
  }

  // Generate pickup QR if ready
  let pickupQrDataUrl = null;
  if (request.status === 'READY_FOR_PICKUP') {
    try {
      const pin = String(request.id).padStart(4, '0') + String(request.teacherId).padStart(4, '0');
      pickupQrDataUrl = await qrService.generateDataURL({ type: 'pickup', requestId: id, pin });
    } catch (e) { /* non-fatal */ }
  }

  res.render('shared/request-detail', {
    title: `Request #${id}`,
    request,
    pickupQrDataUrl,
    canApproveHof:        req.user.role === 'HOF'          && request.status === 'PENDING_HOF',
    canApproveProcurement:req.user.role === 'PROCUREMENT'   && request.status === 'PENDING_PROCUREMENT',
    canApprovePrincipal:  req.user.role === 'CO_PRINCIPAL'  && request.status === 'PENDING_PRINCIPAL',
    canMarkPurchased:     req.user.role === 'PROCUREMENT'   && request.status === 'APPROVED',
    canMarkReady:         req.user.role === 'PROCUREMENT'   && request.status === 'PURCHASING',
    canCollect:           request.status === 'READY_FOR_PICKUP',
    canReject:
      ['HOF', 'PROCUREMENT', 'CO_PRINCIPAL'].includes(req.user.role) &&
      ['PENDING_HOF', 'PENDING_PROCUREMENT', 'PENDING_PRINCIPAL'].includes(request.status)
  });
});

// ── POST /requests/:id/approve/hof ────────────────────────────────────────────
router.post('/:id/approve/hof', requireRole('HOF'), async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    const { comment } = req.body;
    const quantities = parseQuantities(req.body.quantities);

    const request = await prisma.request.findUnique({
      where: { id },
      include: { teacher: true, items: { include: { material: true } } }
    });
    if (!request || request.status !== 'PENDING_HOF') {
      return res.status(409).render('shared/error', {
        user: req.user, title: 'Invalid Action',
        message: 'This request is not in the right state for HoF approval.'
      });
    }

    // Per-item quantity approval
    if (Object.keys(quantities).length > 0) {
      for (const item of request.items) {
        const rawQty = quantities[item.id];
        const approvedQty = rawQty !== undefined ? (parseInt(rawQty) || 0) : item.quantityRequested;
        const lineStatus =
          approvedQty === 0                     ? 'REJECTED' :
          approvedQty < item.quantityRequested  ? 'PARTIAL'  : 'APPROVED';
        await prisma.requestItem.update({
          where: { id: item.id },
          data: { quantityApproved: approvedQty, lineStatus }
        });
      }
    } else {
      // Auto-approve all at full quantity
      for (const item of request.items) {
        await prisma.requestItem.update({
          where: { id: item.id },
          data: { quantityApproved: item.quantityRequested, lineStatus: 'APPROVED' }
        });
      }
    }

    await prisma.request.update({ where: { id }, data: { status: 'PENDING_PROCUREMENT' } });
    await prisma.approval.create({
      data: { requestId: id, stage: 'HOF', reviewerId: req.user.id, decision: 'APPROVED', comment: comment || '' }
    });
    await audit.log(req.user.id, 'APPROVE_HOF', 'Request', id);

    await notifications.notifyRole(
      'PROCUREMENT', 'PENDING_PROCUREMENT',
      `Request #${id} from ${request.teacher.name} is ready for Procurement review.`, id
    );
    await notifications.notify(
      request.teacherId, 'STATUS_UPDATE',
      `Your request #${id} has been approved by HoF and forwarded to Procurement.`, id
    );

    res.redirect(`/requests/${id}`);
  } catch (err) {
    console.error('approve/hof error:', err);
    res.status(500).render('shared/error', {
      user: req.user, title: 'Server Error', message: 'Could not process approval. ' + err.message
    });
  }
});

// ── POST /requests/:id/approve/procurement ────────────────────────────────────
router.post('/:id/approve/procurement', requireRole('PROCUREMENT'), async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    const { comment } = req.body;
    const quantities = parseQuantities(req.body.quantities);

    const request = await prisma.request.findUnique({
      where: { id },
      include: { items: { include: { material: true } } }
    });
    if (!request || request.status !== 'PENDING_PROCUREMENT') {
      return res.status(409).render('shared/error', {
        user: req.user, title: 'Invalid Action',
        message: 'This request is not awaiting Procurement review.'
      });
    }

    // Per-item quantity adjustment (can only go equal or below HoF-approved)
    for (const item of request.items) {
      const hofApproved = item.quantityApproved > 0 ? item.quantityApproved : item.quantityRequested;
      const rawQty = quantities[item.id];
      const approvedQty = rawQty !== undefined
        ? Math.min(parseInt(rawQty) || 0, hofApproved)
        : hofApproved;
      const lineStatus =
        approvedQty === 0                     ? 'REJECTED' :
        approvedQty < item.quantityRequested  ? 'PARTIAL'  : 'APPROVED';
      await prisma.requestItem.update({
        where: { id: item.id },
        data: { quantityApproved: approvedQty, lineStatus }
      });
    }

    await prisma.request.update({ where: { id }, data: { status: 'PENDING_PRINCIPAL' } });
    await prisma.approval.create({
      data: { requestId: id, stage: 'PROCUREMENT', reviewerId: req.user.id, decision: 'APPROVED', comment: comment || '' }
    });
    await audit.log(req.user.id, 'APPROVE_PROCUREMENT', 'Request', id);

    await notifications.notifyRole(
      'CO_PRINCIPAL', 'PENDING_PRINCIPAL',
      `Request #${id} needs your final approval.`, id
    );
    await notifications.notify(
      request.teacherId, 'STATUS_UPDATE',
      `Your request #${id} has passed Procurement review and is awaiting the Co-Principal's final approval.`, id
    );

    res.redirect(`/requests/${id}`);
  } catch (err) {
    console.error('approve/procurement error:', err);
    res.status(500).render('shared/error', {
      user: req.user, title: 'Server Error', message: 'Could not process approval. ' + err.message
    });
  }
});

// ── POST /requests/:id/approve/principal ──────────────────────────────────────
router.post('/:id/approve/principal', requireRole('CO_PRINCIPAL'), async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    const { comment } = req.body;
    const request = await prisma.request.findUnique({
      where: { id }, include: { teacher: true }
    });
    if (!request || request.status !== 'PENDING_PRINCIPAL') {
      return res.status(409).render('shared/error', {
        user: req.user, title: 'Invalid Action',
        message: 'This request is not awaiting your approval.'
      });
    }

    await prisma.request.update({ where: { id }, data: { status: 'APPROVED' } });
    await prisma.approval.create({
      data: { requestId: id, stage: 'PRINCIPAL', reviewerId: req.user.id, decision: 'APPROVED', comment: comment || '' }
    });
    await audit.log(req.user.id, 'APPROVE_PRINCIPAL', 'Request', id);

    await notifications.notifyRole(
      'PROCUREMENT', 'APPROVED',
      `Request #${id} has final approval. Proceed with purchase.`, id
    );
    await notifications.notify(
      request.teacherId, 'APPROVED',
      `🎉 Your request #${id} has been fully approved! Procurement will purchase and notify you when items are ready.`, id
    );

    res.redirect(`/requests/${id}`);
  } catch (err) {
    console.error('approve/principal error:', err);
    res.status(500).render('shared/error', {
      user: req.user, title: 'Server Error', message: 'Could not process approval. ' + err.message
    });
  }
});

// ── POST /requests/:id/reject ─────────────────────────────────────────────────
router.post('/:id/reject', requireRole('HOF', 'PROCUREMENT', 'CO_PRINCIPAL'), async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    const { comment } = req.body;
    const request = await prisma.request.findUnique({ where: { id } });
    if (!request || !['PENDING_HOF', 'PENDING_PROCUREMENT', 'PENDING_PRINCIPAL'].includes(request.status)) {
      return res.status(409).render('shared/error', {
        user: req.user, title: 'Invalid Action', message: 'Cannot reject at this stage.'
      });
    }

    const stage = request.status.replace('PENDING_', '');
    await prisma.request.update({ where: { id }, data: { status: 'REJECTED' } });
    await prisma.approval.create({
      data: { requestId: id, stage, reviewerId: req.user.id, decision: 'REJECTED', comment: comment || '' }
    });
    await audit.log(req.user.id, 'REJECT_REQUEST', 'Request', id, { reason: comment });

    await notifications.notify(
      request.teacherId, 'REJECTED',
      `Your request #${id} was rejected by ${req.user.name}. ${comment ? 'Reason: ' + comment : ''}`, id
    );

    res.redirect(`/requests/${id}`);
  } catch (err) {
    console.error('reject error:', err);
    res.status(500).render('shared/error', {
      user: req.user, title: 'Server Error', message: 'Could not reject request. ' + err.message
    });
  }
});

// ── POST /requests/:id/mark-purchased ────────────────────────────────────────
router.post('/:id/mark-purchased', requireRole('PROCUREMENT'), async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    const request = await prisma.request.findUnique({ where: { id } });
    if (!request || request.status !== 'APPROVED') {
      return res.status(409).render('shared/error', {
        user: req.user, title: 'Invalid Action', message: 'Request is not in APPROVED state.'
      });
    }
    await prisma.request.update({ where: { id }, data: { status: 'PURCHASING' } });
    await audit.log(req.user.id, 'MARK_PURCHASING', 'Request', id);
    await notifications.notify(
      request.teacherId, 'STATUS_UPDATE',
      `Items for request #${id} are being purchased.`, id
    );
    res.redirect(`/requests/${id}`);
  } catch (err) {
    console.error('mark-purchased error:', err);
    res.status(500).render('shared/error', {
      user: req.user, title: 'Server Error', message: err.message
    });
  }
});

// ── POST /requests/:id/mark-ready ─────────────────────────────────────────────
router.post('/:id/mark-ready', requireRole('PROCUREMENT'), async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    const request = await prisma.request.findUnique({ where: { id } });
    if (!request || request.status !== 'PURCHASING') {
      return res.status(409).render('shared/error', {
        user: req.user, title: 'Invalid Action', message: 'Request is not in PURCHASING state.'
      });
    }
    await prisma.request.update({ where: { id }, data: { status: 'READY_FOR_PICKUP' } });
    await audit.log(req.user.id, 'MARK_READY', 'Request', id);

    const pin = String(id).padStart(4, '0') + String(request.teacherId).padStart(4, '0');
    await notifications.notify(
      request.teacherId, 'READY_FOR_PICKUP',
      `✅ Your items for request #${id} are ready for collection! Visit Procurement with PIN: ${pin}`, id
    );
    res.redirect(`/requests/${id}`);
  } catch (err) {
    console.error('mark-ready error:', err);
    res.status(500).render('shared/error', {
      user: req.user, title: 'Server Error', message: err.message
    });
  }
});

module.exports = router;
