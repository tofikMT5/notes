'use client';
import { useEffect,useRef,type ReactNode } from 'react';
import { X } from 'lucide-react';
export default function Modal({children,onClose,label,wide=false}:{children:ReactNode;onClose:()=>void;label:string;wide?:boolean}){
  const ref=useRef<HTMLDialogElement>(null),close=useRef(onClose);close.current=onClose;
  useEffect(()=>{const dialog=ref.current;const before=document.activeElement as HTMLElement|null;dialog?.showModal();const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{dialog?.close();document.body.style.overflow=old;before?.focus();};},[]);
  return <dialog ref={ref} className={'dialog '+(wide?'dialog-wide':'')} aria-label={label} onCancel={e=>{e.preventDefault();close.current();}} onClick={e=>{if(e.target===ref.current){const r=ref.current.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close.current();}}}>
    <button className="icon-button dialog-close" aria-label="Close dialog" onClick={onClose}><X size={18}/></button>{children}
  </dialog>;
}
