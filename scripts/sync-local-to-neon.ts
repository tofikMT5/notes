import { PGlite } from '@electric-sql/pglite';
import { Pool } from 'pg';
import fs from 'node:fs';
import path from 'node:path';

const DB_SNAPSHOT_FILE = path.join(process.cwd(), '.chapterly_db.tar.gz');
const NEON_URL = 'postgresql://neondb_owner:npg_yq6lgdaM7mfL@ep-falling-silence-awt99wyp-pooler.c-12.us-east-1.aws.neon.tech/neondb?sslmode=require';

async function migrate() {
  console.log('Loading local snapshot...');
  const fileBuf = fs.readFileSync(DB_SNAPSHOT_FILE);
  const localPg = new PGlite({ loadDataDir: new Blob([fileBuf]) });
  await localPg.waitReady;
  console.log('Local PGlite ready.');

  const neonPool = new Pool({
    connectionString: NEON_URL,
    ssl: { rejectUnauthorized: false }
  });
  console.log('Connected to Neon.');

  // 1. Sync Books
  const booksRes = await localPg.query('SELECT * FROM chapterly_books');
  console.log(`Found ${booksRes.rows.length} books in local database.`);

  for (const b of booksRes.rows as any[]) {
    await neonPool.query(`
      INSERT INTO chapterly_books (id, title, subject, grade, board, price, description, cover, badge, chapters, pages, has_file, published, position)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        subject = EXCLUDED.subject,
        grade = EXCLUDED.grade,
        board = EXCLUDED.board,
        price = EXCLUDED.price,
        description = EXCLUDED.description,
        cover = EXCLUDED.cover,
        badge = EXCLUDED.badge,
        chapters = EXCLUDED.chapters,
        pages = EXCLUDED.pages,
        has_file = EXCLUDED.has_file,
        published = EXCLUDED.published,
        position = EXCLUDED.position;
    `, [
      b.id, b.title, b.subject, b.grade, b.board, b.price, b.description, b.cover,
      b.badge, JSON.stringify(b.chapters), b.pages, b.has_file, b.published, b.position
    ]);
    console.log(`Synced book: [${b.published ? 'LIVE' : 'DRAFT'}] ${b.title} (${b.id})`);
  }

  // 2. Sync Book Files (PDF attachments)
  const filesRes = await localPg.query('SELECT * FROM chapterly_book_files');
  console.log(`\nFound ${filesRes.rows.length} attached files in local database.`);

  for (const f of filesRes.rows as any[]) {
    await neonPool.query(`
      INSERT INTO chapterly_book_files (id, book_id, title, full_pdf, preview_pdf, pages, position)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (id) DO UPDATE SET
        book_id = EXCLUDED.book_id,
        title = EXCLUDED.title,
        full_pdf = EXCLUDED.full_pdf,
        preview_pdf = EXCLUDED.preview_pdf,
        pages = EXCLUDED.pages,
        position = EXCLUDED.position;
    `, [
      f.id, f.book_id, f.title, f.full_pdf, f.preview_pdf, f.pages, f.position
    ]);
    console.log(`Synced file: ${f.title} (${f.pages} pages, for ${f.book_id})`);
  }

  // Verify Neon counts
  const neonBooks = await neonPool.query('SELECT id, title, published, pages FROM chapterly_books ORDER BY position ASC');
  console.log('\n--- Final Books in Neon ---');
  for (const b of neonBooks.rows) {
    console.log(`- [${b.published ? 'LIVE' : 'DRAFT'}] ${b.title} (${b.id})`);
  }

  const neonFiles = await neonPool.query('SELECT id, book_id, title, pages FROM chapterly_book_files ORDER BY position ASC');
  console.log('\n--- Final Attached Files in Neon ---');
  for (const f of neonFiles.rows) {
    console.log(`- [${f.book_id}] ${f.title} (${f.pages} pages)`);
  }

  await localPg.close();
  await neonPool.end();
  console.log('\nMigration complete! Neon database is now 100% synchronized.');
}

migrate().catch(err => {
  console.error('Migration error:', err);
  process.exit(1);
});
