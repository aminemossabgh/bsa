const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../config/db');
const requireRole = require('../middleware/requireRole');
const audit = require('../services/audit');

const router = express.Router();

// GET /admin/users
router.get('/users', requireRole('CO_PRINCIPAL'), async (req, res) => {
  const users = await prisma.user.findMany({ include: { faculty: true }, orderBy: { name: 'asc' } });
  const faculties = await prisma.faculty.findMany();
  res.render('principal/users', { title: 'Manage Users', users, faculties, error: null });
});

// POST /admin/users
router.post('/users', requireRole('CO_PRINCIPAL'), async (req, res) => {
  const { name, email, password, role, facultyId } = req.body;
  const faculties = await prisma.faculty.findMany();

  if (!name || !email || !password || !role) {
    const users = await prisma.user.findMany({ include: { faculty: true }, orderBy: { name: 'asc' } });
    return res.render('principal/users', { title: 'Manage Users', users, faculties, error: 'All fields required.' });
  }

  const exists = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (exists) {
    const users = await prisma.user.findMany({ include: { faculty: true }, orderBy: { name: 'asc' } });
    return res.render('principal/users', { title: 'Manage Users', users, faculties, error: 'Email already in use.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      name,
      email: email.toLowerCase(),
      passwordHash,
      role,
      facultyId: facultyId ? parseInt(facultyId) : null
    }
  });

  await audit.log(req.user.id, 'CREATE_USER', 'User', user.id, { name, role });
  res.redirect('/admin/users');
});

// POST /admin/users/:id/delete
router.post('/users/:id/delete', requireRole('CO_PRINCIPAL'), async (req, res) => {
  const id = parseInt(req.params.id);
  if (id === req.user.id) return res.redirect('/admin/users');
  // Soft "deactivate" not implemented in schema — just note in audit
  await audit.log(req.user.id, 'DELETE_USER', 'User', id);
  await prisma.user.delete({ where: { id } }).catch(() => {});
  res.redirect('/admin/users');
});

// GET /admin/faculties
router.get('/faculties', requireRole('CO_PRINCIPAL'), async (req, res) => {
  const faculties = await prisma.faculty.findMany({ orderBy: { name: 'asc' } });
  res.render('principal/faculties', { title: 'Faculties', faculties });
});

// POST /admin/faculties
router.post('/faculties', requireRole('CO_PRINCIPAL'), async (req, res) => {
  const { name, storageRoomLocation } = req.body;
  if (name) {
    await prisma.faculty.create({ data: { name, storageRoomLocation: storageRoomLocation || '' } });
  }
  res.redirect('/admin/faculties');
});

// GET /admin/audit-log
router.get('/audit-log', requireRole('CO_PRINCIPAL', 'PROCUREMENT'), async (req, res) => {
  const logs = await prisma.auditLog.findMany({
    include: { user: true },
    orderBy: { createdAt: 'desc' },
    take: 200
  });
  res.render('shared/audit-log', { title: 'Audit Log', logs });
});

module.exports = router;
