'use client';
import {Bookmark,ArrowUpRight,FileText,Layers3,Star,Sparkles} from 'lucide-react';
import type {Book} from '@/lib/types';
import {money} from '@/lib/types';
import {useSite} from './SiteShell';
export default function BookCard({book,onOpen}:{book:Book;onOpen:(b:Book)=>void}){
  const {saved,toggleSaved}=useSite(),isSaved=saved.includes(book.id);
  return <article className={'book-card subject-'+book.subject.toLowerCase()}><div className="book-art"><button className="cover-button" aria-label={'View '+book.title} onClick={()=>onOpen(book)}><img src={book.cover} alt={book.subject+' hardcover study book'} width="720" height="480" loading="lazy"/></button>{book.badge&&<span className={'cover-badge '+(book.badge==='Bestseller'?'bestseller':'new-release')}>{book.badge==='Bestseller'?<Star size={10} fill="currentColor"/>:<Sparkles size={11}/>} {book.badge}</span>}<button className={'save-button '+(isSaved?'saved':'')} title={isSaved?'Remove saved book':'Save to my library'} aria-label={(isSaved?'Unsave ':'Save ')+book.title} aria-pressed={isSaved} onClick={()=>toggleSaved(book.id)}><Bookmark size={15} fill={isSaved?'currentColor':'none'} strokeWidth={1.7}/></button></div>
  <div className="book-info"><div className="book-kicker"><span>Class {book.grade}</span><i/>{book.board}</div><p className="book-subject">Subject: <strong>{book.subject}</strong></p><h3><button onClick={()=>onOpen(book)}>{book.title}</button></h3><div className="book-specs"><span><Layers3 size={13}/>{book.chapters.length} chapters</span><i/><span><FileText size={13}/>PDF book</span></div><div className="book-bottom"><strong>{money(book.price)}</strong><button className="view-book" onClick={()=>onOpen(book)}>View book <ArrowUpRight size={15}/></button></div></div></article>;
}
