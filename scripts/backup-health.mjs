// Read-only archive monitoring. Run as the backup service account.
import { lstat, readdir, open, statfs } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createHash } from 'node:crypto';
import { isAbsolute, join } from 'node:path';

const pattern = /^petigree-v1-(\d{13})-([0-9a-f]{64})\.sqlite$/;
const root = process.env.PETIGREE_BACKUP_DIR;
const hours = process.env.PETIGREE_BACKUP_MAX_AGE_HOURS ?? '36';
const minFree = process.env.PETIGREE_BACKUP_MIN_FREE_MIB;
let reason = 'configuration';
function requireValid(condition) { if (!condition) throw new Error(reason); }

try {
  requireValid(root && isAbsolute(root) && /^[1-9]\d{0,3}$/.test(hours));
  requireValid(process.argv.slice(2).every(arg => arg === '--checksum'));
  requireValid(minFree === undefined || /^[1-9]\d{0,8}$/.test(minFree));
  reason = 'directory';
  const dir = await lstat(root);
  requireValid(dir.isDirectory() && dir.uid === process.getuid() && (dir.mode & 0o077) === 0);
  if (minFree !== undefined) {
    reason = 'storage';
    const fs = await statfs(root, {bigint:true});
    requireValid(fs.bavail * fs.bsize >= BigInt(minFree) * 1048576n);
  }
  const entries = (await readdir(root)).map(name => ({name, match: pattern.exec(name)}))
    .filter(entry => entry.match).sort((a,b) => Number(b.match[1]) - Number(a.match[1]));
  reason = 'missing';
  requireValid(entries.length > 0);
  const {name, match} = entries[0];
  const age = Date.now() - Number(match[1]);
  reason = 'timestamp';
  requireValid(age >= 0);
  reason = 'stale';
  requireValid(age <= Number(hours) * 3600000);
  const path = join(root, name);
  reason = 'archive';
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await handle.stat();
    requireValid(stat.isFile() && stat.uid === process.getuid() && stat.nlink === 1 &&
      (stat.mode & 0o077) === 0 && stat.size > 0);
    reason = 'sidecar';
    for (const suffix of ['-wal', '-shm', '-journal']) {
      const present = await lstat(path + suffix).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
      requireValid(!present);
    }
    if (process.argv.includes('--checksum')) {
      reason = 'checksum';
      const hash = createHash('sha256');
      for await (const chunk of handle.createReadStream({autoClose:false})) hash.update(chunk);
      requireValid(hash.digest('hex') === match[2]);
    }
  } finally { await handle.close(); }
  console.log(JSON.stringify({event:'petigree_backup_health',status:'ok',ageHours:Math.floor(age/3600000),
    checksumChecked:process.argv.includes('--checksum')}));
} catch {
  console.error(JSON.stringify({event:'petigree_backup_health',status:'failed',reason}));
  process.exitCode = 1;
}
