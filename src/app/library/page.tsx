import Library from '@/components/Library';
import { getCatalog } from '@/lib/catalog';
import type { Book } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';
export const metadata = { title: 'My library' };

export default async function LibraryPage(){
  const allBooks = await getCatalog();
  const publishedBooks = (allBooks as Book[]).filter((b: Book) => b.published !== false);
  return <Library books={publishedBooks}/>;
}
