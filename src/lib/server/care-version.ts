import {randomUUID} from 'node:crypto';
import {database} from './db';

// Opaque marker only. Refreshing a feeding client must not put care data in
// its offline copy, ledger stream, or plan archive.
export function careVersion(){return database().setting<string>('care-version','initial');}
export function markCareChanged(){database().setSetting('care-version',randomUUID());}
