// Usage: node scripts/make-admin.mjs <username> "<Display Name>" <password>
// Writes seed/first-admin.sql (git-ignored). Creates the first IT Admin (role id 1).
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const [u, name, pw] = process.argv.slice(2);
if (!u || !name || !pw || pw.length < 10) { console.error('Usage: node scripts/make-admin.mjs <username> "<Display Name>" <password (10+ chars)>'); process.exit(1); }
const salt = randomBytes(16);
const hash = pbkdf2Sync(pw, salt, 100000, 32, 'sha256').toString('hex');
const q = (s) => s.replace(/'/g, "''");
writeFileSync('seed/first-admin.sql',
`INSERT INTO admins (username,display_name,password_hash,password_salt,role_id,must_change_password) VALUES ('${q(u.toLowerCase())}','${q(name)}','${hash}','${salt.toString('hex')}',1,1);\n`);
console.log('Wrote seed/first-admin.sql. Run it on D1, then delete the file.');
