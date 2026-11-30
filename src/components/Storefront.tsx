'use client';
import dynamic from 'next/dynamic';
import {useEffect,useMemo,useState} from 'react';
import {GraduationCap,School,ChevronDown,Search,ShieldCheck,Zap,Sparkles,LayoutGrid,Rows3,ArrowDownUp,RotateCcw,ArrowDown,BookOpenCheck,LibraryBig,ScanLine,SlidersHorizontal} from 'lucide-react';
import type {Book} from '@/lib/types';
import BookCard from './BookCard';
import DemoPurchaseActivity from './DemoPurchaseActivity';
const BookDialog=dynamic(()=>import('./BookDialog'),{ssr:false});
type Filters={grade:string;board:string};const empty:Filters={grade:'',board:''};

function getDraftOverrides(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem('chapterly_draft_overrides') || '{}');
  } catch {
    return {};
  }
}

function getDeletedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem('chapterly_deleted_ids') || '[]');
  } catch {
    return [];
  }
}

export default function Storefront({books: initialBooks}:{books:Book[]}){
  const [booksList, setBooksList] = useState<Book[]>(() => {
    const list = (initialBooks || []).filter(b => b.published !== false);
    if (typeof window !== 'undefined') {
      const overrides = getDraftOverrides();
      const deleted = getDeletedIds();
      return list.filter(b => !deleted.includes(b.id) && overrides[b.id] !== false);
    }
    return list;
  });
  const [filters,setFilters]=useState<Filters>(empty),[sort,setSort]=useState('featured'),[layout,setLayout]=useState<'grid'|'list'>('grid'),[limit,setLimit]=useState(4),[active,setActive]=useState<Book|null>(null);

  useEffect(()=>{
    let active = true;
    async function refreshCatalog() {
      try {
        const res = await fetch('/api/portal/catalog', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (active && Array.isArray(data.books)) {
            const overrides = getDraftOverrides();
            const deleted = getDeletedIds();
            setBooksList(data.books.filter((b: Book) => {
              if (deleted.includes(b.id)) return false;
              if (overrides[b.id] === false) return false;
              if (overrides[b.id] === true) return true;
              return b.published !== false;
            }));
          }
        }
      } catch {}
    }
    refreshCatalog();

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('chapterly_catalog');
      channel.onmessage = (e) => {
        if (e.data?.path === 'delete' && e.data?.body?.id) {
          setBooksList(prev => prev.filter(b => b.id !== e.data.body.id));
        } else if (e.data?.path === 'publish' && e.data?.body?.id) {
          const { id, published } = e.data.body;
          if (published === false) {
            setBooksList(prev => prev.filter(b => b.id !== id));
          } else {
            refreshCatalog();
          }
        } else {
          refreshCatalog();
        }
      };
    } catch {}

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'chapterly_catalog_sync' || e.key === 'chapterly_draft_overrides' || e.key === 'chapterly_deleted_ids') refreshCatalog();
    };
    const handleFocus = () => refreshCatalog();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshCatalog();
    };
    window.addEventListener('focus', handleFocus);
    window.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('storage', handleStorage);
    return () => {
      active = false;
      channel?.close();
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  useEffect(()=>{try{if(localStorage.getItem('chapterly-remember')==='true'){const v=JSON.parse(localStorage.getItem('chapterly-filters')||'null');if(v&&typeof v.grade==='string'&&typeof v.board==='string'){const restored={grade:v.grade,board:v.board};setFilters(restored);localStorage.setItem('chapterly-filters',JSON.stringify(restored));}}}catch{}},[]);
  const change=(key:keyof Filters,value:string)=>{const f={...filters,[key]:value};setFilters(f);setLimit(4);if(localStorage.getItem('chapterly-remember')==='true')localStorage.setItem('chapterly-filters',JSON.stringify(f));};
  
  const publishedBooks = useMemo(() => booksList.filter(b => b.published !== false), [booksList]);
  const results=useMemo(()=>publishedBooks.filter(b=>(!filters.grade||String(b.grade)===filters.grade)&&(!filters.board||b.board===filters.board)).sort((a,b)=>sort==='low'?a.price-b.price:sort==='high'?b.price-a.price:sort==='az'?a.title.localeCompare(b.title):a.position-b.position),[publishedBooks,filters,sort]);
  const clear=()=>{setFilters(empty);setLimit(4);localStorage.removeItem('chapterly-filters');};
  const fields=[{key:'grade' as const,title:'Select class',all:'All classes',icon:GraduationCap,values:[...new Set(publishedBooks.map(b=>b.grade))].sort((a,b)=>a-b).map(n=>({v:String(n),l:'Class '+n}))},{key:'board' as const,title:'Select board',all:'All boards',icon:School,values:[...new Set(publishedBooks.map(b=>b.board))].sort().map(v=>({v,l:v}))}];

  return <><section className="hero"><div className="hero-grid"/><div className="container hero-inner"><div className="hero-copy"><span className="hero-pill"><Sparkles size={13} strokeWidth={1.8}/> YOUR DIGITAL STUDY SHELF</span><h1>Your syllabus,<br/><span>simplified<strong>.</strong></span></h1><p>Thoughtfully crafted books and notes for your class.<br className="desktop-break"/> Less searching, more learning.</p><div className="hero-trust"><span><ShieldCheck size={15}/>Syllabus aligned</span><i/><span><Zap size={15}/>Instant PDF access</span></div><DemoPurchaseActivity books={publishedBooks}/></div><div className="hero-visual" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><span className="math-doodle doodle-one">+</span><span className="math-doodle doodle-two">∴</span><img className="hero-art" src="/art/study-hero.webp" alt="" width="1200" height="800" fetchPriority="high"/><div className="figure-label"><span/> FIG. 01 — THE STUDY STACK</div></div></div></section>
  <div className="container finder-wrap"><form className="finder" onSubmit={e=>{e.preventDefault();document.getElementById('bookshelf')?.scrollIntoView({behavior:'smooth',block:'start'});}}>{fields.map(f=><label className="filter-field" key={f.key}><span className="filter-label"><f.icon size={16}/>{f.title}</span><span className="select-wrap"><select aria-label={f.title} value={filters[f.key]} onChange={e=>change(f.key,e.target.value)}><option value="">{f.all}</option>{f.values.map(v=><option value={v.v} key={v.v}>{v.l}</option>)}</select><ChevronDown size={15}/></span></label>)}<button className="btn primary find-button"><Search size={17}/>Find your notes</button></form></div>
  <section className="container bookshelf" id="bookshelf"><div className="shelf-header"><div><div className="eyebrow line-label">THE COLLECTION</div><div className="heading-count"><h2>Explore the bookshelf</h2><span className="count-tag">{results.length} books</span></div></div><div className="shelf-tools"><span className="sort-wrap"><ArrowDownUp size={14}/><select aria-label="Sort books" value={sort} onChange={e=>{setSort(e.target.value);setLimit(4);}}><option value="featured">Featured</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="az">Title: A–Z</option></select><ChevronDown size={13}/></span><div className="view-toggle"><button className={layout==='grid'?'selected':''} onClick={()=>setLayout('grid')} aria-label="Grid view" aria-pressed={layout==='grid'}><LayoutGrid size={16}/></button><button className={layout==='list'?'selected':''} onClick={()=>setLayout('list')} aria-label="List view" aria-pressed={layout==='list'}><Rows3 size={16}/></button></div></div></div>
  {Object.values(filters).some(Boolean)&&<div className="applied-filters"><SlidersHorizontal size={14}/>{[filters.grade?'Class '+filters.grade:'',filters.board].filter(Boolean).join(' · ')}<button onClick={clear}><RotateCcw size={12}/>Reset filters</button></div>}
  <span role="status" className="sr-only">{results.length} matching books</span>{results.length?<div className={'books-grid '+(layout==='list'?'list-view':'')}>{results.slice(0,limit).map(b=><BookCard key={b.id} book={b} onOpen={setActive}/>)}</div>:<div className="empty-state"><div className="feature-icon"><Search/></div><h3>No books on this shelf yet</h3><p>Try another class or board to find your study companion.</p><button className="btn secondary" onClick={clear}>Clear all filters</button></div>}
  {results.length>limit&&<div className="load-more"><button className="btn secondary" onClick={()=>setLimit(v=>v+4)}>Discover more books <ArrowDown size={15}/></button><span>Showing {limit} of {results.length} books</span></div>}</section>
  <section className="container benefits"><div><span className="benefit-icon lilac"><ScanLine/></span><span><strong>A peek before you pick</strong><small>Preview the first 3 pages for free.</small></span></div><div><span className="benefit-icon peach"><BookOpenCheck/></span><span><strong>Built for your syllabus</strong><small>Class-wise, chapter-wise learning.</small></span></div><div><span className="benefit-icon sage"><LibraryBig/></span><span><strong>One personal library</strong><small>Your books, ready when you are.</small></span></div></section>
  {active&&<BookDialog book={active} onClose={()=>setActive(null)}/>}</>;
}
