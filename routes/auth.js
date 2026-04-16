const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../config/db');
const audit = require('../services/audit');

const router = express.Router();

// GET /auth/login
router.get('/login', (req, res) => {
  if (req.session && req.session.userId) return res.redirect('/dashboard');
  res.render('shared/login', { title: 'Sign In', error: null });
});

// POST /auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.render('shared/login', { title: 'Sign In', error: 'Email and password required.' });
  }

  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  if (!user) {
    return res.render('shared/login', { title: 'Sign In', error: 'Invalid email or password.' });
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return res.render('shared/login', { title: 'Sign In', error: 'Invalid email or password.' });
  }

  req.session.regenerate((err) => {
    if (err) {
      console.error('Session regeneration failed', err);
      return res.status(500).render('shared/error', {
        user: null,
        title: 'Server Error',
        message: 'Unable to create session.'
      });
    }

    req.session.userId = user.id;
    req.session.role = user.role;
    req.session.name = user.name;

    audit.log(user.id, 'LOGIN', 'User', user.id)
      .then(() => res.redirect('/dashboard'))
      .catch((auditErr) => {
        console.error('Audit log failed', auditErr);
        res.redirect('/dashboard');
      });
  });
});

// POST /auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/auth/login'));
});

module.exports = router;
