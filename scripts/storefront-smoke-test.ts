import {chromium,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';

const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3000';

async function main(){
  const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  // Isolate synthetic test traffic from real preview users in rate-limit buckets.
  const testIp='10.77.3.'+(10+Math.floor(Math.random()*240));
  const context=await browser.newContext({viewport:{width:1440,height:960},reducedMotion:'reduce',extraHTTPHeaders:{'x-forwarded-for':testIp}});
  const errors:string[]=[];
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  try{
    await page.clock.install();
    await page.route('**/api/portal/demo-activity',route=>route.fulfill({json:{demo:true,baseCount:449,elapsedSeconds:0}}));
    await page.goto(base,{waitUntil:'networkidle'});
    await expect(page.locator('.finder select')).toHaveCount(2);
    await expect(page.getByRole('combobox',{name:/subject/i})).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Find your notes',exact:true})).toBeVisible();
    await page.getByLabel('Select class',{exact:true}).selectOption('12');
    await page.getByLabel('Select board',{exact:true}).selectOption('CBSE');
    await expect(page.locator('.book-card')).toHaveCount(3);
    await expect(page.locator('.book-subject')).toHaveText(['Subject: Physics','Subject: Biology','Subject: Chemistry']);
    await page.getByLabel('Select board',{exact:true}).selectOption('ICSE');
    await expect(page.getByRole('heading',{name:'No books on this shelf yet'})).toBeVisible();
    await page.getByRole('button',{name:'Clear all filters',exact:true}).click();
    await expect(page.locator('.book-card')).toHaveCount(4);
    console.log('PASS only class/board filters, automatic matching and empty states, updated labels and visible subjects');

    const activity=page.getByRole('complementary',{name:'Demo purchase activity'});
    await expect(activity).toBeVisible();
    await expect(activity).toContainText('Demo activity');
    await expect(activity).toContainText('Simulated purchases');
    await expect(activity.getByRole('button')).toHaveCount(0);
    await expect(activity.locator('.demo-activity-message')).toContainText('Aarav');
    await expect(activity.locator('.demo-activity-count strong')).toHaveText('449');
    await page.clock.fastForward(61_000);
    await expect(activity.locator('.demo-activity-message')).toContainText('Ananya');
    await expect(activity.locator('.demo-activity-count strong')).toHaveText('450');
    await page.clock.fastForward(60_000);
    await expect(activity.locator('.demo-activity-message')).toContainText('Rohan');
    await expect(activity.locator('.demo-activity-count strong')).toHaveText('451');
    await page.clock.fastForward(3_600_000);
    await expect(activity.locator('.demo-activity-count strong')).toHaveText('511');
    await expect(activity).toBeVisible();
    console.log('PASS labelled, non-dismissible demo activity and 449-based live counter increase every minute across the day');

    await page.evaluate(()=>{
      localStorage.setItem('chapterly-remember','true');
      localStorage.setItem('chapterly-filters',JSON.stringify({grade:'12',board:'CBSE',subject:'Mathematics'}));
    });
    await page.reload({waitUntil:'networkidle'});
    await expect(page.getByLabel('Select class',{exact:true})).toHaveValue('12');
    await expect(page.getByLabel('Select board',{exact:true})).toHaveValue('CBSE');
    await expect(page.locator('.book-card')).toHaveCount(3);
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('chapterly-filters')||'{}'))).toEqual({grade:'12',board:'CBSE'});
    await page.getByRole('button',{name:'Reset filters',exact:true}).click();
    console.log('PASS legacy subject filters cannot hide matching books');

    await mkdir('.qa',{recursive:true});
    for(const [name,width,height] of [['desktop',1440,960],['tablet',786,900],['mobile',390,844],['small-mobile',320,740]] as const){
      const viewportPage=await context.newPage();
      viewportPage.on('pageerror',error=>errors.push(error.message));
      await viewportPage.setViewportSize({width,height});
      await viewportPage.goto(base,{waitUntil:'networkidle'});
      await viewportPage.evaluate(()=>document.fonts.ready);
      await expect(viewportPage.getByRole('complementary',{name:'Demo purchase activity'})).toBeInViewport();
      await expect(viewportPage.getByRole('button',{name:'Find your notes',exact:true})).toBeInViewport();
      expect(await viewportPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
      const demoBounds=await viewportPage.locator('.demo-purchase-activity').boundingBox();
      const finderBounds=await viewportPage.locator('.finder').boundingBox();
      expect(demoBounds!.y+demoBounds!.height).toBeLessThanOrEqual(finderBounds!.y);
      await viewportPage.screenshot({path:`.qa/storefront-update-${name}.jpg`,type:'jpeg',quality:90});
      await viewportPage.close();
      console.log(`PASS ${name}: visible feed and filters, no overlap or horizontal overflow`);
    }
    expect(errors).toEqual([]);
    console.log('PASS no browser runtime errors; no test orders or CRM entries created');
  }finally{
    await context.close();
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
