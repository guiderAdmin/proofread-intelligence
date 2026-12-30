import fs from 'fs';
import path from 'path';

const IGNORE = new Set([
  'node_modules',
  '.git',
  '.next',
  '.next-dev',
  '.next-smoke',
  '.next-reliability-check',
  '.DS_Store',
  '.data',
]);

function printTree(dir, prefix = '', currentDepth = 0, maxDepth = 3) {
  if (currentDepth > maxDepth) return;
  let entries = [];
  try {
    entries = fs.readdirSync(dir)
      .filter((e) => !IGNORE.has(e) && !e.startsWith('.next'))
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return;
  }

  entries.forEach((entry, i) => {
    const fullPath = path.join(dir, entry);
    const isLast = i === entries.length - 1;
    const connector = isLast ? '└── ' : '├── ';
    let isDir = false;
    try {
      isDir = fs.statSync(fullPath).isDirectory();
    } catch {
      return;
    }

    console.log(`${prefix}${connector}${entry}${isDir ? '/' : ''}`);

    if (isDir && currentDepth < maxDepth) {
      const childPrefix = prefix + (isLast ? '    ' : '│   ');
      printTree(fullPath, childPrefix, currentDepth + 1, maxDepth);
    }
  });
}

console.log(`${path.basename(process.cwd())}/`);
printTree(process.cwd(), '', 0, 3);

