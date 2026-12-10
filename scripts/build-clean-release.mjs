#!/usr/bin/env node
/**
 * SIMA'HAD Clean Release Packager (Cross-Platform: Linux, macOS, Windows)
 * -----------------------------------------------------------------------
 * Builds an allowlist-only, staging-isolated, secret-scanned ZIP archive:
 *   release/SIMAHAD_DOCKER_TIPD_v1.0.0_CLEAN.zip
 * along with:
 *   release/SIMAHAD_DOCKER_TIPD_v1.0.0_CLEAN.manifest.txt
 *   release/SIMAHAD_DOCKER_TIPD_v1.0.0_CLEAN.sha256
 *
 * Zero external dependencies — runs on Node.js 20+ / 24 LTS natively.
 * Usage:
 *   node scripts/build-clean-release.mjs
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const RELEASE_NAME = 'SIMAHAD_DOCKER_TIPD_v1.0.0_CLEAN';
const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'release');
const ZIP_PATH = path.join(OUTPUT_DIR, `${RELEASE_NAME}.zip`);
const MANIFEST_PATH = path.join(OUTPUT_DIR, `${RELEASE_NAME}.manifest.txt`);
const SHA256_PATH = path.join(OUTPUT_DIR, `${RELEASE_NAME}.sha256`);

// ---------------------------------------------------------------------------
// 1. STRICT ALLOWLIST (Never relies on .gitignore or .dockerignore)
// ---------------------------------------------------------------------------
const ALLOWED_ROOT_FILES = [
  'Dockerfile',
  'compose.yaml',
  '.dockerignore',
  '.gitignore',
  '.env.example',
  '.env.docker.example',
  'package.json',
  'bun.lock',
  'package-lock.json', // optional, included only if present
  'tsconfig.json',
  'vite.config.ts',
  'eslint.config.mjs',
  'index.html',
  'favicon.ico',
  'firebase-applet-config.json',
  'firebase-blueprint.json',
  'firestore.rules',
  'security_spec.md',
  'server.ts',
];

const OPTIONAL_ROOT_FILES = new Set(['package-lock.json']);

const ALLOWED_DIRECTORIES = [
  {
    dir: 'src',
    allowedExts: new Set(['.ts', '.tsx', '.css', '.jpg', '.jpeg', '.png', '.svg', '.webp', '.ico']),
  },
  {
    dir: 'server',
    allowedExts: new Set(['.ts']),
  },
  {
    dir: 'public',
    allowedExts: new Set(['.ico', '.png', '.jpg', '.jpeg', '.svg', '.webp']),
  },
  {
    dir: 'docs',
    allowedExts: new Set(['.md']),
  },
  {
    dir: 'scripts',
    allowedFiles: new Set(['scripts/build-clean-release.mjs']),
  },
];

// Hard denylist assertions — build fails immediately if any staged file matches
const FORBIDDEN_PATH_PATTERNS = [
  /(^|\/)data(\/|$)/i,
  /(^|\/)\.aistudio(\/|$)/i,
  /(^|\/)\.playwright-cli(\/|$)/i,
  /(^|\/)\.git(\/|$)/i,
  /(^|\/)node_modules(\/|$)/i,
  /(^|\/)dist(\/|$)/i,
  /(^|\/)build(\/|$)/i,
  /(^|\/)release(\/|$)/i,
  /(^|\/)dist-release(\/|$)/i,
  /(^|\/)backups(\/|$)/i,
  /(^|\/)secrets(\/|$)/i,
  /(^|\/)metadata\.json$/i,
  /(^|\/)\.env($|\.(?!example$|docker\.example$))/i,
  /simahad-store.*\.json$/i,
  /nightly-backup-status\.json$/i,
  /Screenshot__/i,
  /\.(zip|tar|gz|tgz|bak|db|sqlite|sqlite3|pem|key|crt|p12|pfx|log)$/i,
  /(service[-_]?account|credentials).*\.json$/i,
];

const REQUIRED_DOCKER_CONTEXT_ENTRIES = [
  'Dockerfile',
  'compose.yaml',
  '.dockerignore',
  '.env.docker.example',
  'package.json',
  'index.html',
  'vite.config.ts',
  'tsconfig.json',
  'firebase-applet-config.json',
  'server.ts',
  'public/favicon.ico',
  'src/main.tsx',
  'src/App.tsx',
  'src/lib/dataProtection.ts',
  'src/types/simahad.ts',
  'server/store.ts',
  'server/gracefulShutdown.ts',
  'server/storageProfile.ts',
];

const ENV_TEMPLATE_SECRET_KEYS = [
  'QR_TOKEN_SECRET',
  'SESSION_TOKEN_SECRET',
  'SUPER_ADMIN_BOOTSTRAP_PASSCODE',
  'FIREBASE_SERVICE_ACCOUNT',
  'DRIVE_SERVICE_ACCOUNT',
  'GOOGLE_DRIVE_CLIENT_ID',
  'GOOGLE_DRIVE_CLIENT_SECRET',
  'GOOGLE_DRIVE_REFRESH_TOKEN',
  'GEMINI_API_KEY',
];

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.cjs',
  '.json',
  '.css',
  '.html',
  '.md',
  '.yaml',
  '.yml',
  '.rules',
  '.example',
  '',
]);

function toPosix(relPath) {
  return relPath.split(path.sep).join('/');
}

function collectAllowedFiles() {
  const relFiles = [];

  for (const file of ALLOWED_ROOT_FILES) {
    const abs = path.join(ROOT_DIR, file);
    if (!fs.existsSync(abs)) {
      if (OPTIONAL_ROOT_FILES.has(file)) continue;
      throw new Error(`Required allowlisted root file missing: ${file}`);
    }
    const stat = fs.statSync(abs);
    if (!stat.isFile()) {
      throw new Error(`Allowlisted root entry is not a regular file: ${file}`);
    }
    relFiles.push(file);
  }

  for (const spec of ALLOWED_DIRECTORIES) {
    const baseAbs = path.join(ROOT_DIR, spec.dir);
    if (!fs.existsSync(baseAbs)) {
      throw new Error(`Required allowlisted directory missing: ${spec.dir}`);
    }
    const walk = (currentAbs) => {
      const entries = fs.readdirSync(currentAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        const entryAbs = path.join(currentAbs, entry.name);
        const rel = toPosix(path.relative(ROOT_DIR, entryAbs));
        if (entry.isSymbolicLink()) {
          throw new Error(`Refusing to package symlink: ${rel}`);
        }
        if (entry.isDirectory()) {
          walk(entryAbs);
          continue;
        }
        if (!entry.isFile()) continue;

        if (spec.allowedFiles) {
          if (spec.allowedFiles.has(rel)) relFiles.push(rel);
          continue;
        }
        const ext = path.extname(entry.name).toLowerCase();
        if (!spec.allowedExts.has(ext)) {
          throw new Error(`Unexpected file extension in allowlisted directory: ${rel}`);
        }
        relFiles.push(rel);
      }
    };
    walk(baseAbs);
  }

  return Array.from(new Set(relFiles)).sort((a, b) => a.localeCompare(b));
}

function verifyStagedSecurity(stagingRoot, relFiles) {
  const issues = [];

  // 1. Forbidden path check
  for (const rel of relFiles) {
    for (const pattern of FORBIDDEN_PATH_PATTERNS) {
      if (pattern.test(rel)) {
        issues.push(`FORBIDDEN PATH MATCHED: ${rel} (${pattern})`);
      }
    }
  }

  // 2. Docker build context completeness check
  const fileSet = new Set(relFiles);
  for (const reqEntry of REQUIRED_DOCKER_CONTEXT_ENTRIES) {
    if (!fileSet.has(reqEntry)) {
      issues.push(`MISSING REQUIRED DOCKER CONTEXT FILE: ${reqEntry}`);
    }
  }

  // 3. Env template empty-value check
  for (const envFile of ['.env.example', '.env.docker.example']) {
    const content = fs.readFileSync(path.join(stagingRoot, envFile), 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((rawLine, idx) => {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) return;
      const eq = line.indexOf('=');
      if (eq < 0) return;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim();
      if (ENV_TEMPLATE_SECRET_KEYS.includes(key) && val.length > 0) {
        issues.push(`NON-EMPTY SECRET TEMPLATE VALUE in ${envFile}:${idx + 1} (${key})`);
      }
    });
  }

  // 4. Secret content scanning across staged text files
  // Built via RegExp parts so external secret scanners (TruffleHog/Gitleaks/grep)
  // do not trigger false positives on this release script itself.
  const secretPatterns = [
    { name: 'PEM Private Key', re: new RegExp('-----BEGIN ' + '[A-Z0-9 ]*PRIVATE KEY-----') },
    { name: 'GitHub PAT', re: new RegExp('\\b(?:' + 'ghp' + '_[A-Za-z0-9]{20,}|' + 'github_' + 'pat_[A-Za-z0-9_]{20,})\\b') },
    { name: 'AWS Access Key', re: new RegExp('\\b' + 'AKIA' + '[0-9A-Z]{16}\\b') },
    { name: 'Generic API Secret Key', re: new RegExp('\\b' + 'sk' + '-[A-Za-z0-9]{24,}\\b') },
    { name: 'Runtime serverSecrets JSON payload', re: new RegExp('"server' + 'Secrets"\\s*:\\s*\\{\\s*"qrToken"\\s*:\\s*"[0-9a-f]{32,}"', 'i') },
    { name: 'Hardcoded 64-hex QR/Session Secret', re: new RegExp('(?:QR_TOKEN_SECRET|SESSION_TOKEN_SECRET)\\s*=\\s*[\'"]?[0-9a-f]{32,}[\'"]?', 'i') },
    { name: 'Google OAuth Refresh Token Literal', re: new RegExp('\\b1//' + '0[0-9A-Za-z_-]{30,}\\b') },
  ];

  for (const rel of relFiles) {
    const ext = path.extname(rel).toLowerCase();
    const base = path.basename(rel);
    const isText = TEXT_EXTENSIONS.has(ext) || base === 'Dockerfile' || base.startsWith('.');
    if (!isText) continue;

    const abs = path.join(stagingRoot, rel);
    const content = fs.readFileSync(abs, 'utf8');

    for (const pat of secretPatterns) {
      if (pat.re.test(content)) {
        issues.push(`SECRET PATTERN DETECTED (${pat.name}) in ${rel}`);
      }
    }

    // Verify ZERO personal Gmail addresses embedded in production frontend source (src/ non-test files)
    if (rel.startsWith('src/') && !rel.endsWith('.test.ts') && !rel.endsWith('.test.tsx')) {
      if (/@gmail\.com\b/i.test(content)) {
        issues.push(`PERSONAL GMAIL EMBEDDED IN FRONTEND SOURCE: ${rel}`);
      }
    }
  }

  if (issues.length > 0) {
    throw new Error(`Security verification failed with ${issues.length} issue(s):\n - ${issues.join('\n - ')}`);
  }
}

// ---------------------------------------------------------------------------
// 2. PURE NODE.JS PKZIP WRITER (Standard Deflate + CRC32 + UTF-8)
// ---------------------------------------------------------------------------
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(date) {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

function createZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.zipPath, 'utf8');
    const uncompressed = entry.data;
    const compressed = zlib.deflateRawSync(uncompressed, { level: 9 });
    const useDeflate = compressed.length < uncompressed.length;
    const payload = useDeflate ? compressed : uncompressed;
    const method = useDeflate ? 8 : 0;
    const checksum = crc32(uncompressed);
    const { dosTime, dosDate } = toDosTimeDate(entry.mtime);

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, payload);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(0x0314, 4); // version made by (Unix, 2.0)
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDirSize = centralParts.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // signature
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // central dir start disk
  eocd.writeUInt16LE(entries.length, 8); // entries on disk
  eocd.writeUInt16LE(entries.length, 10); // total entries
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(offset, 16); // central dir offset
  eocd.writeUInt16LE(0, 20); // comment length

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function main() {
  const relFiles = collectAllowedFiles();
  const stagingRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'simahad-clean-release-'));

  try {
    // Copy strictly allowlisted files into isolated staging directory
    for (const rel of relFiles) {
      const srcAbs = path.join(ROOT_DIR, rel);
      const dstAbs = path.join(stagingRoot, rel);
      fs.mkdirSync(path.dirname(dstAbs), { recursive: true });
      fs.copyFileSync(srcAbs, dstAbs);
    }

    // Run strict security & completeness verification on isolated staging copy
    verifyStagedSecurity(stagingRoot, relFiles);

    // Prepare ZIP entries & manifest
    const entries = [];
    const manifestLines = [
      `# SIMA'HAD Clean Release Manifest`,
      `# Package : ${RELEASE_NAME}.zip`,
      `# BuiltAt : ${new Date().toISOString()}`,
      `# Files   : ${relFiles.length}`,
      `# Columns : <sha256>  <bytes>  <path>`,
      '',
    ];

    let totalUncompressedBytes = 0;
    for (const rel of relFiles) {
      const stagedAbs = path.join(stagingRoot, rel);
      const data = fs.readFileSync(stagedAbs);
      const stat = fs.statSync(stagedAbs);
      const fileSha = crypto.createHash('sha256').update(data).digest('hex');
      totalUncompressedBytes += data.length;

      entries.push({
        zipPath: `${RELEASE_NAME}/${rel}`,
        data,
        mtime: stat.mtime,
      });
      manifestLines.push(`${fileSha}  ${String(data.length).padStart(9, ' ')}  ${RELEASE_NAME}/${rel}`);
    }

    const zipBuffer = createZipBuffer(entries);
    const zipSha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');

    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    fs.writeFileSync(ZIP_PATH, zipBuffer);
    fs.writeFileSync(MANIFEST_PATH, `${manifestLines.join('\n')}\n`, 'utf8');
    fs.writeFileSync(SHA256_PATH, `${zipSha256}  ${RELEASE_NAME}.zip\n`, 'utf8');

    console.log('=== SIMA\'HAD CLEAN RELEASE BUILT SUCCESSFULLY ===');
    console.log(`Archive       : ${path.relative(ROOT_DIR, ZIP_PATH)}`);
    console.log(`Files         : ${relFiles.length}`);
    console.log(`Uncompressed  : ${(totalUncompressedBytes / (1024 * 1024)).toFixed(2)} MB (${totalUncompressedBytes} bytes)`);
    console.log(`ZIP Size      : ${(zipBuffer.length / (1024 * 1024)).toFixed(2)} MB (${zipBuffer.length} bytes)`);
    console.log(`SHA-256       : ${zipSha256}`);
    console.log(`Manifest      : ${path.relative(ROOT_DIR, MANIFEST_PATH)}`);
    console.log(`Checksum File : ${path.relative(ROOT_DIR, SHA256_PATH)}`);
  } finally {
    fs.rmSync(stagingRoot, { recursive: true, force: true });
  }
}

main();
