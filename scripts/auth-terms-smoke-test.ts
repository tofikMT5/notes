import 'dotenv/config';
import dotenv from 'dotenv';
import {chromium,expect,type BrowserContext,type FrameLocator,type Page} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {count,eq,inArray,like} from 'drizzle-orm';
import {db,pool} from '@/db';
import {adminCredentials,orders,sessions,students} from '@/db/schema';
import {checkPassword,hash} from '@/lib/passwords';
import {SESSION_COOKIE_MESSAGE} from '@/lib/terms';
dotenv.config({path:'.env.local',quiet:true});
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3000';
const suffix=Date.now(),prefix=`qa-auth-${suffix}`,password=randomBytes(20).toString('base64url');
type Surface=Page|FrameLocator;
async function solve(surface:Surface){
  const question=surface.locator('.challenge-row label');await expect(question).toContainText(/\d+ \+ \d+/);
  const values=(await question.innerText()).match(/(\d+) \+ (\d+)/)!;
  await surface.getByLabel('Security check answer').fill(String(Number(values[1])+Number(values[2])));
}
async function register(surface:Surface,email:string){
  await surface.getByRole('button',{name:'Create account',exact:true}).click();
  await surface.getByLabel('Your name',{exact:true}).fill('Auth Student');
  await surface.getByLabel('Email address',{exact:true}).fill(email);
  await surface.locator('input[name=password]').fill(password);await solve(surface);
  await surface.getByRole('button',{name:'Create my account',exact:true}).click();
  await expect(surface.getByRole('heading',{name:'Hello, Auth.'})).toBeVisible();
}
async function signIn(surface:Surface,email:string,secret=password){
  await surface.getByLabel('Email address',{exact:true}).fill(email);
  await surface.locator('input[name=password]').fill(secret);await solve(surface);
  await surface.getByRole('button',{name:'Sign in to Chapterly',exact:true}).click();
}
async function main(){
  const adminPassword=process.env.ADMIN_PASSWORD;if(!adminPassword)throw new Error('Configure the private ADMIN_PASSWORD or run scripts/setup-admin.ts before this test.');
  if(process.env.RECAPTCHA_SECRET_KEY)throw new Error('Run this local test with the demo security challenge, not live Google credentials.');
  const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const contexts:BrowserContext[]=[],errors:string[]=[],adminTokens=new Set<string>();
  const testIp='10.77.4.'+(10+Math.floor(Math.random()*240));
  const context=async()=>{const c=await browser.newContext({viewport:{width:1440,height:960},reducedMotion:'reduce',ignoreHTTPSErrors:true,extraHTTPHeaders:{'x-forwarded-for':testIp}});c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));contexts.push(c);return c;};
  const initialOrders=(await db.select({total:count()}).from(orders))[0].total;
  try{
    const c=await context(),p=await c.newPage();const email=prefix+'-normal@example.test';
    await p.goto(base+'/account',{waitUntil:'networkidle'});await register(p,email);await p.reload({waitUntil:'networkidle'});await expect(p.getByRole('heading',{name:'Hello, Auth.'})).toBeVisible();
    await p.getByRole('button',{name:'Sign out',exact:true}).click();await expect(p.getByRole('heading',{name:'Welcome back.'})).toBeVisible();
    await signIn(p,email,'Incorrect-'+password);await expect(p.locator('.error-box[role="alert"]')).toContainText('incorrect');await p.waitForLoadState('networkidle');await signIn(p,email);await expect(p.getByRole('heading',{name:'Hello, Auth.'})).toBeVisible();
    console.log('PASS student registration, rejected incorrect password, login, refresh and logout');

    await p.goto(base+'/admin',{waitUntil:'networkidle'});await p.getByLabel('Administrator password').fill('Incorrect-'+password);await p.getByRole('button',{name:'Enter the studio'}).click();await expect(p.locator('.error-box[role="alert"]')).toContainText('Incorrect administrator password');
    await p.getByLabel('Administrator password').fill(adminPassword);await p.getByRole('button',{name:'Enter the studio'}).click();await expect(p.getByRole('heading',{name:'Workspace overview.'})).toBeVisible();await p.reload({waitUntil:'networkidle'});await expect(p.getByRole('button',{name:'Book catalogue',exact:true})).toBeVisible();await p.getByRole('button',{name:'Sign out',exact:true}).click();await expect(p.getByLabel('Administrator password')).toBeVisible();
    const [storedAdmin]=await db.select().from(adminCredentials).where(eq(adminCredentials.id,'super-admin'));expect(await checkPassword(adminPassword,storedAdmin.passwordHash)).toBe(true);
    console.log('PASS protected administrator login, incorrect-password rejection, refresh, logout and durable hashed credential');

    const embedded=await context();const securePreview='https://chapterly-preview.test';
    const embeddedSetCookie:string[]=[];
    await embedded.route(securePreview+'/**',async route=>{
      const req=route.request(),url=new URL(req.url());
      const response=await route.fetch({url:base+url.pathname+url.search,headers:{...req.headers(),host:'chapterly-preview.test','x-forwarded-host':'chapterly-preview.test','x-forwarded-proto':'https',cookie:req.headers().cookie||''}});
      for(const header of response.headersArray())if(header.name.toLowerCase()==='set-cookie')embeddedSetCookie.push(header.value);
      await route.fulfill({response});
    });
    const outer=await embedded.newPage();
    await outer.route('https://chapterly-embed.test/**',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><html><body><iframe title="Chapterly preview" style="width:100%;height:1100px;border:0" src="${securePreview}/account"></iframe></body></html>`}));
    await outer.goto('https://chapterly-embed.test/');let frame=outer.frameLocator('iframe');
    const embeddedEmail=prefix+'-embedded@example.test';await register(frame,embeddedEmail);await outer.reload();frame=outer.frameLocator('iframe');await expect(frame.getByRole('heading',{name:'Hello, Auth.'})).toBeVisible();
    await frame.getByRole('button',{name:'Sign out',exact:true}).click();await expect(frame.getByRole('heading',{name:'Welcome back.'})).toBeVisible();await signIn(frame,embeddedEmail);await expect(frame.getByRole('heading',{name:'Hello, Auth.'})).toBeVisible();
    await frame.getByRole('link',{name:'Admin studio'}).click();await frame.getByLabel('Administrator password').fill(adminPassword);await frame.getByRole('button',{name:'Enter the studio'}).click();await expect(frame.getByRole('heading',{name:'Workspace overview.'})).toBeVisible();await outer.reload();
    // The outer document deliberately reopens /account; verify the independently stored admin session by navigation.
    frame=outer.frameLocator('iframe');await frame.getByRole('link',{name:'Admin studio'}).click();await expect(frame.getByRole('button',{name:'Book catalogue',exact:true})).toBeVisible();await frame.getByRole('button',{name:'Sign out',exact:true}).click();await expect(frame.getByLabel('Administrator password')).toBeVisible();
    expect(embeddedSetCookie.some(v=>v.includes('chapterly_session_embedded=')&&/SameSite=None/i.test(v)&&/Secure/i.test(v)&&/HttpOnly/i.test(v)&&/Partitioned/i.test(v))).toBe(true);
    expect(embeddedSetCookie.some(v=>v.includes('chapterly_admin_embedded=')&&/Partitioned/i.test(v))).toBe(true);
    console.log('PASS student and administrator sessions inside a real cross-site HTTPS iframe; partitioned HttpOnly cookies verified');

    const blocked=await context(),blockedPage=await blocked.newPage();await blockedPage.route('**/api/portal/me',route=>route.fulfill({json:{student:null}}));await blockedPage.goto(base+'/account',{waitUntil:'networkidle'});await signIn(blockedPage,email);await expect(blockedPage.locator('.error-box[role="alert"]')).toContainText(SESSION_COOKIE_MESSAGE);await expect(blockedPage.getByRole('link',{name:'Open student login in a new tab'})).toHaveAttribute('target','_blank');await expect(blockedPage.getByRole('heading',{name:'Hello, Auth.'})).toHaveCount(0);
    const blockedAdmin=await context(),blockedAdminPage=await blockedAdmin.newPage();await blockedAdminPage.route('**/api/portal/admin-session',route=>route.fulfill({json:{authenticated:false,configured:true}}));await blockedAdminPage.goto(base+'/admin',{waitUntil:'networkidle'});await blockedAdminPage.getByLabel('Administrator password').fill(adminPassword);await blockedAdminPage.getByRole('button',{name:'Enter the studio'}).click();await expect(blockedAdminPage.locator('.error-box[role="alert"]')).toContainText(SESSION_COOKIE_MESSAGE);await expect(blockedAdminPage.getByRole('link',{name:'Open admin login in a new tab'})).toBeVisible();
    console.log('PASS both login screens report blocked sessions honestly and offer a new-tab fallback');

    await p.goto(base+'/terms',{waitUntil:'networkidle'});await expect(p.getByRole('heading',{name:'Terms & Conditions.'})).toBeVisible();await expect(p.locator('.terms-section')).toHaveCount(6);await expect(p.locator('.terms-content')).toContainText('original, personally prepared handwritten');await expect(p.locator('.terms-content')).toContainText('you may use and resell');await expect(p.locator('.terms-content')).toContainText('Gmail');await expect(p.locator('.terms-content')).toContainText('after successful checkout and verification of payment');await expect(p.locator('.footer-nav a[href="/terms"]')).toBeVisible();
    await p.goto(base,{waitUntil:'networkidle'});await p.getByRole('button',{name:'View book',exact:true}).first().click();await p.getByRole('button',{name:'Get this book',exact:true}).click();await expect(p.getByRole('dialog',{name:'Book checkout'}).getByRole('link',{name:'Terms & Conditions',exact:true})).toHaveAttribute('target','_blank');await expect(p.locator('input[name=consent]')).toHaveAttribute('required','');await p.getByLabel('Close dialog',{exact:true}).click();
    const stats1=await (await p.request.get(base+'/api/portal/demo-activity')).json();await p.reload({waitUntil:'networkidle'});const stats2=await (await p.request.get(base+'/api/portal/demo-activity')).json();expect(stats1.demo).toBe(true);expect(stats1.baseCount).toBe(449);expect(stats2.startedAt).toBe(stats1.startedAt);expect(stats2.count).toBeGreaterThanOrEqual(stats1.count);await expect(p.locator('.demo-activity-count')).toContainText('purchased');
    expect((await db.select({total:count()}).from(orders))[0].total).toBe(initialOrders);
    await mkdir('.qa',{recursive:true});await p.evaluate(()=>window.scrollTo(0,0));await expect(p.getByRole('complementary',{name:'Demo purchase activity'})).toBeInViewport();await p.screenshot({path:'.qa/purchase-counter-desktop.jpg',type:'jpeg',quality:90});await p.setViewportSize({width:390,height:844});await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:'.qa/purchase-counter-mobile.jpg',type:'jpeg',quality:90});expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await p.goto(base+'/terms',{waitUntil:'networkidle'});expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await p.screenshot({path:'.qa/terms-mobile.jpg',type:'jpeg',quality:90});
    expect(errors).toEqual([]);console.log('PASS Terms page, checkout consent, persistent 449-based demo counter, mobile layout and no synthetic sales');
  }finally{
    for(const c of contexts){try{for(const cookie of await c.cookies())if(cookie.name.startsWith('chapterly_admin')&&cookie.value)adminTokens.add(hash(cookie.value));}catch{}}
    await browser.close();
    if(adminTokens.size)await db.delete(sessions).where(inArray(sessions.token,[...adminTokens]));
    for(const user of await db.select().from(students).where(like(students.email,prefix+'%@example.test'))){await db.delete(sessions).where(eq(sessions.studentId,user.id));await db.delete(students).where(eq(students.id,user.id));}
    await pool.end();console.log('Temporary authentication test accounts and sessions cleaned up.');
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
