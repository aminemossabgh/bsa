const express = require('express');
const prisma = require('../config/db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const stock = require('../services/stock');
const qrService = require('../services/qr');
const audit = require('../services/audit');
const upload = require('../services/upload');

const router = express.Router();

// Helper function to validate image URLs
function isValidImageUrl(url) {
  try {
    const urlObj = new URL(url);
    // Check for common image extensions
    const imageExtensions = /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i;
    // Reject common search engine URLs
    const searchPatterns = /(bing\.com|google\.com|search\?|view=detail|mediaurl=|cdnurl=)/i;
    
    return imageExtensions.test(urlObj.pathname) && !searchPatterns.test(url);
  } catch {
    return false;
  }
}

// GET /catalog — browse with search & category filter
router.get('/', requireAuth, async (req, res) => {
  const { q, category, lowStock } = req.query;
  const where = { isActive: true };

  if (category) where.categoryId = parseInt(category);

  let materials = await prisma.material.findMany({
    where,
    include: { category: true },
    orderBy: { name: 'asc' }
  });

  // Case-insensitive search in JavaScript
  if (q) {
    materials = materials.filter(m => m.name.toLowerCase().includes(q.toLowerCase()));
  }

  if (lowStock === '1') {
    materials = materials.filter(m => m.stockQty <= m.minStockAlert);
  }

  const categories = await prisma.category.findMany({ orderBy: { name: 'asc' } });

  res.render('shared/catalog', {
    title: 'Materials Catalog',
    materials,
    categories,
    q: q || '',
    selectedCategory: category || '',
    lowStock: lowStock === '1'
  });
});

// GET /catalog/new  (procurement/principal only)
router.get('/new', requireRole('PROCUREMENT', 'CO_PRINCIPAL'), async (req, res) => {
  const categories = await prisma.category.findMany({ orderBy: { name: 'asc' } });
  res.render('procurement/catalog-form', { title: 'Add Material', material: null, categories, error: null });
});

// POST /catalog
router.post('/', requireRole('PROCUREMENT', 'CO_PRINCIPAL'), upload.single('imageFile'), async (req, res) => {
  const { name, categoryId, unit, unitPrice, stockQty, minStockAlert, storageLocation, isReturnable, defaultLoanDays, imageUrl } = req.body;
  const categories = await prisma.category.findMany({ orderBy: { name: 'asc' } });

  if (!name) {
    return res.render('procurement/catalog-form', { title: 'Add Material', material: null, categories, error: 'Name is required.' });
  }

  const requestedImageUrl = imageUrl ? imageUrl.trim() : '';
  
  // Validate URL is a direct image link
  if (requestedImageUrl && !isValidImageUrl(requestedImageUrl)) {
    return res.render('procurement/catalog-form', { 
      title: 'Add Material', 
      material: null, 
      categories, 
      error: 'Please provide a direct image URL (right-click image → Copy image address). Search page URLs are not supported.' 
    });
  }

  const initQty = parseInt(stockQty) || 0;
  // Use uploaded image if available, otherwise use URL
  let finalImageUrl = requestedImageUrl;
  if (req.file) {
    finalImageUrl = `/uploads/items/${req.file.filename}`;
  }

  const material = await prisma.material.create({
    data: {
      name,
      categoryId: categoryId ? parseInt(categoryId) : null,
      unit: unit || 'pcs',
      unitPrice: parseFloat(unitPrice) || 0,
      stockQty: initQty,
      minStockAlert: parseInt(minStockAlert) || 5,
      storageLocation: storageLocation || '',
      isReturnable: isReturnable === 'on',
      defaultLoanDays: parseInt(defaultLoanDays) || 7,
      imageUrl: finalImageUrl
    }
  });

  // Generate QR
  const qrUrl = await qrService.generateMaterialQR(material.id, material.name);
  await prisma.material.update({ where: { id: material.id }, data: { qrCode: qrUrl } });

  // Initial stock movement
  if (initQty > 0) {
    await stock.move(material.id, initQty, 'INITIAL', material.id, req.user.id);
  }

  await audit.log(req.user.id, 'CREATE_MATERIAL', 'Material', material.id, { name });
  res.redirect('/catalog');
});

// GET /catalog/:id/edit
router.get('/:id/edit', requireRole('PROCUREMENT', 'CO_PRINCIPAL'), async (req, res) => {
  const material = await prisma.material.findUnique({
    where: { id: parseInt(req.params.id) },
    include: { category: true }
  });
  if (!material) return res.redirect('/catalog');
  const categories = await prisma.category.findMany({ orderBy: { name: 'asc' } });
  res.render('procurement/catalog-form', { title: 'Edit Material', material, categories, error: null });
});

// POST /catalog/:id/edit
router.post('/:id/edit', requireRole('PROCUREMENT', 'CO_PRINCIPAL'), upload.single('imageFile'), async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, categoryId, unit, unitPrice, minStockAlert, storageLocation, isReturnable, defaultLoanDays, imageUrl, keepCurrentImage } = req.body;
  
  const current = await prisma.material.findUnique({ where: { id } });
  if (!current) return res.redirect('/catalog');

  const requestedImageUrl = imageUrl ? imageUrl.trim() : '';
  let finalImageUrl = current.imageUrl;

  // Validate URL is a direct image link
  if (requestedImageUrl && !isValidImageUrl(requestedImageUrl)) {
    const categories = await prisma.category.findMany({ orderBy: { name: 'asc' } });
    return res.render('procurement/catalog-form', { 
      title: 'Edit Material', 
      material: current, 
      categories, 
      error: 'Please provide a direct image URL (right-click image → Copy image address). Search page URLs are not supported.' 
    });
  }

  if (req.file) {
    finalImageUrl = `/uploads/items/${req.file.filename}`;
  } else if (requestedImageUrl) {
    finalImageUrl = requestedImageUrl;
  } else if (keepCurrentImage !== 'on') {
    finalImageUrl = null;
  }

  await prisma.material.update({
    where: { id },
    data: {
      name,
      categoryId: categoryId ? parseInt(categoryId) : null,
      unit: unit || 'pcs',
      unitPrice: parseFloat(unitPrice) || 0,
      minStockAlert: parseInt(minStockAlert) || 5,
      storageLocation: storageLocation || '',
      isReturnable: isReturnable === 'on',
      defaultLoanDays: parseInt(defaultLoanDays) || 7,
      imageUrl: finalImageUrl
    }
  });
  await audit.log(req.user.id, 'UPDATE_MATERIAL', 'Material', id, { name });
  res.redirect('/catalog');
});

// POST /catalog/:id/delete (soft delete)
router.post('/:id/delete', requireRole('PROCUREMENT', 'CO_PRINCIPAL'), async (req, res) => {
  const id = parseInt(req.params.id);
  await prisma.material.update({ where: { id }, data: { isActive: false } });
  await audit.log(req.user.id, 'DELETE_MATERIAL', 'Material', id);
  res.redirect('/catalog');
});

// POST /catalog/:id/adjust-stock
router.post('/:id/adjust-stock', requireRole('PROCUREMENT', 'CO_PRINCIPAL'), async (req, res) => {
  const id = parseInt(req.params.id);
  const { delta, reason } = req.body;
  await stock.move(id, parseInt(delta), reason || 'ADJUSTMENT', null, req.user.id);
  await audit.log(req.user.id, 'ADJUST_STOCK', 'Material', id, { delta, reason });
  res.redirect('/catalog');
});

// GET /catalog/:id/qr
router.get('/:id/qr', requireAuth, async (req, res) => {
  const material = await prisma.material.findUnique({ where: { id: parseInt(req.params.id) } });
  if (!material) return res.status(404).send('Not found');
  let qrUrl = material.qrCode;
  if (!qrUrl) {
    qrUrl = await qrService.generateMaterialQR(material.id, material.name);
    await prisma.material.update({ where: { id: material.id }, data: { qrCode: qrUrl } });
  }
  res.render('shared/qr-print', { title: `QR — ${material.name}`, material, qrUrl });
});

// GET /catalog/categories
router.get('/categories', requireRole('PROCUREMENT', 'CO_PRINCIPAL'), async (req, res) => {
  const categories = await prisma.category.findMany({ orderBy: { name: 'asc' } });
  res.render('procurement/categories', { title: 'Categories', categories });
});

// POST /catalog/categories
router.post('/categories', requireRole('PROCUREMENT', 'CO_PRINCIPAL'), async (req, res) => {
  const { name } = req.body;
  if (name) {
    await prisma.category.upsert({ where: { name }, create: { name }, update: {} });
  }
  res.redirect('/catalog/categories');
});

module.exports = router;
