import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const DB_SNAPSHOT_FILE = path.join(process.cwd(), '.chapterly_db.tar.gz');

async function main() {
  console.log('Loading database snapshot from:', DB_SNAPSHOT_FILE);
  const fileBuf = fs.readFileSync(DB_SNAPSHOT_FILE);
  const pglite = new PGlite({ loadDataDir: new Blob([fileBuf]) });
  await pglite.waitReady;
  console.log('PGlite ready.');

  // Update all books to published = true
  const updateRes = await pglite.query('UPDATE chapterly_books SET published = true;');
  console.log('Updated rows:', updateRes.affectedRows);

  const booksRes = await pglite.query('SELECT id, title, published, pages FROM chapterly_books ORDER BY position ASC;');
  console.log('All books:');
  for (const row of booksRes.rows as any[]) {
    console.log(`- [${row.published ? 'LIVE' : 'DRAFT'}] ${row.title} (${row.id}) | Pages: ${row.pages}`);
  }

  const filesRes = await pglite.query('SELECT id, book_id, title, pages FROM chapterly_book_files ORDER BY position ASC;');
  console.log('All attached files:');
  for (const row of filesRes.rows as any[]) {
    console.log(`  * [${row.book_id}] ${row.title} (${row.pages} pages, id: ${row.id})`);
  }

  // Dump data dir
  console.log('Dumping snapshot...');
  const blob = await pglite.dumpDataDir('gzip');
  const buf = Buffer.from(await blob.arrayBuffer());
  await pglite.close();

  fs.writeFileSync(DB_SNAPSHOT_FILE, buf);
  console.log('Saved snapshot to disk, size:', buf.length);

  // Clean postmaster.pid from tar
  const tempDir = path.join(process.cwd(), '.temp_db_clean');
  if (fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
  fs.mkdirSync(tempDir, { recursive: true });
  execSync(`tar -xzf "${DB_SNAPSHOT_FILE}" -C "${tempDir}"`);
  const pidFile = path.join(tempDir, 'postmaster.pid');
  if (fs.existsSync(pidFile)) {
    fs.unlinkSync(pidFile);
    console.log('Removed postmaster.pid from snapshot.');
  }
  execSync(`tar -czf "${DB_SNAPSHOT_FILE}" -C "${tempDir}" .`);
  fs.rmSync(tempDir, { recursive: true, force: true });
  console.log('Clean snapshot successfully rebuilt!');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
