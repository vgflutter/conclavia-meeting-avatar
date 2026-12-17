import {expect,test,type BrowserContext} from '@playwright/test';
import {bitcoinPodcastTemplate} from '../../src/lib/podcast/bitcoin-template';
import type {TalkResponse} from '../../src/types/podcast';
import type {PodcastResearchResponse} from '../../src/lib/podcast/research-contract';

const id='000000000000000000000092';
const panelCapture={style:'[class*="formFooter"],header,nav{visibility:hidden!important}'};

/** Every API call, including mutations, terminates in this in-memory fixture. */
async function fixture(context:BrowserContext,origin:string){
 const asOf=new Date().toISOString();
 let talk:TalkResponse={...bitcoinPodcastTemplate(),id,title:'Fixture GUI sintetica · recupero ricerca',createdAt:asOf,updatedAt:asOf};
 const reply:PodcastResearchResponse={ready:true,enabled:true,configured:true,credentialConfigured:true,model:'gpt-6.2-astra',stale:false,scopeMatches:true,
  research:{attemptId:'11111111-1111-4111-8111-111111111111',fingerprint:'a'.repeat(64),status:'ready',startedAt:asOf,leaseUntil:asOf,asOf,
   provider:'openai',model:'gpt-6.2-astra',dossier:{overview:'Dossier sintetico per provare soltanto gli stati GUI.',facts:[],sources:[],scenarios:[]}}};
 const calls={mutations:[] as string[],research:0,talk:0,unexpected:[] as string[]};
 const state={failTalk:false,failResearch:false,holdResearch:false,receipt:'ready' as 'ready'|'missing'|'failed'|'uncertain',release:undefined as (()=>void)|undefined};
 await context.addCookies([{name:'conclavia_locale',value:'it',url:origin}]);
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname;
  if(url.origin!==origin)return route.abort('blockedbyclient');
  if(!path.startsWith('/api/'))return request.method()==='GET'?route.continue():route.abort('blockedbyclient');
  if(request.method()!=='GET')calls.mutations.push(`${request.method()} ${path}`);
  if(path==='/api/podcast/config')return route.fulfill({json:{ai:{enabled:false,ready:false},speech:{enabled:false,ready:false}}});
  if(path===`/api/podcast/talks/${id}`){
   if(request.method()==='GET'){
    calls.talk++;
    return state.failTalk?route.fulfill({status:503,json:{error:'Caricamento sintetico temporaneamente indisponibile'}}):route.fulfill({json:{talk}});
   }
   if(request.method()==='PATCH'){talk={...request.postDataJSON(),id,createdAt:asOf,updatedAt:asOf};return route.fulfill({json:{talk}});}
  }
  if(path===`/api/podcast/talks/${id}/research`&&request.method()==='GET'){
   calls.research++;
   if(state.holdResearch)await new Promise<void>(resolve=>{state.release=resolve;});
   if(state.failResearch)return route.fulfill({status:503,json:{error:'Verifica sintetica temporaneamente indisponibile'}});
   if(state.receipt==='missing')return route.fulfill({json:{...reply,ready:false,research:undefined,scopeMatches:false}});
   if(state.receipt!=='ready')return route.fulfill({json:{...reply,ready:false,research:{...reply.research,status:state.receipt,dossier:undefined}}});
   return route.fulfill({json:reply});
  }
  calls.unexpected.push(`${request.method()} ${path}`);
  return route.fulfill({status:503,json:{error:'Fixture senza accesso ad API o database reali'}});
 });
 return {state,calls,asOf};
}

test('a failed episode load exposes GET retry and never an editable default that could overwrite the saved episode',async({page,context,baseURL},testInfo)=>{
 const {state,calls}=await fixture(context,new URL(baseURL!).origin);state.failTalk=true;
 await page.goto(`/podcast/${id}`,{waitUntil:'domcontentloaded'});
 await expect(page.getByRole('alert').filter({hasText:'Caricamento sintetico'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Salva puntata',exact:true})).toHaveCount(0);
 await expect(page.getByLabel('Titolo del podcast',{exact:true})).toHaveCount(0);
 await page.getByTestId('podcast-editor-load-error').screenshot({...panelCapture,path:testInfo.outputPath('editor-load-error.png')});
 state.failTalk=false;
 await page.getByRole('button',{name:'Riprova caricamento',exact:true}).click();
 await expect(page.getByLabel('Titolo del podcast',{exact:true})).toHaveValue('Fixture GUI sintetica · recupero ricerca');
 expect(calls.talk).toBe(2);expect(calls.mutations).toEqual([]);expect(calls.unexpected).toEqual([]);
});

test('research verification disables Studio during a delayed GET and after failure, then recovers with GET only',async({page,context,baseURL},testInfo)=>{
 const {state,calls}=await fixture(context,new URL(baseURL!).origin);
 await page.goto(`/podcast/${id}`,{waitUntil:'domcontentloaded'});
 const open=page.getByTestId('podcast-prepare'),panel=page.getByTestId('podcast-research-panel');
 await expect(open).toContainText('Salva e apri studio');
 await expect(panel.getByRole('status')).toHaveText('Dossier pronto');await expect(open).toBeEnabled();
 const initialReads=calls.research;
 state.holdResearch=true;state.failResearch=true;
 await panel.getByRole('button',{name:'Aggiorna stato',exact:true}).click();
 await expect(open).toBeDisabled();await expect(panel.getByRole('status')).toHaveText('Verifica disponibilità');
 await expect.poll(()=>Boolean(state.release)).toBe(true);state.release!();
 await expect(panel.getByRole('alert')).toContainText('Verifica sintetica');
 await expect(open).toBeDisabled();await expect(panel.getByRole('status')).toHaveText('Verifica non riuscita');
 await expect(page.getByTestId('podcast-research-prepare')).toBeDisabled();
 await panel.screenshot({...panelCapture,path:testInfo.outputPath('research-verification-error.png')});
 state.holdResearch=false;state.failResearch=false;
 await panel.getByRole('button',{name:'Riprova verifica',exact:true}).click();
 await expect(panel.getByRole('status')).toHaveText('Dossier pronto');await expect(open).toBeEnabled();
 expect(calls.research).toBe(initialReads+2);expect(calls.mutations).toEqual([]);expect(calls.unexpected).toEqual([]);
});

test('episode preparation allows first research and protects failed or uncertain receipts from automatic retry',async({page,context,baseURL})=>{
 const {state,calls}=await fixture(context,new URL(baseURL!).origin);state.receipt='missing';
 await page.goto(`/podcast/${id}`,{waitUntil:'domcontentloaded'});
 const panel=page.getByTestId('podcast-research-panel'),prepare=page.getByTestId('podcast-prepare');
 await expect(panel.getByRole('status')).toHaveText('Da preparare');
 await expect(prepare).toContainText('Prepara puntata');await expect(prepare).toBeEnabled();
 state.receipt='failed';await page.getByTestId('podcast-research-refresh').click();
 await expect(panel.getByRole('status')).toHaveText('Ricerca non completata');await expect(prepare).toBeDisabled();
 await expect(page.getByTestId('podcast-research-prepare')).toBeEnabled();
 state.receipt='uncertain';await page.getByTestId('podcast-research-refresh').click();
 await expect(panel.getByRole('status')).toHaveText('Esito da verificare');await expect(prepare).toBeDisabled();
 await expect(page.getByTestId('podcast-research-prepare')).toBeDisabled();
 expect(calls.mutations).toEqual([]);expect(calls.unexpected).toEqual([]);
});

test('returning to an open dossier at its canonical TTL invalidates readiness without an automatic web request',async({page,context,baseURL},testInfo)=>{
 const {calls,asOf}=await fixture(context,new URL(baseURL!).origin);
 await page.goto(`/podcast/${id}`,{waitUntil:'domcontentloaded'});
 const panel=page.getByTestId('podcast-research-panel'),open=page.getByTestId('podcast-prepare');
 await expect(open).toContainText('Salva e apri studio');
 await expect(panel.getByRole('status')).toHaveText('Dossier pronto');await expect(open).toBeEnabled();
 const reads=calls.research;
 await page.clock.setFixedTime(new Date(Date.parse(asOf)+6*60*60*1000));
 await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await expect(panel.getByRole('status')).toHaveText('Da aggiornare');
 await expect(open).toContainText('Prepara puntata');await expect(open).toBeEnabled();
 await expect(page.getByTestId('podcast-research-prepare')).toBeEnabled();
 await panel.screenshot({...panelCapture,path:testInfo.outputPath('research-expired.png')});
 expect(calls.research).toBe(reads);expect(calls.mutations).toEqual([]);expect(calls.unexpected).toEqual([]);
});
