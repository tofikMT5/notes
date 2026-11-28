import { getCatalog } from '@/lib/catalog';
import Storefront from '@/components/Storefront';
export const dynamic='force-dynamic';
export default async function HomePage(){const books=await getCatalog();return <Storefront books={books}/>;}
