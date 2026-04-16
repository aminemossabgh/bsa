function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session || !req.session.userId) {
      return res.redirect('/auth/login');
    }
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).render('shared/error', {
        user: res.locals.user,
        title: 'Access Denied',
        message: `This page requires one of these roles: ${roles.join(', ')}`
      });
    }
    next();
  };
}

module.exports = requireRole;
