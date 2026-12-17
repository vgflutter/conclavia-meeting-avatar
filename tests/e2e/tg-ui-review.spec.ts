import {test,expect,type Page} from '@playwright/test';
import {reviewFixture} from '../tg/fixtures';
import {TG_PRODUCTS} from '../../src/lib/tg/config';
import type {TgJob} from '../../src/lib/tg/types';

type UiJob=TgJob&{editorialVerified?:boolean};
function edition(id:string,edition:'it'|'world'='it'):UiJob{
  const job=reviewFixture();job.id=id;job.edition=edition;
  job.product={...job.product,edition,productionStandard:'cdaily-v1',automatic:false,productionMode:'full',textReviewMode:'ai',platforms:['youtube']};
  job.script!.title=edition==='it'?'Edizione italiana di prova':'Edizione World di prova';
  job.script!.sentences[0].voice={tone:'thoughtful',pace:'measured'};
  job.manifest={version:1,product:job.product,date:job.date,seconds:303.6,stories:job.research!.stories,sources:job.research!.sources,cues:[]};
  return job;
}
async function mock(page:Page,jobs:UiJob[]){
  const writes:string[]=[];
  const editions=TG_PRODUCTS.map((p,i)=>{const product={...p,productionStandard:'cdaily-v1' as const,automatic:false,productionMode:'full' as const,textReviewMode:'ai' as const,platforms:['youtube' as const]};return {product,revision:i,readiness:{checks:[],channels:[{platform:'youtube',configured:true,ready:false,target:'local-ui-fixture',reason:'Fixture locale',mode:'API nativa'}],editorialConfigured:false,editorialReady:false,mediaDeferred:false,productionReady:false,reviewRequired:true,automaticReviewAvailable:false,reviewMode:'human'}};});
  await page.context().addCookies([{name:'conclavia_locale',value:'it',url:'http://127.0.0.1:3101'}]);
  await page.route('**/api/tg/**',async route=>{
    const request=route.request(),path=new URL(request.url()).pathname;
    if(request.method()!=='GET'){writes.push(path);await route.fulfill({status:409,json:{error:'Writes disabled in UI review'}});return;}
    if(path.endsWith('/assets')){await route.abort();return;}
    const data=path==='/api/tg/newsroom'?{editions,jobs,control:{paused:true,enabled:false,revision:0},worker:{online:false},now:new Date().toISOString(),calendar:[],channelChecks:[]}
      :path==='/api/tg/config'?{editions}:path==='/api/tg/editions'?{jobs}:{job:jobs.find(j=>path.endsWith('/'+j.id))};
    await route.fulfill({json:data});
  });
  return writes;
}

test('daily studio prioritizes Redazione, preserves lab links and shows the actual format and voice without writes',async({page})=>{
  const writes=await mock(page,[]);await page.goto('/podcast/tg');
  const navigation=page.getByRole('navigation',{name:'Studio TG'});
  await expect(navigation.getByRole('link',{name:'Redazione',exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Nuovo podcast'})).toHaveCount(0);
  await expect(page.getByText('Voce: Alex 2 - daily · ElevenLabs')).toBeVisible();
  await expect(page.getByText(/Fino a otto notizie/)).toBeVisible();
  await expect(page.getByTestId('tg-prepare')).toBeHidden();
  await expect(page.getByText(/Inworld TTS-2|ultimi sette giorni|Obiettivo di durata/)).toHaveCount(0);
  const lab=navigation.locator('summary');await lab.focus();await lab.press('Enter');
  await expect(navigation.getByRole('link',{name:'Rifinitura avatar'})).toBeVisible();
  await expect(navigation.getByRole('link',{name:'Prove di presentazione'})).toBeVisible();
  for(const width of [320,390,1440]){await page.setViewportSize({width,height:1000});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);}
  expect(writes).toEqual([]);
});

test('portrait-only editions remain playable and text, sources and vocal directions remain accessible',async({page},info)=>{
  const job=edition('1'.repeat(24));job.assets=job.assets.filter(a=>a.name!=='landscape.mp4');
  const writes=await mock(page,[job]);await page.goto(`/podcast/tg/redazione?job=${job.id}`);
  await expect(page.getByRole('button',{name:'Verticale · 9:16',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Orizzontale · 16:9',exact:true})).toHaveCount(0);
  await expect(page.locator('video')).toHaveAttribute('src',/name=portrait.mp4/);
  await expect(page.locator('p').filter({hasText:/^5:03 di video$/})).toBeVisible();
  await expect(page.getByRole('link',{name:'Video 9:16 ↓',exact:true})).toBeVisible();
  await expect(page.getByText(/Il video non è riproducibile/)).toBeVisible();
  const script=page.locator('details').filter({has:page.locator('summary').filter({hasText:/^Copione completo/})});
  await expect(script).not.toHaveAttribute('open','');await script.locator('summary').click();
  await expect(page.getByRole('article',{name:'Copione da leggere'})).toContainText('Aggiornamento verificato numero 1.');
  await page.getByText('Dettagli editoriali e tecnici',{exact:false}).locator('..').locator('summary').first().click();
  await page.getByText('Score, mood e sincronizzazione',{exact:true}).click();
  await expect(page.getByText(/tono riflessivo · ritmo misurato/)).toBeVisible();
  await page.getByText('Esito dei controlli sulle affermazioni',{exact:true}).click();
  await expect(page.getByText('Nessun controllo dettagliato disponibile.')).toBeVisible();
  await page.getByText('Vai alla revisione ↓',{exact:true}).click();
  await expect(page.getByRole('heading',{name:'Revisione del video'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Approva e programma'})).toBeDisabled();
  for(const width of [320,390,1440]){await page.setViewportSize({width,height:1000});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);}
  await page.screenshot({path:info.outputPath('newsroom-review-desktop.png'),fullPage:true});
  expect(writes).toEqual([]);
});

test('edition filtering, counts, keyboard tabs and selected-job URL stay consistent',async({page})=>{
  const it=edition('2'.repeat(24)),world=edition('3'.repeat(24),'world');
  const writes=await mock(page,[it,world]);await page.goto(`/podcast/tg/redazione?job=${world.id}`);
  await expect(page.getByRole('heading',{name:'Edizione World di prova'})).toBeVisible();
  await page.getByLabel('Filtra edizioni').selectOption('it');
  await expect(page.getByRole('heading',{name:'Edizione italiana di prova'})).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`job=${it.id}`));
  await expect(page.getByRole('tab',{name:/Da revisionare\s*1/})).toHaveAttribute('aria-selected','true');
  await page.getByRole('tab',{name:/Da revisionare\s*1/}).press('ArrowRight');
  await expect(page.getByRole('tab',{name:/Uscite\s*0/})).toBeFocused();
  await expect(page).not.toHaveURL(/job=/);
  await expect(page.getByText('Nessuna edizione in questa sezione.')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Edizione italiana di prova'})).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('manual text approval still depends on the server-verified current script and never triggers on load',async({page})=>{
  const job=edition('4'.repeat(24));job.state='editorial_ready';job.assets=[];delete job.manifest;
  job.product={...job.product,textReviewMode:'manual',productionTime:'00:00',publishTime:'23:59'};
  job.editorialVerified=false;
  const writes=await mock(page,[job]);await page.goto(`/podcast/tg/redazione?job=${job.id}`);
  const confirm=page.getByRole('button',{name:'Approva e crea i video'});
  await expect(confirm).toBeDisabled();await expect(page.getByText(/Verifiche A\/B incomplete/)).toBeVisible();
  await expect(page.getByRole('article',{name:'Copione da leggere'})).toBeVisible();
  job.editorialVerified=true;await page.reload();await expect(confirm).toBeEnabled();
  await expect(page.getByText(/A\/B superati · verifica del/)).toBeVisible();
  await expect(page.locator('video')).toHaveCount(0);expect(writes).toEqual([]);
});


test('all TG studio tools keep their active navigation and fit phone and desktop screens',async({page})=>{
  const writes=await mock(page,[]);
  const routes=['avatar','performance','espressioni','proposte','presentazione','presentazione/prove'];
  for(const route of routes){
    const response=await page.goto('/podcast/tg/'+route);expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
    const navigation=page.getByRole('navigation',{name:'Studio TG'});
    await expect(navigation.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(navigation.locator('[aria-current="page"]')).toBeVisible();
    for(const width of [320,390,1440]){await page.setViewportSize({width,height:1000});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);}
  }
  expect(writes).toEqual([]);
});
