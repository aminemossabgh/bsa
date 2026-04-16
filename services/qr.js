const QRCode = require('qrcode');
const path = require('path');
const fs = require('fs');

const QR_DIR = path.join(__dirname, '..', 'public', 'qr');

if (!fs.existsSync(QR_DIR)) fs.mkdirSync(QR_DIR, { recursive: true });

async function generateMaterialQR(materialId, materialName) {
  const data = JSON.stringify({ type: 'material', id: materialId, name: materialName });
  const filename = `material_${materialId}.png`;
  const filepath = path.join(QR_DIR, filename);
  await QRCode.toFile(filepath, data, { width: 200 });
  return `/qr/${filename}`;
}

async function generatePickupQR(requestId, pin) {
  const data = JSON.stringify({ type: 'pickup', requestId, pin });
  const filename = `pickup_${requestId}.png`;
  const filepath = path.join(QR_DIR, filename);
  await QRCode.toFile(filepath, data, { width: 200 });
  return `/qr/${filename}`;
}

async function generateDataURL(data) {
  return QRCode.toDataURL(JSON.stringify(data), { width: 200 });
}

module.exports = { generateMaterialQR, generatePickupQR, generateDataURL };
