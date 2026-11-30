import { Pool } from 'pg';
import { SCHEMA_SQL } from '../src/db';

const NEON_URL = 'postgresql://neondb_owner:npg_yq6lgdaM7mfL@ep-falling-silence-awt99wyp-pooler.c-12.us-east-1.aws.neon.tech/neondb?sslmode=require';

async function check() {
  const pool = new Pool({
    connectionString: NEON_URL,
    ssl: { rejectUnauthorized: false }
  });

  const res = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'");
  console.log('Tables in Neon:', res.rows.map(r => r.table_name));

  if (res.rows.length === 0) {
    console.log('Initializing schema in Neon...');
    await pool.query(SCHEMA_SQL);
    console.log('Schema initialized successfully!');
  } else {
    // Check books
    try {
      const booksRes = await pool.query("SELECT id, title, published FROM chapterly_books");
      console.log('Books in Neon (' + booksRes.rows.length + '):', booksRes.rows);
    } catch (e: any) {
      console.log('Error querying books in Neon:', e.message);
    }
  }

  await pool.end();
}

check().catch(console.error);
