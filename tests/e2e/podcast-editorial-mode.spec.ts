import { expect, test, type Page } from '@playwright/test';
import { createInitialDiscussionState } from '../../src/lib/podcast/talk-director';
import type { PodcastResearchResponse } from '../../src/lib/podcast/research-contract';
import type { TalkResponse } from '../../src/types/podcast';
import type { TalkRunResponse, TalkRunMessageResponse } from '../../src/types/podcast-run';
import type { PodcastScript, PodcastScriptChange } from '../../src/types/podcast-script';

const talkId='000000000000000000000095', runId='000000000000000000000096';
const talkPath='/api/podcast/talks/'+talkId, runPath='/api/podcast/runs/'+runId;
const question='A chi spetta il tempo guadagnato grazie all’AI?';
const answer='Dedicherei un’ora alla formazione.';
const revision='La prima ora andrebbe restituita a chi lavora.';

test.beforeAll(()=>{
  if(process.env.MONGODB_URI!=='mongodb://127.0.0.1:27018'||!process.env.MONGODB_DB_NAME?.startsWith('conclavia_e2e_')||
     process.env.PODCAST_AI_ENABLED!=='false'||process.env.PODCAST_SPEECH_ENABLED!=='false'){
    throw Error('Editorial acceptance requires isolated MongoDB and disabled paid features');
  }
});

function line(talk:TalkResponse,index:number,content:string,at:string):TalkRunMessageResponse{
  return {sequence:index+1,speakerType:'participant',participantIndex:index,speakerName:talk.participants[index].name,
    intent:index?'reply':'question',threadLabel:'Tempo di lavoro',arcPhase:'positions',preparationMode:'reactive',referenceStyle:'idea_first',
    wordCount:content.split(' ').length,estimatedAirtimeSeconds:4,origin:'ai',provider:'openai',model:'openai-default',content,createdAt:at,
    performance:{version:1,source:'ai',sentences:[{text:content,mood:index?'attention':'curiosity',intensity:.6,listenerMood:'attention',listenerIntensity:.5}]}};
}

/** Allow only local page assets. Even a stray speech request ends in this fixture. */
async function episode(page:Page,origin:string){
  const at=new Date().toISOString();
  const reply:PodcastResearchResponse={enabled:true,ready:true,configured:true,credentialConfigured:true,model:'gpt-6.2-astra',scopeMatches:true,stale:false,
    research:{attemptId:'22222222-2222-4222-8222-222222222222',fingerprint:'b'.repeat(64),status:'ready',startedAt:at,leaseUntil:at,asOf:at,
      provider:'openai',model:'gpt-6.2-astra',dossier:{overview:'Dossier sintetico sulla settimana corta.',scenarios:[],
        sources:[{id:'p',title:'Dati di esempio',url:'https://example.org/studio',kind:'primary'},
          {id:'n',title:'Verifica indipendente',url:'https://example.net/stampa',kind:'news'},
          {id:'s',title:'Discussione di esempio',url:'https://www.reddit.com/r/example/comments/abc123/',kind:'social',publishedAt:at}],
        facts:['Tempi','Orari','Compensi'].map((text,index)=>({id:'f'+index,text,sourceIds:['p','n']})),
        positions:[{argument:'Ridurre le ore',objection:'Coprire i costi',sourceIds:['p','n']}],
        socialSignals:[{text:'Chi riceve le ore risparmiate?',sourceId:'s'}]}}};
  const calls:string[]=[],unexpected:string[]=[],changes:PodcastScriptChange[]=[];
  let talk:TalkResponse|undefined,run:TalkRunResponse|undefined,script:PodcastScript|undefined;
  await page.context().addCookies([{name:'conclavia_locale',value:'it',url:origin}]);
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url()),path=url.pathname,method=request.method();
    if(url.origin!==origin)return route.abort('blockedbyclient');
    if(!path.startsWith('/api/'))return method==='GET'?route.continue():route.abort('blockedbyclient');
    if(method==='GET'&&path==='/api/podcast/config')return route.fulfill({json:{
      ai:{enabled:true,ready:true,models:{openai:'fixture'},providers:{openai:true}},
      speech:{enabled:true,ready:true,providers:{elevenlabs:true}}}});
    if(method==='POST'&&path==='/api/podcast/talks'){
      const payload=request.postDataJSON();
      calls.push('save talk');
      talk={...payload,id:talkId,createdAt:at,updatedAt:at};
      return route.fulfill({status:201,json:{talk}});
    }
    if(method==='GET'&&path===talkPath&&talk)return route.fulfill({json:{talk}});
    if(path===talkPath+'/research'&&talk){
      if(method==='POST'){
        calls.push('research');
        talk={...talk,research:reply.research};
        return route.fulfill({json:reply});
      }
      if(method==='GET')return route.fulfill({json:talk.research?reply:{...reply,ready:false,research:undefined}});
    }
    if(path===talkPath+'/runs'&&talk){
      if(method==='POST'&&talk.research?.status==='ready'){
        calls.push('create session');
        run={id:runId,talkId,status:'idle',phase:'discussion',participantTurnCount:0,maxTurns:talk.settings.maxTurns,
          targetDurationMinutes:talk.settings.targetDurationMinutes,estimatedAirtimeSeconds:0,nextParticipantIndex:0,
          hasPreparedTurn:false,discussionState:createInitialDiscussionState(talk),talkSnapshot:structuredClone(talk),messages:[],
          startedAt:at,createdAt:at,updatedAt:at};
        return route.fulfill({status:201,json:{run}});
      }
      if(method==='GET')return route.fulfill({json:{run:run??null,runs:run?[run]:[]}});
    }
    if(method==='GET'&&path===runPath&&run)return route.fulfill({json:{run}});
    if(method==='POST'&&path===runPath+'/next'&&run?.status==='idle'&&talk){
      const index=run.messages.length;
      calls.push('turn '+(index+1));
      const messages=[...run.messages,line(talk,index,index?answer:question,at)];
      run={...run,messages,participantTurnCount:messages.length,nextParticipantIndex:index?0:1,estimatedAirtimeSeconds:4*messages.length,
        ...(index?{status:'completed' as const,phase:'completed' as const,completedAt:at}:{})};
      if(index)script={revision:0,approved:false,remainingRegenerations:14,messages};
      return route.fulfill({json:{run}});
    }
    if(path===runPath+'/script'&&script&&talk){
      if(method==='GET')return route.fulfill({json:{script}});
      if(method==='POST'){
        const change=request.postDataJSON() as PodcastScriptChange;
        if(change.action!=='regenerate'&&change.revision===script.revision){
          changes.push(change);calls.push(change.action);
          const current=talk,prior=script.messages;
          const messages=change.lines.map(({content,participantIndex,mood},i)=>{
            const message=line(current,participantIndex,content,at);
            message.sequence=i+1;
            message.performance!.sentences[0].mood=mood??prior[i].performance!.sentences[0].mood;
            return message;
          });
          script={...script,revision:script.revision+1,approved:change.action==='approve',messages};
          return route.fulfill({json:{script}});
        }
      }
    }
    if(method==='POST'&&path===runPath+'/speech'&&script?.approved){
      const data=request.postDataJSON();
      if(data.revision===script.revision&&script.messages[data.sequence-1]){
        calls.push('voice '+data.sequence);
        // One local PCM tone per speaker. Only the browser records the clip.
        const pcm=Buffer.alloc(24000);
        for(let i=0;i<12000;i++)pcm.writeInt16LE(Math.round(Math.sin(i*.06*data.sequence)*2000),2*i);
        const frames=[{audio:pcm.toString('base64'),cues:[{index:0,start:0,end:.5}]},{done:true}];
        return route.fulfill({contentType:'application/x-ndjson',body:frames.map(f=>JSON.stringify(f)).join('\n')+'\n'});
      }
    }
    unexpected.push(method+' '+path);
    return route.fulfill({status:503,json:{error:'Unexpected request in offline podcast test'}});
  });
  return {calls,unexpected,changes,saved:()=>talk};
}

test('new editorial episode researches first and gates speech and video on the edited script',async({page,baseURL})=>{
  const fixture=await episode(page,new URL(baseURL!).origin);
  // Wait for the editor's mount effect before typing into controlled fields.
  await Promise.all([
    page.waitForResponse(response=>new URL(response.url()).pathname==='/api/podcast/config'&&response.ok()),
    page.goto('/podcast/new',{waitUntil:'domcontentloaded'}),
  ]);
  const prepare=page.getByTestId('podcast-prepare'),editor=page.getByTestId('podcast-script-editor');
  const video=page.getByTestId('podcast-script-video');
  await expect(page.getByTestId('podcast-mode-editorial')).toBeVisible();
  await expect(page.getByTestId('podcast-mode-live')).toBeVisible();
  await expect(page.getByTestId('podcast-research-enabled')).toBeChecked();
  const duration=page.getByTestId('podcast-duration'),cap=duration.getByTestId('podcast-turn-cap');
  const minutes=duration.getByLabel('Durata obiettivo · minuti',{exact:true});
  await expect(minutes).toHaveValue("3");
  await expect(cap).toHaveText('12');
  await duration.getByRole('button',{name:'5 min',exact:true}).click();
  await expect(minutes).toHaveValue("5");
  await expect(cap).toHaveText('20');
  await duration.locator('summary').click();
  await duration.getByLabel('Massimo interventi',{exact:true}).fill('8');
  await minutes.fill('7');
  await expect(cap).toHaveText('8');
  await duration.getByRole('button',{name:'Usa limite automatico'}).click();
  await expect(cap).toHaveText('28');
  await duration.locator('summary').click();
  await duration.getByRole('button',{name:'1 min',exact:true}).click();
  await expect(cap).toHaveText('4');
  await expect(duration.getByTestId('podcast-duration-plan')).toContainText('Chiusura 0:10');
  await page.setViewportSize({width:375,height:812});
  await expect.poll(()=>duration.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.setViewportSize({width:1440,height:960});
  await page.getByLabel('Titolo del podcast',{exact:true}).fill('Una prova editoriale');
  await page.getByLabel('Argomento',{exact:true}).fill('Il tempo risparmiato al lavoro');
  await page.getByLabel('La domanda centrale',{exact:true}).fill(question);
  expect(fixture.calls).toEqual([]);
  await page.screenshot({path:test.info().outputPath('setup.png'),fullPage:true});
  await prepare.click();
  await expect(page).toHaveURL(new RegExp('/podcast/'+talkId+'/studio'),{timeout:30000});
  await expect(editor).toHaveAttribute('data-state','ready');
  expect(fixture.calls).toEqual(['save talk','research','create session']);
  expect(fixture.saved()?.settings.productionMode).toBe('editorial');
  expect(fixture.saved()?.settings.targetDurationMinutes).toBe(1);
  expect(fixture.saved()?.settings.maxTurns).toBe(4);
  expect(fixture.saved()?.participants.map(p=>[p.kind,p.name])).toEqual([['ai','Alex'],['ai','Lia']]);
  await expect(video).toBeHidden();
  await page.getByTestId('podcast-script-generate').click();
  const lines=page.getByTestId('podcast-script-line');
  await expect(lines).toHaveCount(2);
  await expect(lines.first().locator('textarea')).toHaveValue(question);
  await expect(lines.last().locator('textarea')).toHaveValue(answer);
  const timing=editor.getByTestId('podcast-script-duration');
  await expect(timing).toHaveAttribute('data-over','false');
  await lines.last().locator('textarea').fill('parola '.repeat(190));
  await expect(timing).toHaveAttribute('data-over','true');
  await lines.last().locator('textarea').fill(revision);
  await expect(timing).toHaveAttribute('data-over','false');
  await lines.last().getByLabel('Mood 2',{exact:true}).selectOption('doubt');
  await page.getByTestId('podcast-script-save').click();
  await expect(page.getByTestId('podcast-script-save')).toBeDisabled();
  await expect(editor.getByText('Bozza salvata',{exact:true})).toBeVisible();
  expect(fixture.changes[0]).toMatchObject({action:'save',revision:0,lines:[{content:question},{content:revision,mood:'doubt'}]});
  await expect(video).toBeHidden();
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(lines.last().locator('textarea')).toHaveValue(revision);
  // After saving, the chosen mood is the stored score, with no pending override.
  await expect(lines.last().getByLabel('Mood 2',{exact:true}).locator('option:checked')).toHaveText('Attuale · Dubbio');
  await page.getByTestId('podcast-script-approve').click();
  await expect(editor).toHaveAttribute('data-state','approved');
  await expect(video).toBeVisible();
  await expect(page.getByTestId('podcast-script-reopen')).toBeVisible();
  expect(fixture.changes[1]).toMatchObject({action:'approve',revision:1,lines:[{content:question},{content:revision}]});
  expect(fixture.calls).toEqual(['save talk','research','create session','turn 1','turn 2','save','approve']);
  expect(fixture.unexpected).toEqual([]);
  await page.screenshot({path:test.info().outputPath('approved.png')});
  await video.click();
  const download=page.getByTestId('podcast-record-download');
  await expect(download).toBeVisible({timeout:15000});
  const recording=await download.evaluate(async (a:HTMLAnchorElement)=>{
    const blob=await (await fetch(a.href)).blob();
    return {size:blob.size,mime:blob.type};
  });
  expect(recording.size).toBeGreaterThan(1000);
  expect(recording.mime).toContain('video/');
  await page.getByTestId('podcast-script-audio').click();
  await expect(video).toBeVisible();
  expect(fixture.calls.slice(7)).toEqual(['voice 1','voice 2']);
  await page.getByTestId('podcast-script-reopen').click();
  await expect(lines).toHaveCount(2);
  await expect(download).toHaveCount(0);
  await expect(video).toHaveCount(0);
  expect(fixture.unexpected).toEqual([]);
});
