'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {ShieldCheck,RefreshCw} from 'lucide-react';
import {request,type ChallengeValue} from '@/lib/types';
type CaptchaApi={render:(el:HTMLElement,opts:Record<string,unknown>)=>number;reset:(id:number)=>void};
export default function Challenge({onChange,version=0}:{onChange:(v:ChallengeValue)=>void;version?:number}){
  const [challenge,setChallenge]=useState<{id?:string;question?:string;siteKey?:string}>({}),[error,setError]=useState(''),[answer,setAnswer]=useState('');
  const host=useRef<HTMLDivElement>(null),cb=useRef(onChange);cb.current=onChange;
  const load=useCallback(async()=>{setError('');setAnswer('');cb.current({});try{setChallenge(await request('/api/portal/challenge'));}catch(e){setError((e as Error).message);}},[]);
  useEffect(()=>{void load();},[load,version]);
  useEffect(()=>{if(!challenge.siteKey||!host.current)return;let stopped=false;let timer:ReturnType<typeof setTimeout>;let widget:number|undefined;const el=host.current;el.replaceChildren();const inner=document.createElement('div');el.appendChild(inner);
    const render=()=>{if(stopped)return;const api=(window as Window&{grecaptcha?:CaptchaApi}).grecaptcha;if(api?.render){widget=api.render(inner,{sitekey:challenge.siteKey,callback:(token:string)=>cb.current({captchaToken:token}),'expired-callback':()=>cb.current({}),'error-callback':()=>setError('Verification could not load. Please retry.')});}else timer=setTimeout(render,200);};
    if(!document.getElementById('google-recaptcha')){const s=document.createElement('script');s.id='google-recaptcha';s.src='https://www.google.com/recaptcha/api.js?render=explicit';s.async=true;s.onerror=()=>setError('Could not load reCAPTCHA. Check your connection.');document.head.appendChild(s);}render();return()=>{stopped=true;clearTimeout(timer);if(widget!==undefined)(window as Window&{grecaptcha?:CaptchaApi}).grecaptcha?.reset(widget);};
  },[challenge]);
  return <div className="challenge"><div className="challenge-title"><ShieldCheck size={15}/> Security check</div>{error?<div className="inline-row"><span className="error-text">{error}</span><button type="button" className="text-button" onClick={load}>Retry</button></div>:challenge.siteKey?<div ref={host}/>:<div className="challenge-row"><label>What is <strong>{challenge.question||'…'}</strong>?</label><input aria-label="Security check answer" inputMode="numeric" autoComplete="off" required maxLength={3} value={answer} onChange={e=>{setAnswer(e.target.value);cb.current({challengeId:challenge.id,answer:e.target.value});}} placeholder="Answer"/><button type="button" className="icon-button" title="New security question" aria-label="New security question" onClick={load}><RefreshCw size={15}/></button></div>}</div>;
}
