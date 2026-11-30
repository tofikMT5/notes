import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

const DB_SNAPSHOT_FILE = path.join(process.cwd(), '.chapterly_db.tar.gz');

async function run() {
  console.log('Loading snapshot from:', DB_SNAPSHOT_FILE);
  const fileBuf = fs.readFileSync(DB_SNAPSHOT_FILE);
  const pglite = new PGlite({ loadDataDir: new Blob([fileBuf]) });
  await pglite.waitReady;
  console.log('PGlite ready.');

  // Check current physics-essentials
  const curr = await pglite.query("SELECT id, title, subject, grade, board, badge, cover, price, pages, published FROM chapterly_books WHERE id = 'physics-essentials'");
  console.log('Current physics-essentials:', curr.rows[0]);

  // Update physics-essentials to Hindi, Class 10, CBSE, published = true
  await pglite.query(`
    UPDATE chapterly_books 
    SET title = 'Hindi',
        subject = 'Hindi',
        grade = 10,
        board = 'CBSE',
        badge = 'Bestseller',
        price = 350,
        pages = 104,
        published = true
    WHERE id = 'physics-essentials'
  `);

  // Update mathematics-mastery to published = true as requested by user
  await pglite.query(`
    UPDATE chapterly_books
    SET published = true
    WHERE id = 'mathematics-mastery'
  `);

  // Update remaining 6 books to published = false (DRAFT)
  await pglite.query(`
    UPDATE chapterly_books
    SET published = false
    WHERE id NOT IN ('physics-essentials', 'mathematics-mastery')
  `);

  // Verify
  const booksRes = await pglite.query("SELECT id, title, published, grade, board, pages, price FROM chapterly_books ORDER BY position ASC");
  console.log('\n--- Updated Books in Database ---');
  for (const b of booksRes.rows as any[]) {
    console.log(`- [${b.published ? 'LIVE / PUBLISHED' : 'DRAFT'}] ${b.title} (${b.id}) | Class ${b.grade} · ${b.board} | ₹${b.price} | ${b.pages} pages`);
  }

  const filesRes = await pglite.query("SELECT id, book_id, title, pages FROM chapterly_book_files ORDER BY position ASC");
  console.log(`\n--- Attached Files (${filesRes.rows.length}) ---`);
  for (const f of filesRes.rows as any[]) {
    console.log(`  * [${f.book_id}] ${f.title} (${f.pages} pages)`);
  }

  // Dump cleanly using PGlite's native dumpDataDir('gzip')
  console.log('\nDumping clean snapshot with PGlite native dumpDataDir...');
  const blob = await pglite.dumpDataDir('gzip');
  const buf = Buffer.from(await blob.arrayBuffer());
  await pglite.close();

  fs.writeFileSync(DB_SNAPSHOT_FILE, buf);
  console.log('Successfully wrote clean .chapterly_db.tar.gz! Size:', buf.length);
}

run().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
