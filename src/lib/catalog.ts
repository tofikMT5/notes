import 'server-only';
import { db } from '@/db';
import { books, bookFiles } from '@/db/schema';
import { asc, eq, sql } from 'drizzle-orm';
import type { Book, BookFile } from './types';

const topics: Record<string, string[]> = {
  Physics: ['Electric charges and fields', 'Current electricity', 'Magnetic effects of current', 'Ray optics', 'Wave optics', 'Atoms and nuclei'],
  Mathematics: ['Real numbers', 'Polynomials', 'Linear equations', 'Quadratic equations', 'Triangles', 'Probability'],
  Biology: ['Cell structure', 'Inheritance and variation', 'Photosynthesis', 'Human physiology', 'Ecosystems', 'Biodiversity'],
  Chemistry: ['Solutions', 'Electrochemistry', 'Chemical kinetics', 'Coordination compounds', 'Organic chemistry', 'Biomolecules'],
};
const entries = [
  ['physics-essentials','Physics Essentials','Physics',12,'CBSE','Bestseller','Concepts, derivations and worked examples that make physics click.'],
  ['mathematics-mastery','Mathematics Mastery','Mathematics',10,'CBSE','','A clear path from key formulas to confident problem-solving.'],
  ['biology-companion','Biology Companion','Biology',12,'CBSE','New release','Explore living systems with clear explanations and guided revision.'],
  ['chemistry-decoded','Chemistry Decoded','Chemistry',12,'CBSE','','Understand the patterns behind reactions, formulas and equations.'],
  ['physics-foundations','Physics Foundations','Physics',10,'ICSE','','A focused foundation in forces, light, energy and electricity.'],
  ['mathematics-revision','Mathematics Revision Notes','Mathematics',12,'ISC','','A concise refresher on the mathematical foundations of senior school.'],
  ['biology-foundations','Biology Foundations','Biology',9,'ICSE','','Get to know cells, plant systems and the diversity of life.'],
  ['chemistry-foundations','Chemistry Foundations','Chemistry',11,'CBSE','','A step-by-step introduction to the language of chemistry.'],
] as const;
export const seedBooks: Book[] = entries.map(([id,title,subject,grade,board,badge,description],i) => ({
  id,title,subject,grade,board,badge,description,price: grade===12?350:250,cover:`/art/${subject.toLowerCase()}.webp`,
  chapters:topics[subject], pages:8,hasFile:false,published:true,position:i+1,
}));
let seeded: Promise<void> | null = null;
export function ensureCatalog() {
  if (!seeded) {
    seeded = (async () => {
      try {
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS chapterly_book_files (
            id text PRIMARY KEY,
            book_id text NOT NULL REFERENCES chapterly_books(id),
            title text NOT NULL,
            full_pdf text NOT NULL,
            preview_pdf text NOT NULL,
            pages integer NOT NULL DEFAULT 8,
            position integer NOT NULL DEFAULT 0,
            created_at timestamp NOT NULL DEFAULT now()
          );
        `);
      } catch {}
      const existing = await db.select({ id: books.id }).from(books).limit(1);
      if (existing.length === 0) {
        await db.insert(books).values(seedBooks).onConflictDoNothing();
      }
    })().catch((e: unknown) => { seeded = null; throw e; });
  }
  return seeded;
}
export async function getCatalog() {
  await ensureCatalog();
  const bookList = await db.select().from(books).where(eq(books.published,true)).orderBy(asc(books.position));
  const allFiles = await db.select({
    id: bookFiles.id,
    bookId: bookFiles.bookId,
    title: bookFiles.title,
    pages: bookFiles.pages,
    position: bookFiles.position,
  }).from(bookFiles).orderBy(asc(bookFiles.position));
  const filesMap: Record<string, BookFile[]> = {};
  for (const f of allFiles) {
    if (!filesMap[f.bookId]) filesMap[f.bookId] = [];
    filesMap[f.bookId].push(f);
  }
  return bookList.map((b: any) => ({
    ...b,
    files: filesMap[b.id] || []
  }));
}
