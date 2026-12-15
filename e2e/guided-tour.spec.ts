import { expect, test, type Page } from '@playwright/test';
import { tourSteps } from '../src/ui/tour/steps';

test.use({ video: 'on' });

async function prepare(page: Page, language = 'en', remembered = false) {
  await page.addInitScript(({ language, remembered }) => {
    localStorage.setItem('fe-language', language);
    if (remembered) localStorage.setItem('fe-guided-tour-v1', 'skipped');
    // Exercise the existing lightweight cinematic on hosts without GPU support.
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type, ...args) {
      if (type === 'webgl2') return null;
      return (context as (...a: unknown[]) => RenderingContext | null).apply(this, [type, ...args]);
    } as typeof context;
  }, { language, remembered });
}

async function inBounds(page: Page) {
  const layout = await page.locator('.tour-card').evaluate(el => {
    const r = el.getBoundingClientRect();
    const controls = [...el.querySelectorAll('button')].map(button => button.getBoundingClientRect().height);
    return { left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:innerWidth,height:innerHeight,controls,
      overflow:document.documentElement.scrollWidth };
  });
  expect(layout.left).toBeGreaterThanOrEqual(0);
  expect(layout.right).toBeLessThanOrEqual(layout.width+1);
  expect(layout.top).toBeGreaterThanOrEqual(0);
  expect(layout.bottom).toBeLessThanOrEqual(layout.height-20);
  expect(layout.overflow).toBeLessThanOrEqual(layout.width+1);
  expect(layout.controls.every(h=>h>=44)).toBe(true);
}

for (const width of [320,360,390,393,430,768]) {
  for (const language of ['ar','en']) {
    test(`complete real tour at ${width}px ${language} @mobile`, async ({ page, browserName }, testInfo) => {
      test.setTimeout(180_000);
      const ar=language==='ar';
      await page.setViewportSize({width,height:width===768?1024:844});
      await page.emulateMedia({reducedMotion:'reduce'});
      await prepare(page,language,true);
      if (width===390 && !ar) {
        // An authenticated fixture exposes save/send actions without reaching a registered gateway.
        await page.route('**/api/**',async route=> {
          const path=new URL(route.request().url()).pathname;
          if (route.request().method()!=='GET') return route.fulfill({json:{ok:true}});
          if (path==='/api/session') return route.fulfill({json:{authenticated:true,name:'Tour fixture engineer',localAllowed:false}});
          if (path==='/api/workspace') return route.fulfill({json:{projects:[],runs:[]}});
          if (path==='/api/research/chat') return route.fulfill({json:{enabled:true,mock:true,formats:['application/pdf']}});
          if (path==='/api/research') return route.fulfill({json:[]});
          await route.continue();
        });
      }
      const errors:string[]=[];
      const resizeNotices:string[]=[];
      let activeStep=0;
      page.on('pageerror',error=> {
        // Native WebKit defers one React Flow resize delivery at grid initialization.
        // Bound and retain it. Repeated delivery cycles and every other error remain fatal.
        if (browserName==='webkit' && activeStep===12 && error.message==='ResizeObserver loop completed with undelivered notifications.') {
          resizeNotices.push(error.message);
        } else errors.push(error.message);
      });
      page.on('console',message=> { if(message.type()==='error') errors.push(message.text()); });
      await page.goto('/?view=solar');
      await page.getByText(ar?'ضبط كل المعلمات':'All parameters',{exact:true}).click();
      const panelCount=page.getByLabel(ar?'عدد الألواح':'Panel count',{exact:true});
      await panelCount.fill('24');
      await expect(page.getByTestId('model-readout')).toContainText('52.8');
      await page.waitForLoadState('networkidle');
      const mutations:string[]=[];
      page.on('request',request=> {
        if (new URL(request.url()).pathname.startsWith('/api/') && request.method()!=='GET') mutations.push(request.method()+' '+request.url());
      });
      await page.getByRole('button',{name:ar?'دليل الاستخدام':'Workspace guide',exact:true}).click();
      const card=page.locator('.tour-card');
      for (const [index,step] of tourSteps.entries()) {
        activeStep=index+1;
        await expect(page.locator('.guided-tour')).toHaveAttribute('data-tour-step',String(index+1));
        await expect(card.getByRole('heading')).toHaveText(step.title[ar?0:1]);
        await expect(page.locator('[data-tour-surface] [data-tour-view="'+step.view+'"] [data-tour="'+step.target+'"]')).toBeVisible();
        await expect(page.locator('.tour-spotlight')).toHaveAttribute('data-tour-target',step.view+'/'+step.target);
        await expect(card).toHaveCSS('opacity','1');
        await inBounds(page);
        await expect(page.locator('html')).toHaveAttribute('dir',ar?'rtl':'ltr');
        const tab = step.view==='home' ? ['الرئيسية','Home'] : step.view==='research' ? ['الأبحاث','Research']
          : step.view==='projects' ? ['مشاريعي','Projects'] : ['settings','results'].includes(step.view) ? ['المزيد','More'] : ['المختبرات','Labs'];
        await expect(page.locator('.app-dock button[aria-current="page"]')).toHaveText(tab[ar?0:1]);
        if (index===3) {
          await card.getByRole('button',{name:ar?'جرّب الأداة · اختياري':'Try the control · optional'}).click();
          const slider=page.locator('[data-tour-surface] input[type=range]').first();
          const before=await slider.inputValue();
          await slider.focus(); await page.keyboard.press('ArrowRight');
          await expect(slider).not.toHaveValue(before);
        }
        if (index===1) {
          await card.getByRole('button',{name:ar?'السابق':'Previous',exact:true}).click();
          await expect(page.locator('.guided-tour')).toHaveAttribute('data-tour-step','1');
          await card.getByRole('button',{name:ar?'التالي':'Next',exact:true}).click();
        }
        if (width===390 && [0,3,7,12,15].includes(index)) await page.screenshot({path:testInfo.outputPath(`tour-${language}-${step.view}-${index+1}.png`)});
        if (width===390 && !ar && index===15) {
          // Even synthetic click/submit events cannot send from the highlighted real composer.
          await page.locator('[data-tour-surface] .research-composer').evaluate(form=> {
            form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
            form.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
          });
        }
        await card.getByRole('button',{name:index===tourSteps.length-1?(ar?'إنهاء الجولة':'Finish tour'):(ar?'التالي':'Next'),exact:true}).click();
      }
      await expect(card).toBeHidden();
      await expect(panelCount).toHaveValue('24');
      await expect(page.getByTestId('model-readout')).toContainText('52.8');
      expect(new URL(page.url()).searchParams.get('view')).toBe('solar');
      expect(await page.evaluate(()=>localStorage.getItem('fe-guided-tour-v1'))).toBe('completed');
      expect(mutations).toEqual([]);
      expect(errors).toEqual([]);
      expect(resizeNotices.length).toBeLessThanOrEqual(1);
      if(resizeNotices.length) await testInfo.attach('native-webkit-grid-resize-notice',{
        body:JSON.stringify({step:12,notices:resizeNotices,completedSteps:20,unintendedWrites:mutations},null,2),contentType:'application/json',
      });
    });
  }
}

test('full original cinematic then welcome, skip persistence and settings replay @mobile', async ({page},testInfo)=> {
  test.setTimeout(150_000);
  await page.setViewportSize({width:390,height:844});
  await prepare(page);
  await page.goto('/');
  const intro=page.getByRole('dialog',{name:'For Engineers introduction'});
  await expect(intro).toHaveAttribute('data-act','1');
  await expect(page.locator('.tour-welcome')).toHaveCount(0);
  await page.screenshot({path:testInfo.outputPath('intro-awakening.png')});
  await expect(intro).toHaveAttribute('data-act','3',{timeout:15_000});
  await page.screenshot({path:testInfo.outputPath('intro-intelligence.png')});
  await expect(intro).toHaveAttribute('data-act','5',{timeout:12_000});
  await expect.poll(async()=>Number(await intro.getAttribute('data-elapsed')),{timeout:6_000}).toBeGreaterThanOrEqual(18);
  await expect(intro.getByText('ENGINEERING',{exact:true})).toBeVisible();
  await page.screenshot({path:testInfo.outputPath('intro-engineering.png')});
  await intro.getByRole('button',{name:'Enter Workspace'}).click();
  const welcome=page.locator('.tour-welcome');
  await expect(welcome.getByRole('heading')).toHaveText('Ready to discover your engineering world?');
  await expect(welcome.getByRole('button',{name:'Start the engineering tour'})).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(welcome.getByRole('button',{name:'Explore on my own'})).toBeFocused();
  await page.screenshot({path:testInfo.outputPath('welcome-390.png')});
  await welcome.getByRole('button',{name:'Start the engineering tour'}).click();
  await expect(page.locator('.tour-card')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.locator('.tour-card button:focus')).toHaveCount(1);
  for (const [index,step] of tourSteps.entries()) {
    await expect(page.locator('.guided-tour')).toHaveAttribute('data-tour-step',String(index+1));
    await expect(page.locator('[data-tour-surface] [data-tour-view="'+step.view+'"] [data-tour="'+step.target+'"]')).toBeVisible();
    await expect(page.locator('.tour-spotlight')).toHaveAttribute('data-tour-target',step.view+'/'+step.target);
    await expect(page.locator('.tour-card')).toHaveCSS('opacity','1');
    await page.locator('.tour-card').getByRole('button',{name:index===tourSteps.length-1?'Finish tour':'Next',exact:true}).click();
  }
  await expect(page.locator('.tour-card')).toBeHidden();
  await page.getByRole('button',{name:'Workspace guide',exact:true}).click();
  await page.locator('.tour-card').getByRole('button',{name:'Skip tour',exact:true}).click();
  await expect(page.locator('.tour-card')).toBeHidden();
  await page.reload();
  await intro.getByRole('button',{name:'Skip Intro'}).click();
  await expect(intro).toBeHidden();
  await expect(welcome).toHaveCount(0);
  await page.getByRole('button',{name:'Session and settings',exact:true}).click();
  await page.getByRole('button',{name:'Replay Guided Tour'}).click();
  await expect(page.locator('.guided-tour')).toHaveAttribute('data-tour-step','1');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button',{name:'Replay Guided Tour'})).toBeFocused();
});

test('missing and delayed targets, resize, reduced motion and independent exploration @mobile', async ({page})=> {
  test.setTimeout(60_000);
  await page.setViewportSize({width:320,height:800});
  await page.emulateMedia({reducedMotion:'reduce'});
  await prepare(page,'ar');
  await page.goto('/');
  await page.getByRole('button',{name:'ادخل مساحة العمل'}).click();
  await page.getByRole('button',{name:'استكشف بنفسي'}).click();
  await expect(page.locator('.tour-welcome')).toHaveCount(0);
  await expect(page.locator('#workspace-main')).toBeFocused();
  await page.getByRole('button',{name:'دليل الاستخدام',exact:true}).click();
  await expect(page.locator('.tour-spotlight')).toBeVisible();
  await page.evaluate(()=>document.querySelector('[data-tour-surface] [data-tour="command-world"]')?.removeAttribute('data-tour'));
  await expect(page.getByText('هذه الأداة غير ظاهرة حالياً. يمكنك متابعة الجولة أو الخروج.')).toBeVisible({timeout:6000});
  await page.getByRole('button',{name:'التالي',exact:true}).click();
  const selector=page.locator('[data-tour-surface] [data-tour="equipment-selector"]');
  await expect(selector).toBeVisible();
  await selector.evaluate(el=> {
    el.removeAttribute('data-tour');
    setTimeout(()=>el.setAttribute('data-tour','equipment-selector'),700);
  });
  await expect(page.locator('.tour-spotlight')).toBeVisible();
  await page.setViewportSize({width:430,height:932});
  await expect.poll(()=>page.locator('.tour-card').evaluate(el=>el.getBoundingClientRect().width)).toBe(370);
  await inBounds(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('.guided-tour')).toHaveCount(0);
  expect(await page.evaluate(()=>localStorage.getItem('fe-guided-tour-v1'))).toBe('skipped');
});

test('desktop tour and storage-unavailable invitation remain usable', async ({page})=> {
  await page.setViewportSize({width:1440,height:1000});
  await page.emulateMedia({reducedMotion:'reduce'});
  await prepare(page);
  await page.addInitScript(()=> {
    const get=Storage.prototype.getItem, set=Storage.prototype.setItem;
    Storage.prototype.getItem=function(key) { if(key==='fe-guided-tour-v1') throw new Error('Storage unavailable'); return get.call(this,key); };
    Storage.prototype.setItem=function(key,value) { if(key==='fe-guided-tour-v1') throw new Error('Storage unavailable'); return set.call(this,key,value); };
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Enter Workspace'}).click();
  await page.getByRole('button',{name:'Start the engineering tour'}).click();
  await expect(page.locator('.tour-spotlight')).toBeVisible();
  await inBounds(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Workspace guide',exact:true}).click();
  await expect(page.locator('.tour-card')).toBeVisible();
  await page.getByRole('button',{name:'Exit tour',exact:true}).click();
});
