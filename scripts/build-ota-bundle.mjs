import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

const rootDir = path.resolve(import.meta.dirname, '..');
const distDir = path.join(rootDir, 'dist');

if (!fs.existsSync(distDir)) {
  console.error('dist/ directory not found. Run `npm run build` first.');
  process.exit(1);
}

const otaDir = path.join(distDir, 'ota');
fs.mkdirSync(otaDir, { recursive: true });

const zip = new JSZip();

function addDirectoryToZip(currentDir, relativeBase = '') {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if ((entry.name === 'ota' || entry.name === 'downloads') && currentDir === distDir) continue;
    const fullPath = path.join(currentDir, entry.name);
    const relPath = relativeBase ? `${relativeBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addDirectoryToZip(fullPath, relPath);
    } else if (entry.isFile()) {
      zip.file(relPath, fs.readFileSync(fullPath));
    }
  }
}

addDirectoryToZip(distDir);

const buffer = await zip.generateAsync({
  type: 'nodebuffer',
  compression: 'DEFLATE',
  compressionOptions: { level: 9 },
});

const outZipPath = path.join(otaDir, 'bundle.zip');
fs.writeFileSync(outZipPath, buffer);

const versionJsonPath = path.join(distDir, 'version.json');
if (fs.existsSync(versionJsonPath)) {
  const meta = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'));
  meta.bundlePath = '/ota/bundle.zip';
  meta.bundleBytes = buffer.byteLength;
  fs.writeFileSync(versionJsonPath, JSON.stringify(meta, null, 2));
}

console.log(`Generated Capacitor OTA bundle: ${outZipPath} (${(buffer.byteLength / 1024).toFixed(1)} KiB)`);
