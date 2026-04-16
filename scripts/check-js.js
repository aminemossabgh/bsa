const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.resolve(__dirname, '..');
let failed = false;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      walk(fullPath);
      continue;
    }

    if (fullPath.endsWith('.js')) {
      try {
        execSync(`node -c "${fullPath.replace(/"/g, '\\"')}"`, { stdio: 'ignore' });
      } catch (error) {
        failed = true;
        console.error(`SYNTAX ERROR: ${path.relative(root, fullPath)}`);
        console.error(error.message || error.stderr?.toString() || error);
      }
    }
  }
}

walk(root);
if (failed) {
  process.exit(1);
}
console.log('All JS files passed syntax check.');
