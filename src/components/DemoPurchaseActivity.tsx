'use client';

import {useEffect,useState} from 'react';
import {ShoppingBag} from 'lucide-react';
import {request,type Book} from '@/lib/types';

// Fictional activity only. Neither the count nor these entries represent paid orders.
const examples=[
  {name:'Aarav',city:'Jaipur'},
  {name:'Ananya',city:'Delhi'},
  {name:'Rohan',city:'Pune'},
  {name:'Ishita',city:'Lucknow'},
  {name:'Kabir',city:'Indore'},
  {name:'Meera',city:'Bhopal'},
];
type Activity={demo:true;baseCount:number;elapsedSeconds:number};

export default function DemoPurchaseActivity({books}:{books:Pick<Book,'id'|'title'>[]}){
  const [elapsed,setElapsed]=useState(0),[baseCount,setBaseCount]=useState(449);
  useEffect(()=>{
    let localReference=Date.now(),initialSeconds=0,cancelled=false;
    const tick=()=>{if(!cancelled)setElapsed(Math.max(0,initialSeconds+Math.floor((Date.now()-localReference)/1000)));};
    void request<Activity>('/api/portal/demo-activity').then(activity=>{
      if(cancelled||activity.demo!==true||!Number.isSafeInteger(activity.baseCount)||!Number.isSafeInteger(activity.elapsedSeconds))return;
      initialSeconds=Math.max(0,activity.elapsedSeconds);localReference=Date.now();setBaseCount(activity.baseCount);tick();
    }).catch(()=>{/* The clearly labelled demo can continue locally if the network is unavailable. */});
    const timer=setInterval(tick,1000);
    return()=>{cancelled=true;clearInterval(timer);};
  },[]);
  const minute=Math.floor(elapsed/60),person=examples[minute%examples.length];
  const book=books.length?books[minute%books.length]:null;
  const age=elapsed%60,count=baseCount+minute;
  return <aside className="demo-purchase-activity" aria-label="Demo purchase activity">
    <span className="demo-activity-icon" aria-hidden="true"><ShoppingBag size={15} strokeWidth={1.7}/></span>
    <div className="demo-activity-copy">
      <div className="demo-activity-heading"><span className="demo-activity-dot" aria-hidden="true"/><span>Demo activity</span><span className="demo-activity-disclaimer">Simulated purchases</span><span className="demo-activity-count" aria-label={`${count} demo purchases`}><strong>{count.toLocaleString('en-IN')}</strong> purchased</span><span className="demo-activity-age" aria-hidden="true">{age<5?'just now':`${age}s ago`}</span></div>
      <p className="demo-activity-message" aria-live="polite" aria-atomic="true">{book?<><strong>{person.name}</strong> from {person.city} bought <strong>{book.title}</strong></>:'A new sample purchase appears here every minute.'}</p>
    </div>
  </aside>;
}
