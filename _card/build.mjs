// Builds card/mostlybirds.pkpass. `node _card/build.mjs csr` makes the key and certificate request first.
import { execFileSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';

const here = fileURLToPath(new URL('.', import.meta.url));
// Keys and certificates stay outside the repo, which is public.
const secrets = process.env.PASS_DIR ?? join(homedir(), '.mostlybirds-pass');
const out = process.env.PASS_OUT ?? join(here, '..', 'card', 'mostlybirds.pkpass');
const openssl = process.env.OPENSSL
  ?? ['C:/Program Files/Git/usr/bin/openssl.exe'].find(existsSync)
  ?? 'openssl';
const run = (...args) => execFileSync(openssl, args, { stdio: ['ignore', 'ignore', 'inherit'] });
const secret = (name) => join(secrets, name);

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (process.argv[2] === 'csr') {
  if (existsSync(secret('pass.key'))) fail(`${secret('pass.key')} already exists; not overwriting it.`);
  mkdirSync(secrets, { recursive: true });
  run('req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', secret('pass.key'),
    '-out', secret('pass.csr'), '-subj', '/CN=Mostly Birds Pass/emailAddress=hello@mostlybirds.dev');
  console.log(`Upload ${secret('pass.csr')} to Apple, then save the certificate as ${secret('pass.cer')}.`);
  process.exit();
}

for (const name of ['pass.key', 'pass.cer', 'AppleWWDRCAG4.cer']) {
  if (!existsSync(secret(name))) fail(`Missing ${secret(name)}. See _card/README.md.`);
}

const certificate = new X509Certificate(readFileSync(secret('pass.cer')));
const subject = Object.fromEntries(certificate.subject.split('\n').map((line) => line.split('=')));
if (!subject.UID?.startsWith('pass.') || !subject.OU) fail('pass.cer is not a Pass Type ID certificate.');
if (Date.parse(certificate.validTo) < Date.now()) fail(`pass.cer expired on ${certificate.validTo}. Renew it first.`);

const pass = JSON.parse(readFileSync(join(here, 'pass.json'), 'utf8'));
pass.passTypeIdentifier = subject.UID;
pass.teamIdentifier = subject.OU;

const files = new Map([['pass.json', Buffer.from(JSON.stringify(pass))]]);
for (const name of readdirSync(join(here, 'images')).filter((n) => n.endsWith('.png'))) {
  files.set(name, readFileSync(join(here, 'images', name)));
}
const manifest = Object.fromEntries([...files].map(([name, data]) => [name, createHash('sha1').update(data).digest('hex')]));
files.set('manifest.json', Buffer.from(JSON.stringify(manifest)));

const work = mkdtempSync(join(tmpdir(), 'pass-'));
try {
  writeFileSync(join(work, 'manifest.json'), files.get('manifest.json'));
  writeFileSync(join(work, 'cert.pem'), certificate.toString());
  writeFileSync(join(work, 'wwdr.pem'), new X509Certificate(readFileSync(secret('AppleWWDRCAG4.cer'))).toString());
  run('smime', '-sign', '-binary', '-in', join(work, 'manifest.json'), '-out', join(work, 'signature'), '-outform', 'DER',
    '-signer', join(work, 'cert.pem'), '-inkey', secret('pass.key'), '-certfile', join(work, 'wwdr.pem'));
  files.set('signature', readFileSync(join(work, 'signature')));
} finally {
  rmSync(work, { recursive: true, force: true });
}

writeFileSync(out, zip(files));
console.log(`Wrote ${out}`);

// An uncompressed zip, so the build needs no packages.
function zip(entries) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const path = Buffer.from(name);
    // Fields shared by both headers: version, flags, method, time, date (1980-01-01), CRC, sizes, name length.
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(0x21, 8);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(path.length, 22);

    const head = Buffer.alloc(4);
    head.writeUInt32LE(0x04034b50);
    local.push(head, common, path, data);

    const entry = Buffer.alloc(6);
    entry.writeUInt32LE(0x02014b50);
    entry.writeUInt16LE(20, 4);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    central.push(entry, common, tail, path);

    offset += 30 + path.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.size, 8);
  end.writeUInt16LE(entries.size, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}
