#!/usr/bin/env node
import fs from 'fs';
import path from 'path';

const featureName = process.argv[2];

if (!featureName) {
  console.error("Usage: node scripts/new-feature.mjs <feature-name>");
  process.exit(1);
}

const targetDir = path.resolve(process.cwd(), 'frontend/src/features', featureName);

if (fs.existsSync(targetDir)) {
  console.error(`Error: Feature directory already exists at ${targetDir}`);
  process.exit(1);
}

const subdirectories = [
  'contracts',
  'components',
  'hooks',
  'lib',
  'server/handlers',
  'server/services',
  'tests/unit',
  'tests/integration',
  'docs',
];

subdirectories.forEach((dir) => {
  fs.mkdirSync(path.join(targetDir, dir), { recursive: true });
});

// Create index.ts
fs.writeFileSync(
  path.join(targetDir, 'index.ts'),
  `// Client-safe public API for ${featureName}\nexport * from './components';\nexport * from './types';\n`
);

// Create server.ts
fs.writeFileSync(
  path.join(targetDir, 'server.ts'),
  `// Server-only public API for ${featureName}\nexport * from './server';\n`
);

// Create types.ts
fs.writeFileSync(
  path.join(targetDir, 'types.ts'),
  `// Types definition for ${featureName}\nexport interface ${capitalize(featureName)}Config {\n  id: string;\n  name: string;\n}\n`
);

// Create README.md
fs.writeFileSync(
  path.join(targetDir, 'README.md'),
  `# Feature: ${featureName}\n\nDocumentation for ${featureName} feature slice.\n`
);

// Create AGENTS.md
fs.writeFileSync(
  path.join(targetDir, 'AGENTS.md'),
  `# ${capitalize(featureName)} — Agent Instructions\n\nGuidelines and boundaries for the ${featureName} feature.\n`
);

function capitalize(str) {
  return str.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join('');
}

console.log(`Successfully scaffolded new feature "${featureName}" at ${targetDir}`);

