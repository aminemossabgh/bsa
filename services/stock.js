const prisma = require('../config/db');

async function move(materialId, delta, reason, referenceId, performedById) {
  const movement = await prisma.stockMovement.create({
    data: { materialId, delta, reason, referenceId, performedById }
  });
  // Update denormalized stockQty on the material
  await prisma.material.update({
    where: { id: materialId },
    data: { stockQty: { increment: delta } }
  });
  return movement;
}

async function getStockLevel(materialId) {
  const mat = await prisma.material.findUnique({ where: { id: materialId } });
  return mat ? mat.stockQty : 0;
}

module.exports = { move, getStockLevel };
