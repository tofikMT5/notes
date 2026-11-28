import Library from '@/components/Library';
import {getCatalog} from '@/lib/catalog';
export const dynamic='force-dynamic';
export const metadata={title:'My library'};
export default async function LibraryPage(){return <Library books={await getCatalog()}/>;}
