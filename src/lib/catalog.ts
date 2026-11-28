import 'server-only';
import { db } from '@/db';
import { books } from '@/db/schema';
import { asc, eq } from 'drizzle-orm';
import type { Book } from './types';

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
  if (!seeded) seeded = db.insert(books).values(seedBooks).onConflictDoNothing().then(()=>{}).catch((e: unknown)=>{ seeded=null; throw e; });
  return seeded;
}
export async function getCatalog() {
  await ensureCatalog();
  return db.select().from(books).where(eq(books.published,true)).orderBy(asc(books.position));
}
