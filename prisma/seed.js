const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Generate a random password for demo accounts
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD ||
    require('crypto').randomBytes(8).toString('hex');

  console.log(`\n⚠️  Default password for demo accounts: ${defaultPassword}\n`);

  const hash = async (pw) => bcrypt.hash(pw, 10);

  // ── Faculties ──────────────────────────────────────────────────────────────
  const sciences = await prisma.faculty.upsert({
    where: { id: 1 },
    update: {},
    create: { name: 'Sciences', storageRoomLocation: 'Block A, Room S01' }
  });
  const humanities = await prisma.faculty.upsert({
    where: { id: 2 },
    update: {},
    create: { name: 'Humanities', storageRoomLocation: 'Block B, Room H02' }
  });
  const arts = await prisma.faculty.upsert({
    where: { id: 3 },
    update: {},
    create: { name: 'Arts & Technology', storageRoomLocation: 'Block C, Room T01' }
  });

  // ── Users ──────────────────────────────────────────────────────────────────
  await prisma.user.upsert({
    where: { email: 'principal@school.edu' },
    update: {},
    create: { name: 'Mr. M Maddison', email: 'principal@school.edu', passwordHash: await hash(defaultPassword), role: 'CO_PRINCIPAL', facultyId: null }
  });

  await prisma.user.upsert({
    where: { email: 'procurement@school.edu' },
    update: {},
    create: { name: 'Mr. M Benkortbi', email: 'procurement@school.edu', passwordHash: await hash(defaultPassword), role: 'PROCUREMENT', facultyId: null }
  });

  await prisma.user.upsert({
    where: { email: 'hof.science@school.edu' },
    update: {},
    create: { name: 'Mrs. A Mansouri', email: 'hof.science@school.edu', passwordHash: await hash(defaultPassword), role: 'HOF', facultyId: sciences.id }
  });

  await prisma.user.upsert({
    where: { email: 'hof.humanities@school.edu' },
    update: {},
    create: { name: 'Mrs. S Salhi', email: 'hof.humanities@school.edu', passwordHash: await hash(defaultPassword), role: 'HOF', facultyId: humanities.id }
  });

  await prisma.user.upsert({
    where: { email: 'teacher1@school.edu' },
    update: {},
    create: { name: 'Mr. K Slimani', email: 'teacher1@school.edu', passwordHash: await hash(defaultPassword), role: 'TEACHER', facultyId: sciences.id }
  });

  await prisma.user.upsert({
    where: { email: 'teacher2@school.edu' },
    update: {},
    create: { name: 'Ms. D Bouchoucha', email: 'teacher2@school.edu', passwordHash: await hash(defaultPassword), role: 'TEACHER', facultyId: humanities.id }
  });

  await prisma.user.upsert({
    where: { email: 'teacher3@school.edu' },
    update: {},
    create: { name: 'Ms. N Berrahmoune', email: 'teacher3@school.edu', passwordHash: await hash(defaultPassword), role: 'TEACHER', facultyId: arts.id }
  });

  // ── Categories ─────────────────────────────────────────────────────────────
  const catLab     = await prisma.category.upsert({ where: { name: 'Lab Equipment' }, update: {}, create: { name: 'Lab Equipment' } });
  const catStationery = await prisma.category.upsert({ where: { name: 'Stationery' }, update: {}, create: { name: 'Stationery' } });
  const catBooks   = await prisma.category.upsert({ where: { name: 'Books & Texts' }, update: {}, create: { name: 'Books & Texts' } });
  const catIT      = await prisma.category.upsert({ where: { name: 'IT & Electronics' }, update: {}, create: { name: 'IT & Electronics' } });
  const catCleaning = await prisma.category.upsert({ where: { name: 'Cleaning & Safety' }, update: {}, create: { name: 'Cleaning & Safety' } });
  const catArt     = await prisma.category.upsert({ where: { name: 'Art & Craft' }, update: {}, create: { name: 'Art & Craft' } });
  const catSports  = await prisma.category.upsert({ where: { name: 'Sports & PE' }, update: {}, create: { name: 'Sports & PE' } });
  const catFurniture = await prisma.category.upsert({ where: { name: 'Furniture' }, update: {}, create: { name: 'Furniture' } });
  const catTools   = await prisma.category.upsert({ where: { name: 'Tools & Maintenance' }, update: {}, create: { name: 'Tools & Maintenance' } });
  const catMedical = await prisma.category.upsert({ where: { name: 'First Aid & Medical' }, update: {}, create: { name: 'First Aid & Medical' } });

  // ── Materials ──────────────────────────────────────────────────────────────
  const materials = [
    // Lab Equipment (returnable)
    { name: 'Physics Lab Kit (Mechanics)', categoryId: catLab.id, unit: 'kit', unitPrice: 85.00, stockQty: 12, minStockAlert: 3, storageLocation: 'S01-Shelf A', isReturnable: true, defaultLoanDays: 14, imageUrl: 'https://images.unsplash.com/photo-1532094349884-543bc11b234d?w=300&h=200&fit=crop&auto=format' },
    { name: 'Chemistry Glassware Set', categoryId: catLab.id, unit: 'set', unitPrice: 45.00, stockQty: 20, minStockAlert: 5, storageLocation: 'S01-Shelf B', isReturnable: true, defaultLoanDays: 7, imageUrl: 'https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?w=300&h=200&fit=crop&auto=format' },
    { name: 'Biology Microscope', categoryId: catLab.id, unit: 'unit', unitPrice: 320.00, stockQty: 8, minStockAlert: 2, storageLocation: 'S01-Cabinet 1', isReturnable: true, defaultLoanDays: 7, imageUrl: 'https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=300&h=200&fit=crop&auto=format' },
    { name: 'Bunsen Burner', categoryId: catLab.id, unit: 'unit', unitPrice: 35.00, stockQty: 15, minStockAlert: 3, storageLocation: 'S01-Shelf C', isReturnable: true, defaultLoanDays: 14, imageUrl: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=300&h=200&fit=crop&auto=format' },
    { name: 'Safety Goggles', categoryId: catLab.id, unit: 'pair', unitPrice: 8.50, stockQty: 50, minStockAlert: 10, storageLocation: 'S01-Box 3', isReturnable: true, defaultLoanDays: 1, imageUrl: 'https://images.unsplash.com/photo-1578662996442-48f60103fc96?w=300&h=200&fit=crop&auto=format' },
    { name: 'Graduated Cylinder Set (100-1000ml)', categoryId: catLab.id, unit: 'set', unitPrice: 28.00, stockQty: 10, minStockAlert: 2, storageLocation: 'S01-Shelf B', isReturnable: true, defaultLoanDays: 7, imageUrl: 'https://images.unsplash.com/photo-1552667466-07d71e725e34?w=300&h=200&fit=crop&auto=format' },
    { name: 'Laboratory Scale (Digital)', categoryId: catLab.id, unit: 'unit', unitPrice: 95.00, stockQty: 6, minStockAlert: 1, storageLocation: 'S01-Cabinet 2', isReturnable: true, defaultLoanDays: 7, imageUrl: 'https://images.unsplash.com/photo-1557804506-669714dc2d4e?w=300&h=200&fit=crop&auto=format' },
    // Stationery (consumable)
    { name: 'A4 Paper Ream', categoryId: catStationery.id, unit: 'ream', unitPrice: 6.00, stockQty: 80, minStockAlert: 20, storageLocation: 'T01-Shelf 1', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1586953208448-b95a79798f07?w=300&h=200&fit=crop&auto=format' },
    { name: 'Whiteboard Markers (pack of 4)', categoryId: catStationery.id, unit: 'pack', unitPrice: 4.50, stockQty: 60, minStockAlert: 15, storageLocation: 'T01-Shelf 1', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=300&h=200&fit=crop&auto=format' },
    { name: 'Ballpoint Pens (box of 50)', categoryId: catStationery.id, unit: 'box', unitPrice: 9.00, stockQty: 40, minStockAlert: 10, storageLocation: 'T01-Shelf 2', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1583485088034-697b5bc74d37?w=300&h=200&fit=crop&auto=format' },
    { name: 'Permanent Markers (pack of 10)', categoryId: catStationery.id, unit: 'pack', unitPrice: 7.00, stockQty: 25, minStockAlert: 5, storageLocation: 'T01-Shelf 2', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=300&h=200&fit=crop&auto=format' },
    { name: 'Sticky Notes (pack of 5 pads)', categoryId: catStationery.id, unit: 'pack', unitPrice: 3.50, stockQty: 45, minStockAlert: 10, storageLocation: 'T01-Shelf 3', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1484480974693-6ca0a78fb36b?w=300&h=200&fit=crop&auto=format' },
    { name: 'Scissors (class pack of 12)', categoryId: catStationery.id, unit: 'pack', unitPrice: 11.00, stockQty: 20, minStockAlert: 4, storageLocation: 'T01-Shelf 3', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1565043666747-69f6646db940?w=300&h=200&fit=crop&auto=format' },
    { name: 'Glue Stick (box of 20)', categoryId: catStationery.id, unit: 'box', unitPrice: 8.00, stockQty: 30, minStockAlert: 6, storageLocation: 'T01-Shelf 3', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1556910103-2b02b40c6155?w=300&h=200&fit=crop&auto=format' },
    // Books (returnable)
    { name: 'Core Mathematics Textbook (SHS3)', categoryId: catBooks.id, unit: 'copy', unitPrice: 22.00, stockQty: 30, minStockAlert: 5, storageLocation: 'H02-Bookshelf 1', isReturnable: true, defaultLoanDays: 90, imageUrl: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=300&h=200&fit=crop&auto=format' },
    { name: 'Integrated Science Textbook (SHS2)', categoryId: catBooks.id, unit: 'copy', unitPrice: 20.00, stockQty: 25, minStockAlert: 5, storageLocation: 'S01-Bookshelf 1', isReturnable: true, defaultLoanDays: 90, imageUrl: 'https://images.unsplash.com/photo-1481627834876-b7833e8f5570?w=300&h=200&fit=crop&auto=format' },
    { name: 'English Language Workbook', categoryId: catBooks.id, unit: 'copy', unitPrice: 15.00, stockQty: 40, minStockAlert: 8, storageLocation: 'H02-Bookshelf 2', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&h=200&fit=crop&auto=format' },
    { name: 'French Language Textbook', categoryId: catBooks.id, unit: 'copy', unitPrice: 18.00, stockQty: 20, minStockAlert: 4, storageLocation: 'H02-Bookshelf 2', isReturnable: true, defaultLoanDays: 60, imageUrl: 'https://images.unsplash.com/photo-1507842217343-583f20270319?w=300&h=200&fit=crop&auto=format' },
    { name: 'History & Geography Reference', categoryId: catBooks.id, unit: 'copy', unitPrice: 19.50, stockQty: 15, minStockAlert: 3, storageLocation: 'H02-Bookshelf 1', isReturnable: true, defaultLoanDays: 90, imageUrl: 'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=300&h=200&fit=crop&auto=format' },
    // IT
    { name: 'HDMI Cable (2m)', categoryId: catIT.id, unit: 'unit', unitPrice: 12.00, stockQty: 20, minStockAlert: 5, storageLocation: 'T01-Cabinet 1', isReturnable: true, defaultLoanDays: 7, imageUrl: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=300&h=200&fit=crop&auto=format' },
    { name: 'USB Flash Drive (16GB)', categoryId: catIT.id, unit: 'unit', unitPrice: 18.00, stockQty: 15, minStockAlert: 4, storageLocation: 'T01-Cabinet 1', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1544376664-80b17f09d399?w=300&h=200&fit=crop&auto=format' },
    { name: 'Projector Bulb', categoryId: catIT.id, unit: 'unit', unitPrice: 55.00, stockQty: 4, minStockAlert: 2, storageLocation: 'T01-Cabinet 2', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1578662996442-48f60103fc96?w=300&h=200&fit=crop&auto=format' },
    { name: 'VGA Cable (5m)', categoryId: catIT.id, unit: 'unit', unitPrice: 10.00, stockQty: 12, minStockAlert: 3, storageLocation: 'T01-Cabinet 1', isReturnable: true, defaultLoanDays: 7, imageUrl: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=300&h=200&fit=crop&auto=format' },
    // Cleaning
    { name: 'Hand Sanitiser (500ml)', categoryId: catCleaning.id, unit: 'bottle', unitPrice: 5.00, stockQty: 30, minStockAlert: 8, storageLocation: 'Storage Room', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1584464491033-06628f3a6b7b?w=300&h=200&fit=crop&auto=format' },
    { name: 'Disinfectant Spray (750ml)', categoryId: catCleaning.id, unit: 'bottle', unitPrice: 7.00, stockQty: 20, minStockAlert: 5, storageLocation: 'Storage Room', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1582569938200-1b169b82aa0d?w=300&h=200&fit=crop&auto=format' },
    { name: 'Face Masks (box of 50)', categoryId: catCleaning.id, unit: 'box', unitPrice: 6.50, stockQty: 15, minStockAlert: 3, storageLocation: 'Storage Room', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1584308666744-24d5f15714ae?w=300&h=200&fit=crop&auto=format' },
    { name: 'Disposable Gloves (box of 100)', categoryId: catCleaning.id, unit: 'box', unitPrice: 5.50, stockQty: 25, minStockAlert: 5, storageLocation: 'Storage Room', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1576091160519-112ba08d6957?w=300&h=200&fit=crop&auto=format' },
    // Art
    { name: 'Acrylic Paint Set (12 colours)', categoryId: catArt.id, unit: 'set', unitPrice: 28.00, stockQty: 10, minStockAlert: 3, storageLocation: 'T01-Art Shelf', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1513475382585-d06e58bcb0e0?w=300&h=200&fit=crop&auto=format' },
    { name: 'Drawing Sketchbooks (A3)', categoryId: catArt.id, unit: 'book', unitPrice: 6.50, stockQty: 35, minStockAlert: 8, storageLocation: 'T01-Art Shelf', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1513475382585-d06e58bcb0e0?w=300&h=200&fit=crop&auto=format' },
    { name: 'Colored Pencils (set of 24)', categoryId: catArt.id, unit: 'set', unitPrice: 14.00, stockQty: 18, minStockAlert: 4, storageLocation: 'T01-Art Shelf', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1513475382585-d06e58bcb0e0?w=300&h=200&fit=crop&auto=format' },
    { name: 'Paintbrush Assortment (50 pieces)', categoryId: catArt.id, unit: 'pack', unitPrice: 16.00, stockQty: 12, minStockAlert: 3, storageLocation: 'T01-Art Shelf', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1513475382585-d06e58bcb0e0?w=300&h=200&fit=crop&auto=format' },
    // Sports & PE
    { name: 'Basketball (size 7)', categoryId: catSports.id, unit: 'unit', unitPrice: 35.00, stockQty: 8, minStockAlert: 2, storageLocation: 'Gym Storage', isReturnable: true, defaultLoanDays: 7, imageUrl: 'https://images.unsplash.com/photo-1546519638-68711109d298?w=300&h=200&fit=crop&auto=format' },
    { name: 'Volleyball', categoryId: catSports.id, unit: 'unit', unitPrice: 28.00, stockQty: 6, minStockAlert: 2, storageLocation: 'Gym Storage', isReturnable: true, defaultLoanDays: 7, imageUrl: 'https://images.unsplash.com/photo-1596539686886-b21cb68e7fb2?w=300&h=200&fit=crop&auto=format' },
    { name: 'Soccer Ball (size 5)', categoryId: catSports.id, unit: 'unit', unitPrice: 32.00, stockQty: 10, minStockAlert: 3, storageLocation: 'Gym Storage', isReturnable: true, defaultLoanDays: 7, imageUrl: 'https://images.unsplash.com/photo-1577494493169-d8b89b9aaaca?w=300&h=200&fit=crop&auto=format' },
    { name: 'Badminton Racket Set (4 piece)', categoryId: catSports.id, unit: 'set', unitPrice: 38.00, stockQty: 5, minStockAlert: 1, storageLocation: 'Gym Storage', isReturnable: true, defaultLoanDays: 7, imageUrl: 'https://images.unsplash.com/photo-1538313053911-11fd40b24bcc?w=300&h=200&fit=crop&auto=format' },
    { name: 'Jump Ropes (class pack of 20)', categoryId: catSports.id, unit: 'pack', unitPrice: 24.00, stockQty: 8, minStockAlert: 2, storageLocation: 'Gym Storage', isReturnable: true, defaultLoanDays: 7, imageUrl: 'https://images.unsplash.com/photo-1517836357463-d25ddfcbf042?w=300&h=200&fit=crop&auto=format' },
    // Furniture
    { name: 'Student Desk', categoryId: catFurniture.id, unit: 'unit', unitPrice: 120.00, stockQty: 20, minStockAlert: 3, storageLocation: 'Furniture Store', isReturnable: true, defaultLoanDays: 180, imageUrl: 'https://images.unsplash.com/photo-1593642632459-44ff219ae5d2?w=300&h=200&fit=crop&auto=format' },
    { name: 'Student Chair', categoryId: catFurniture.id, unit: 'unit', unitPrice: 65.00, stockQty: 35, minStockAlert: 5, storageLocation: 'Furniture Store', isReturnable: true, defaultLoanDays: 180, imageUrl: 'https://images.unsplash.com/photo-1598300042247-d088f8ab3a91?w=300&h=200&fit=crop&auto=format' },
    { name: 'Whiteboard (3x2m)', categoryId: catFurniture.id, unit: 'unit', unitPrice: 180.00, stockQty: 3, minStockAlert: 1, storageLocation: 'Classroom 101', isReturnable: true, defaultLoanDays: 365, imageUrl: 'https://images.unsplash.com/photo-1611532736579-6b16e2b50449?w=300&h=200&fit=crop&auto=format' },
    { name: 'Book Shelf (5 tier)', categoryId: catFurniture.id, unit: 'unit', unitPrice: 95.00, stockQty: 6, minStockAlert: 1, storageLocation: 'Furniture Store', isReturnable: true, defaultLoanDays: 180, imageUrl: 'https://images.unsplash.com/photo-1595428774223-ef52624120d2?w=300&h=200&fit=crop&auto=format' },
    { name: 'Storage Cabinet (Metal)', categoryId: catFurniture.id, unit: 'unit', unitPrice: 150.00, stockQty: 4, minStockAlert: 1, storageLocation: 'Furniture Store', isReturnable: true, defaultLoanDays: 365, imageUrl: 'https://images.unsplash.com/photo-1595428774223-ef52624120d2?w=300&h=200&fit=crop&auto=format' },
    // Tools & Maintenance
    { name: 'Repair Tool Kit', categoryId: catTools.id, unit: 'kit', unitPrice: 55.00, stockQty: 4, minStockAlert: 1, storageLocation: 'Maintenance Room', isReturnable: true, defaultLoanDays: 7, imageUrl: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=300&h=200&fit=crop&auto=format' },
    { name: 'Power Drill (12V)', categoryId: catTools.id, unit: 'unit', unitPrice: 85.00, stockQty: 2, minStockAlert: 1, storageLocation: 'Maintenance Room', isReturnable: true, defaultLoanDays: 14, imageUrl: 'https://images.unsplash.com/photo-1516840572968-d506400d6d4d?w=300&h=200&fit=crop&auto=format' },
    { name: 'Extension Cable (50m)', categoryId: catTools.id, unit: 'unit', unitPrice: 42.00, stockQty: 3, minStockAlert: 1, storageLocation: 'Maintenance Room', isReturnable: true, defaultLoanDays: 7, imageUrl: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=300&h=200&fit=crop&auto=format' },
    { name: 'Step Ladder (6ft)', categoryId: catTools.id, unit: 'unit', unitPrice: 65.00, stockQty: 2, minStockAlert: 1, storageLocation: 'Maintenance Room', isReturnable: true, defaultLoanDays: 14, imageUrl: 'https://images.unsplash.com/photo-1565632265981-deb5cffb41e3?w=300&h=200&fit=crop&auto=format' },
    // First Aid & Medical
    { name: 'First Aid Box (Large)', categoryId: catMedical.id, unit: 'unit', unitPrice: 48.00, stockQty: 3, minStockAlert: 1, storageLocation: 'Medical Room', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1587854692152-cbe660dbde0e?w=300&h=200&fit=crop&auto=format' },
    { name: 'Thermometer (Digital)', categoryId: catMedical.id, unit: 'unit', unitPrice: 15.00, stockQty: 5, minStockAlert: 2, storageLocation: 'Medical Room', isReturnable: true, defaultLoanDays: 1, imageUrl: 'https://images.unsplash.com/photo-1584457966174-3a50473f0640?w=300&h=200&fit=crop&auto=format' },
    { name: 'Bandage Assortment (box)', categoryId: catMedical.id, unit: 'box', unitPrice: 8.50, stockQty: 20, minStockAlert: 4, storageLocation: 'Medical Room', isReturnable: false, imageUrl: 'https://images.unsplash.com/photo-1587854692152-cbe660dbde0e?w=300&h=200&fit=crop&auto=format' },
  ];

  const procurement = await prisma.user.findUnique({ where: { email: 'procurement@school.edu' } });

  for (const m of materials) {
    const existing = await prisma.material.findFirst({ where: { name: m.name } });
    if (!existing) {
      const mat = await prisma.material.create({ data: m });
      // Initial stock movement
      if (m.stockQty > 0) {
        await prisma.stockMovement.create({
          data: { materialId: mat.id, delta: m.stockQty, reason: 'INITIAL', referenceId: null, performedById: procurement.id }
        });
      }
    }
  }

  console.log('✅ Seed complete!');
  console.log('\n📋 Demo Accounts:');
  console.log('  Co-Principal: principal@school.edu / principal123');
  console.log('  Procurement:  procurement@school.edu / procurement123');
  console.log('  HoF (Science): hof.science@school.edu / hof123');
  console.log('  HoF (Humanities): hof.humanities@school.edu / hof123');
  console.log('  Teacher 1:    teacher1@school.edu / teacher123');
  console.log('  Teacher 2:    teacher2@school.edu / teacher123');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
