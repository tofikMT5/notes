import { getCatalog } from '@/lib/catalog';
import Storefront from '@/components/Storefront';
import type { Book } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

export default async function HomePage(){
  const allBooks = await getCatalog();
  const publishedBooks = (allBooks as Book[]).filter((b: Book) => b.published !== false);
  return <Storefront books={publishedBooks}/>;
}
