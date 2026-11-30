'use client';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {LockKeyhole,ArrowRight,BookOpen,Users,LifeBuoy,Plus,Search,RotateCw,LogOut,Pencil,Eye,EyeOff,Trash2,IndianRupee,Layers3,Upload,ShieldCheck,Check,Mail,MessageSquare,LoaderCircle,FileText,X} from 'lucide-react';
import {dateLabel,money,request,type Book,type BookFile,type Ticket} from '@/lib/types';
import Modal from './Modal';
import {useSite} from './SiteShell';
import {SESSION_COOKIE_MESSAGE} from '@/lib/terms';
type OrderRow={id:string;email:string;phone:string;title:string;price:number;status:string;delivery:string;createdAt:string};
type Workspace={books:Book[];orders:OrderRow[];tickets:Ticket[];demo:boolean};
const covers=['physics','mathematics','biology','chemistry'];

async function compressImage(file: File): Promise<File> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1200;
        const maxHeight = 800;
        let width = img.width;
        let height = img.height;
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob((blob) => {
            if (blob) {
              const compressed = new File([blob], file.name.replace(/\.[^/.]+$/, '.webp'), { type: 'image/webp' });
              resolve(compressed);
              return;
            }
            resolve(file);
          }, 'image/webp', 0.85);
        } else {
          resolve(file);
        }
      };
      img.onerror = () => resolve(file);
      img.src = e.target?.result as string;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

function BookEditor({book,onClose,onDone}:{book:Book|null;onClose:()=>void;onDone:()=>void}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[cover,setCover]=useState(book?.cover||'/art/physics.webp');
  const [customCoverPreview,setCustomCoverPreview]=useState<string|null>(book?.cover&&!covers.some(c=>`/art/${c}.webp`===book.cover)?book.cover:null);
  const [customCoverFile,setCustomCoverFile]=useState<File|null>(null);
  const [existingFiles,setExistingFiles]=useState<BookFile[]>(book?.files||[]);
  const [newFiles,setNewFiles]=useState<{file:File;title:string}[]>([]);
  const coverInputRef=useRef<HTMLInputElement>(null);
  const pdfInputRef=useRef<HTMLInputElement>(null);

  async function handleCoverFile(e:React.ChangeEvent<HTMLInputElement>){
    const file=e.target.files?.[0];
    if(!file)return;
    setError('');
    const compressed = await compressImage(file);
    setCustomCoverFile(compressed);
    const url=URL.createObjectURL(compressed);
    setCustomCoverPreview(url);
    setCover(url);
  }

  function handlePdfFiles(e:React.ChangeEvent<HTMLInputElement>){
    if(!e.target.files?.length)return;
    const filesArray=Array.from(e.target.files);
    const oversized=filesArray.find(f=>f.size>4*1024*1024);
    if(oversized){setError(`PDF "${oversized.name}" (${(oversized.size/(1024*1024)).toFixed(1)} MB) exceeds 4 MB limit. Please compress the PDF before uploading.`);return;}
    setError('');
    const prepared=filesArray.map(f=>({
      file:f,
      title:f.name.replace(/\.[^/.]+$/,'').trim()
    }));
    setNewFiles(prev=>[...prev,...prepared]);
    if(e.target)e.target.value='';
  }

  function updateExistingTitle(id:string,title:string){
    setExistingFiles(prev=>prev.map(f=>f.id===id?{...f,title}:f));
  }
  function updateNewTitle(index:number,title:string){
    setNewFiles(prev=>prev.map((item,i)=>i===index?{...item,title}:item));
  }
  function removeNewFile(index:number){setNewFiles(prev=>prev.filter((_,i)=>i!==index));}
  function removeExistingFile(id:string){setExistingFiles(prev=>prev.filter(f=>f.id!==id));}

  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!book && newFiles.length===0){setError('Upload at least one PDF book or chapter.');return;}
    if(book && existingFiles.length===0 && newFiles.length===0 && !book.hasFile){setError('Upload at least one PDF file.');return;}
    setBusy(true);setError('');
    const form=new FormData(e.currentTarget);
    form.set('published',String(form.get('published')==='on'));
    form.set('cover',cover);
    if(customCoverFile)form.set('coverFile',customCoverFile);
    if(book)form.set('id',book.id);
    form.set('keepFileIds',existingFiles.map(f=>f.id).join(','));
    form.set('fileTitles',JSON.stringify(Object.fromEntries(existingFiles.map(f=>[f.id,f.title.trim()]))));
    form.set('newFileTitles',JSON.stringify(newFiles.map(f=>f.title.trim())));
    form.delete('pdf');
    for(const item of newFiles){
      form.append('pdf',item.file);
    }
    try{
      const r=await fetch('/api/portal/admin/book',{method:'POST',body:form});
      const resText=await r.text();
      let d:any={};
      try{d=JSON.parse(resText);}catch{d={error:resText};}
      if(!r.ok){
        if(r.status===413||resText.includes('Request Entity Too Large')){
          throw new Error('Total upload size exceeds 4.5 MB server limit. Please compress your PDF files.');
        }
        throw new Error(d.error||resText||'Failed to save book.');
      }
      if(typeof window!=='undefined'){
        try{
          const isPub = form.get('published') === 'true';
          const bookId = book?.id;
          if (bookId) {
            const overrides = JSON.parse(localStorage.getItem('chapterly_draft_overrides') || '{}');
            if (!isPub) overrides[bookId] = false;
            else delete overrides[bookId];
            localStorage.setItem('chapterly_draft_overrides', JSON.stringify(overrides));
          }
          const ch=new BroadcastChannel('chapterly_catalog');
          ch.postMessage({type:'CATALOG_UPDATED'});
          ch.close();
        }catch{}
        localStorage.setItem('chapterly_catalog_sync',String(Date.now()));
      }
      onDone();
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <Modal wide label={book?'Edit book':'Add a book'} onClose={()=>{if(!busy)onClose();}}><div className="modal-padding"><span className="eyebrow">CATALOGUE MANAGEMENT</span><h2>{book?'Edit book':'Add a new book'}</h2><p className="muted">Manage the details students see on your bookshelf.</p><form className="stack-form" onSubmit={save}><label>Book title<input name="title" required minLength={3} maxLength={100} defaultValue={book?.title} placeholder="e.g. Physics Essentials"/></label><div className="form-grid"><label>Subject<input name="subject" required maxLength={40} defaultValue={book?.subject||'Physics'}/></label><label>Class<select name="grade" defaultValue={book?.grade||12}>{Array.from({length:12},(_,i)=><option key={i} value={i+1}>Class {i+1}</option>)}</select></label><label>Board<input name="board" required maxLength={24} defaultValue={book?.board||'CBSE'}/></label><label>Price (₹)<input name="price" type="number" min={1} max={50000} step={1} required defaultValue={book?.price||350}/></label></div><label>Description<textarea name="description" rows={2} required maxLength={800} defaultValue={book?.description} placeholder="What will students learn?"/></label><label>Syllabus <small>One chapter per line</small><textarea name="chapters" rows={4} required maxLength={3000} defaultValue={book?.chapters.join('\n')} placeholder={'Chapter one\nChapter two'}/></label><div><div className="field-title">Cover style</div><div className="cover-choices">{covers.map(c=><button type="button" aria-label={'Use '+c+' cover'} aria-pressed={cover===`/art/${c}.webp`} className={cover===`/art/${c}.webp`?'active':''} onClick={()=>setCover(`/art/${c}.webp`)} key={c}><img src={`/art/${c}.webp`} alt={c+' cover'}/></button>)}{customCoverPreview&&<button type="button" aria-label="Use custom uploaded cover" aria-pressed={cover===customCoverPreview} className={cover===customCoverPreview?'active':''} onClick={()=>setCover(customCoverPreview)} title="Custom uploaded cover"><img src={customCoverPreview} alt="Custom cover"/></button>}<button type="button" className="custom-cover-btn" onClick={()=>coverInputRef.current?.click()} title="Upload custom cover photo (3:2 ratio recommended, e.g. 720×480 px)" aria-label="Upload custom cover photo"><span className="upload-cover-placeholder"><Plus size={16}/><small>{customCoverPreview?'Change':'Add custom'}</small></span></button><input type="file" ref={coverInputRef} accept="image/png,image/jpeg,image/webp,image/jpg" onChange={handleCoverFile} style={{display:'none'}}/></div><p className="fine-print" style={{marginTop:'7px',color:'#7c7287'}}>📐 <strong>Recommended ratio: 3:2</strong> (Standard card view: <strong>720 × 480 px</strong>, min 600 × 400 px). Supports JPG, PNG, or WebP.</p></div><label>Book badge<select name="badge" defaultValue={book?.badge||''}><option value="">None</option><option>Bestseller</option><option>New release</option><option>Revision pick</option></select></label>
  <div className="upload-section"><div className="field-title" style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}><span>PDF Books & Chapters</span><button type="button" className="text-button" onClick={()=>pdfInputRef.current?.click()}><Plus size={13}/>Add PDF(s)</button></div>
  {existingFiles.length>0&&<div className="attached-files-list">{existingFiles.map(f=><div key={f.id} className="attached-file-pill"><FileText size={14} className="file-icon"/><input type="text" className="file-title-edit-input" value={f.title} onChange={e=>updateExistingTitle(f.id,e.target.value)} placeholder="PDF title / chapter name" title="Click to rename PDF"/><span className="file-meta">({f.pages} pages)</span><button type="button" className="remove-file-btn" onClick={()=>removeExistingFile(f.id)} title="Remove file"><X size={13}/></button></div>)}</div>}
  {newFiles.length>0&&<div className="attached-files-list" style={{marginTop:existingFiles.length?'6px':'0'}}>{newFiles.map((item,i)=><div key={i} className="attached-file-pill"><FileText size={14} className="file-icon"/><input type="text" className="file-title-edit-input" value={item.title} onChange={e=>updateNewTitle(i,e.target.value)} placeholder="PDF title / chapter name" title="Click to rename PDF"/><span className="file-meta">({(item.file.size/(1024*1024)).toFixed(1)} MB)</span><button type="button" className="remove-file-btn" onClick={()=>removeNewFile(i)} title="Remove file"><X size={13}/></button></div>)}</div>}
  {existingFiles.length===0&&newFiles.length===0&&<div className="upload-field" onClick={()=>pdfInputRef.current?.click()} style={{cursor:'pointer'}}><span><Upload size={15}/>{book?.hasFile?'Replace or add PDF files':'Upload PDF books (select 1 or multiple)'}</span><small>Select 1, 2, 3, 4 or more PDFs (Theory, Exercises, Notes). A separate 3-page preview is created automatically for each PDF.</small></div>}
  <input type="file" ref={pdfInputRef} accept="application/pdf,.pdf" multiple onChange={handlePdfFiles} style={{display:'none'}}/>
  <p className="fine-print" style={{marginTop:'5px',color:'#7c7287'}}>💡 <strong>Multiple PDFs supported:</strong> You can attach 1 to 10 PDF files per book. Students get all attached PDFs upon purchase and can preview each one.</p>
  </div>
  <label className="check-label"><input type="checkbox" name="published" defaultChecked={book?.published??true}/><span>Publish this book in the student bookstore</span></label>{error&&<p role="alert" className="error-box">{error}</p>}<div className="form-actions"><button type="button" className="btn secondary" onClick={onClose} disabled={busy}>Cancel</button><button className="btn primary" disabled={busy}>{busy?'Saving…':'Save book'}<Check size={15}/></button></div></form></div></Modal>;
}
export default function AdminStudio(){
  const {notify}=useSite(),[auth,setAuth]=useState<boolean|null>(null),[configured,setConfigured]=useState(true),[data,setData]=useState<Workspace|null>(null),[tab,setTab]=useState<'books'|'crm'|'tickets'>('books'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[search,setSearch]=useState(''),[editor,setEditor]=useState<Book|null|false>(false),[ticket,setTicket]=useState<Ticket|null>(null);
  const load=useCallback(async()=>{setError('');try{setData(await request<Workspace>('/api/portal/admin'));}catch(e){setError((e as Error).message);}},[]);
  useEffect(()=>{request<{authenticated:boolean;configured:boolean}>('/api/portal/admin-session').then(async r=>{setConfigured(r.configured);setAuth(r.authenticated);if(r.authenticated)await load();}).catch(e=>{setError(e.message);setAuth(false);});},[load]);
  async function login(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError('');try{await request('/api/portal/admin/login',{password:f.get('password')});let session=await request<{authenticated:boolean}>('/api/portal/admin-session');if(!session.authenticated){await new Promise(r=>setTimeout(r,350));session=await request<{authenticated:boolean}>('/api/portal/admin-session');}if(!session.authenticated)throw new Error(SESSION_COOKIE_MESSAGE);setAuth(true);await load();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
  async function action(path:string,body:unknown,success:string){
    setBusy(true);setError('');
    try{
      await request('/api/portal/admin/'+path,body);
      notify(success);
      if(typeof window!=='undefined'){
        try{
          if (path === 'publish' && typeof body === 'object' && body !== null && 'id' in body && 'published' in body) {
            const b = body as { id: string; published: boolean };
            const overrides = JSON.parse(localStorage.getItem('chapterly_draft_overrides') || '{}');
            if (b.published === false) {
              overrides[b.id] = false;
            } else {
              delete overrides[b.id];
            }
            localStorage.setItem('chapterly_draft_overrides', JSON.stringify(overrides));
          }
          if (path === 'delete' && typeof body === 'object' && body !== null && 'id' in body) {
            const b = body as { id: string };
            const overrides = JSON.parse(localStorage.getItem('chapterly_draft_overrides') || '{}');
            delete overrides[b.id];
            localStorage.setItem('chapterly_draft_overrides', JSON.stringify(overrides));
            const deletedIds: string[] = JSON.parse(localStorage.getItem('chapterly_deleted_ids') || '[]');
            if (!deletedIds.includes(b.id)) deletedIds.push(b.id);
            localStorage.setItem('chapterly_deleted_ids', JSON.stringify(deletedIds));
          }
          const ch=new BroadcastChannel('chapterly_catalog');
          ch.postMessage({type:'CATALOG_UPDATED',path,body});
          ch.close();
        }catch{}
        localStorage.setItem('chapterly_catalog_sync',String(Date.now()));
      }
      await load();
      return true;
    }catch(e){
      setError((e as Error).message);
      return false;
    }finally{
      setBusy(false);
    }
  }
  if(auth===null)return <div className="loading-panel tall"><LoaderCircle className="spin" size={22}/>Opening the studio…</div>;
  if(!auth)return <section className="admin-login-wrap"><div className="admin-login"><div className="feature-icon"><LockKeyhole/></div><span className="eyebrow">CHAPTERLY STUDIO</span><h1>Admin workspace<span>.</span></h1><p className="muted">A private space to manage your books, orders and student support.</p>{!configured&&<div className="notice">Administrator access needs private setup. Follow the server-side setup instructions in README; there is no public default password.</div>}<form onSubmit={login} className="stack-form"><label>Administrator password<input type="password" name="password" required maxLength={256} autoComplete="current-password" placeholder="Enter your workspace password"/></label>{error&&<div role="alert" className="error-box"><span>{error}{error===SESSION_COOKIE_MESSAGE&&<><br/><a className="text-button" href="/admin" target="_blank" rel="noopener noreferrer">Open admin login in a new tab <ArrowRight size={12}/></a></>}</span></div>}<button className="btn primary full" disabled={busy}>{busy?'Signing in…':'Enter the studio'}<ArrowRight size={16}/></button></form><p className="secure-foot"><ShieldCheck size={13}/>Authorised administrators only</p></div></section>;
  const query=search.toLowerCase(),bookRows=data?.books.filter(b=>(b.title+' '+b.subject+' '+b.grade).toLowerCase().includes(query))||[],orderRows=data?.orders.filter(o=>(o.email+' '+o.phone+' '+o.title+' '+o.id).toLowerCase().includes(query))||[],ticketRows=data?.tickets.filter(t=>(t.email+' '+t.subject+' '+t.status).toLowerCase().includes(query))||[];
  return <><section className="page-intro"><div className="container intro-row"><div><div className="eyebrow line-label">CHAPTERLY STUDIO</div><h1>Workspace overview<span>.</span></h1><p>Your catalogue, customers and conversations.</p></div><button className="btn secondary" onClick={async()=>{try{await request('/api/portal/admin/logout',{});setAuth(false);setData(null);}catch(e){setError((e as Error).message);}}}><LogOut size={15}/>Sign out</button></div></section><div className="container page-content">{error&&<div className="error-box" role="alert">{error} <button onClick={load} className="text-button">Refresh</button></div>}{!data?<div className="loading-panel">Loading the workspace…</div>:<><div className="stat-grid"><div><span className="benefit-icon lilac"><BookOpen/></span><div><small>Published books</small><strong>{data.books.filter(b=>b.published).length}</strong></div></div><div><span className="benefit-icon sage"><IndianRupee/></span><div><small>Paid revenue</small><strong>{money(data.orders.filter(o=>o.status==='paid').reduce((a,o)=>a+o.price,0))}</strong></div></div><div><span className="benefit-icon peach"><Users/></span><div><small>Customer contacts</small><strong>{new Set(data.orders.map(o=>o.email)).size}</strong></div></div><div><span className="benefit-icon lilac"><LifeBuoy/></span><div><small>Open tickets</small><strong>{data.tickets.filter(t=>t.status==='Open').length}</strong></div></div></div>
  <div className="workspace-toolbar"><div className="pill-tabs">{([{id:'books',label:'Book catalogue',Icon:Layers3},{id:'crm',label:'Customer CRM',Icon:Users},{id:'tickets',label:'Support tickets',Icon:MessageSquare}] as const).map(t=><button key={t.id} className={tab===t.id?'active':''} onClick={()=>{setTab(t.id);setSearch('');}}><t.Icon size={15}/>{t.label}</button>)}</div><span className={'mini-tag '+(data.demo?'lilac':'mint')}>{data.demo?'Demo payments':'Live payments'}</span></div><div className="admin-toolbar"><label className="search-box"><Search size={15}/><input aria-label={'Search '+tab} value={search} onChange={e=>setSearch(e.target.value)} placeholder={tab==='books'?'Search books…':tab==='crm'?'Search email, phone or order…':'Search tickets…'}/></label><div className="inline-row"><button className="icon-button" aria-label="Refresh workspace" onClick={load}><RotateCw size={16}/></button>{tab==='books'&&<button className="btn primary" onClick={()=>setEditor(null)}><Plus size={15}/>Add book</button>}</div></div>
  {tab==='books'?<div className="table-wrap"><table><thead><tr><th>Book</th><th>Class / board</th><th>Price</th><th>Status</th><th>Manage</th></tr></thead><tbody>{bookRows.map(b=><tr key={b.id}><td><div className="table-book"><img src={b.cover} alt=""/><div><strong>{b.title}</strong><small>{b.subject} · {b.pages} pages</small></div></div></td><td>Class {b.grade} · {b.board}</td><td>{money(b.price)}</td><td><span className={'mini-tag '+(b.published?'mint':'neutral')}>{b.published?'Published':'Draft'}</span></td><td><div className="inline-row"><button className="icon-button" aria-label={'Edit '+b.title} title="Edit book" onClick={()=>setEditor(b)}><Pencil size={15}/></button><button className="icon-button" aria-label={(b.published?'Unpublish ':'Publish ')+b.title} title={b.published?'Unpublish book':'Publish book'} disabled={busy} onClick={()=>action('publish',{id:b.id,published:!b.published},b.published?'Book moved to drafts':'Book published')}>{b.published?<EyeOff size={15}/>:<Eye size={15}/>}</button><button className="icon-button danger-btn" aria-label={'Delete '+b.title} title="Delete book" disabled={busy} onClick={()=>{if(window.confirm(`Are you sure you want to permanently delete "${b.title}"? This cannot be undone.`))action('delete',{id:b.id},'Book deleted successfully');}}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table>{!bookRows.length&&<p className="loading-panel">No matching books.</p>}</div>:tab==='crm'?<div className="table-wrap"><table><thead><tr><th>Student contact</th><th>Book / order</th><th>Amount</th><th>Payment</th><th>PDF delivery</th></tr></thead><tbody>{orderRows.map(o=><tr key={o.id}><td><strong>{o.email}</strong><small>{o.phone}</small></td><td>{o.title}<small>#{o.id.slice(0,8)} · {dateLabel(o.createdAt)}</small></td><td>{money(o.price)}</td><td><span className={'mini-tag '+(o.status==='paid'?'mint':'lilac')}>{o.status}</span></td><td>{o.delivery==='demo'?'Demo · no email':o.delivery}{o.status==='paid'&&['failed','not configured','pending'].includes(o.delivery)&&<button className="text-button" disabled={busy} onClick={()=>action('resend',{id:o.id},'Email delivery status updated')}><Mail size={12}/>Retry delivery</button>}</td></tr>)}</tbody></table>{!orderRows.length&&<div className="quiet-empty"><Users size={23}/><div><strong>{query?'No matching orders':'No orders yet'}</strong><p>Checkout contacts and order details will appear here.</p></div></div>}</div>:<div>{ticketRows.length?ticketRows.map(t=><article key={t.id} className="ticket-row"><div className="inline-row spread"><span className="section-label">#{t.id.slice(0,8)} · {dateLabel(t.createdAt)}</span><span className={'mini-tag '+(t.status==='Open'?'lilac':'mint')}>{t.status}</span></div><h3>{t.subject}</h3><small className="muted">{t.email}{t.orderId?' · Order #'+t.orderId.slice(0,8):''}</small><p>{t.message}</p>{t.status==='Open'?<button className="btn secondary" onClick={()=>setTicket(t)}>Reply & resolve <ArrowRight size={13}/></button>:<div className="reply"><Check size={14}/><p>{t.reply}</p></div>}</article>):<div className="quiet-empty"><LifeBuoy size={24}/><div><strong>No tickets to show</strong><p>New student requests will appear here.</p></div></div>}</div>}</>}
  </div>{editor!==false&&<BookEditor book={editor} onClose={()=>setEditor(false)} onDone={()=>{setEditor(false);notify('Book saved to the catalogue');void load();}}/>}{ticket&&<Modal label="Resolve support ticket" onClose={()=>setTicket(null)}><div className="modal-padding"><span className="eyebrow">STUDENT SUPPORT</span><h2>Resolve ticket</h2><div className="notice">{ticket.message}</div><form className="stack-form" onSubmit={async e=>{e.preventDefault();const reply=new FormData(e.currentTarget).get('reply');if(await action('resolve',{id:ticket.id,reply},'Ticket resolved. Your reply is visible to the student.'))setTicket(null);}}><label>Your reply<textarea name="reply" required minLength={3} maxLength={2000} rows={4} placeholder="Explain the resolution to the student…"/></label>{error&&<p className="error-box">{error}</p>}<button className="btn primary" disabled={busy}>Send reply & resolve <Check size={15}/></button></form></div></Modal>}</>;
}
