'use client';
import {useState} from 'react';
import dynamic from 'next/dynamic';
import {ArrowRight,BookOpen,FileText,LockKeyhole,ExternalLink,Layers3,CheckCircle2,Download} from 'lucide-react';
import {money,type Book} from '@/lib/types';
import Modal from './Modal';
const Checkout=dynamic(()=>import('./Checkout'),{ssr:false});
export default function BookDialog({book,onClose}:{book:Book;onClose:()=>void}){
  const [tab,setTab]=useState<'syllabus'|'preview'>('syllabus'),[checkout,setCheckout]=useState(false);
  if(checkout)return <Checkout book={book} onClose={onClose} onBack={()=>setCheckout(false)}/>;
  return <Modal wide label={book.title} onClose={onClose}><div className="book-dialog-top"><img src={book.cover} alt={book.title+' cover'}/><div><span className="eyebrow">CHAPTERLY EDITIONS</span><div className="book-kicker"><span>Class {book.grade}</span><i/>{book.board}</div><h2>{book.title}</h2><p>{book.description}</p><span className="detail-meta"><FileText size={14}/>{book.pages} pages <i/>English <i/>PDF</span></div></div>
  <div className="dialog-tabs"><button className={tab==='syllabus'?'active':''} onClick={()=>setTab('syllabus')}><Layers3 size={15}/>Syllabus</button><button className={tab==='preview'?'active':''} onClick={()=>setTab('preview')}><BookOpen size={15}/>Free preview <span>3 pages</span></button></div>
  {tab==='syllabus'?<div className="syllabus-body"><div className="section-label">INSIDE THIS BOOK</div><ol className="chapter-list">{book.chapters.map((c,i)=><li key={i}><span>{String(i+1).padStart(2,'0')}</span>{c}<CheckCircle2 size={14}/></li>)}</ol></div>:<div className="preview-body"><div className="inline-row spread"><span className="fine-print"><LockKeyhole size={12}/> Only the first 3 pages are included.</span><div className="inline-row" style={{gap:'8px'}}><a className="btn secondary small preview-download-btn" href={'/api/portal/preview/'+book.id+'?download=1'} download={book.id+'-preview.pdf'}><Download size={13}/>Download preview PDF</a><a className="text-button" target="_blank" rel="noreferrer" href={'/api/portal/preview/'+book.id}>Open PDF <ExternalLink size={12}/></a></div></div><iframe title={'Three-page preview of '+book.title} src={'/api/portal/preview/'+book.id+'#toolbar=1&view=FitH'} className="pdf-frame"/></div>}
  <div className="dialog-purchase"><div><small>One-time purchase</small><strong>{money(book.price)}</strong></div><button className="btn primary" onClick={()=>setCheckout(true)}>Get this book <ArrowRight size={17}/></button></div></Modal>;
}
