import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { prepareScriptPlayback } from "../../src/lib/podcast/script-playback";
import { runPodcastConversation } from "../../src/lib/podcast/rehearsal-player";
import type { TalkRunMessageResponse, TalkRunResponse } from "../../src/types/podcast-run";
import type { PodcastScript } from "../../src/types/podcast-script";

let nextId = 0;
const pcm = '{"audio":"AQA="}\n{"done":true}\n';
const noop = () => {};
const signal = new AbortController().signal;
function episode(t: TestContext, count = 2) {
  const id = (++nextId).toString(16).padStart(24,"0");
  const messages = Array.from({ length: count }, (_,i) => ({
    sequence: i+1, content: "Turn " + (i+1), origin: "ai", speakerType: "participant", participantIndex: i % 2,
  } as TalkRunMessageResponse));
  const script: PodcastScript = { revision: 1, messages, approved: true, remainingRegenerations: 10 };
  const run = { id, status: "completed", messages: [{ ...messages[0], content: "Discarded" }], talkSnapshot: {
    settings: { productionMode: "editorial", voiceProvider: "elevenlabs" }, language: "it",
    moderator: { kind: "none" }, participants: [{ kind:"ai", voiceId:"one" }, { kind:"ai", voiceId:"two" }],
  } } as TalkRunResponse;
  const state = { reads: 0, posted: [] as number[], checked: script, audio: () => new Response(pcm) };
  t.mock.method(globalThis, "fetch", async (path: string, init: RequestInit) => {
    assert.equal(init.cache, "no-store");
    if (path === "/api/podcast/runs/" + id + "/script") {
      assert.equal(init.method ?? "GET", "GET");
      state.reads++;
      return Response.json({ script: state.checked });
    }
    assert.equal(path, "/api/podcast/runs/" + id + "/speech");
    assert.equal(init.method, "POST");
    const body = JSON.parse(String(init.body));
    assert.deepEqual(body, {sequence: body.sequence, revision: state.checked.revision});
    state.posted.push(body.sequence);
    return state.audio();
  });
  return { run, script, state };
}

test("playback checks approval every time and feeds the edited cut into the shared player without generating new turns", async t => {
  const { run, script, state } = episode(t);
  const progress: number[] = [];
  const ports = await prepareScriptPlayback(run, script, signal, (done,total) => {
    assert.equal(total, 2);
    progress.push(done);
  });
  assert.deepEqual(progress, [0,1,2]);
  assert.deepEqual(state.posted, [1,2]);
  const played: string[] = [];
  await runPodcastConversation({
    runId: run.id, signal, maxTurns: 2, maxDurationSeconds: 120, audioContext: {} as AudioContext,
    onRun: cut => assert.deepEqual(cut.messages, script.messages),
    onSpeech: noop, onFrame: noop, onPhase: noop,
  }, { ...ports, wait: async () => {}, async playSpeech(_, message, response, options) {
    options.onStart();
    assert.equal(await response.text(),pcm);
    played.push(message.content);
  } });
  assert.deepEqual(played, ["Turn 1", "Turn 2"]);
  assert.equal(run.messages[0].content, "Discarded");
  await assert.rejects(ports.advance!(run.id,signal));
  const second = await prepareScriptPlayback(run,script,signal,noop);
  assert.equal(await (await second.prepareSpeech!(run,script.messages[0],signal)).text(), pcm);
  assert.equal(state.reads, 2);
  assert.deepEqual(state.posted, [1,2]);
  state.checked = { ...script, approved:false };
  await assert.rejects(prepareScriptPlayback(run,script,signal,noop));
  state.checked = { ...script, revision:2 };
  await assert.rejects(prepareScriptPlayback(run,script,signal,noop));
  assert.deepEqual(state.posted, [1,2]);
});

test("a changed voice or sentence is resynthesized while identical takes survive reordering", async t => {
  const { run, script, state } = episode(t);
  await prepareScriptPlayback(run,script,signal,noop);
  script.revision++;
  script.messages = [...script.messages].reverse().map((m,i)=>({ ...m, sequence:i+1 }));
  await prepareScriptPlayback(run,script,signal,noop);
  assert.deepEqual(state.posted,[1,2]);
  script.revision++;
  script.messages[0].content="Edited reply";
  await prepareScriptPlayback(run,script,signal,noop);
  assert.deepEqual(state.posted,[1,2,1]);
  run.talkSnapshot!.participants[0].voiceId="replacement";
  await prepareScriptPlayback(run,script,signal,noop);
  assert.deepEqual(state.posted,[1,2,1,2]);
});

test("an error or malformed stream never enters the cache, and a paid failure never auto-retries", async t => {
  const { run, script, state } = episode(t,1);
  for (const bad of ['{"audio":"AQA="}\n','{"done":true}\n','{"audio":"AA==","done":true}\n','{"error":"stopped"}\n',
    '{"cues":[{"index":1,"start":1,"end":0}]}\n'+pcm,pcm+'{"audio":"AQA="}\n']) {
    state.audio=()=>new Response(bad);
    await assert.rejects(prepareScriptPlayback(run,script,signal,noop));
  }
  state.audio=()=>new Response(null, {status:429});
  await assert.rejects(prepareScriptPlayback(run,script,signal,noop));
  assert.equal(state.posted.length,7);
  state.audio=()=>new Response(pcm);
  await prepareScriptPlayback(run,script,signal,noop);
  assert.equal(state.posted.length,8);
});

test("preparation aborts before queuing another turn and preserves only finished responses", async t => {
  const { run, script, state } = episode(t);
  const controller=new AbortController();
  await assert.rejects(prepareScriptPlayback(run,script,controller.signal,n=>{ if(n===1)controller.abort(); }), {name:"AbortError"});
  assert.deepEqual(state.posted,[1]);
  await prepareScriptPlayback(run,script,signal,noop);
  assert.deepEqual(state.posted,[1,2]);
  await assert.rejects(prepareScriptPlayback(run,script,controller.signal,noop), {name:"AbortError"});
  assert.equal(state.reads,2);
});

test("a thirteenth fast request observes the existing per-session limit and can be cancelled while waiting",async t=>{
  const {run,script,state}=episode(t,13);
  const controller=new AbortController();
  await assert.rejects(prepareScriptPlayback(run,script,controller.signal,n=>{
    if(n===12)setTimeout(()=>controller.abort(),5);
  }), {name:"AbortError"});
  assert.equal(state.posted.length,12);
});

test("invalid approvals, oversized cuts and concurrent clicks never issue an extra synthesis request", async t => {
  const {run,script,state}=episode(t,1);
  await assert.rejects(prepareScriptPlayback(run,{...script,approved:false},signal,noop));
  assert.equal(state.reads,0);
  state.checked={...script,messages:[{...script.messages[0],content:"A different take"}]};
  await assert.rejects(prepareScriptPlayback(run,script,signal,noop));
  const oversized={...script,messages:runOfSize(61)};
  function runOfSize(count:number) {
    return Array.from({length:count},(_,i)=>({...script.messages[0],sequence:i+1}));
  }
  state.checked=oversized;
  await assert.rejects(prepareScriptPlayback(run,oversized,signal,noop));
  assert.deepEqual(state.posted,[]);
  state.checked=script;
  const first=prepareScriptPlayback(run,script,signal,noop);
  await assert.rejects(prepareScriptPlayback(run,script,signal,noop), /in corso/);
  const ports=await first;
  assert.deepEqual(state.posted,[1]);
  await assert.rejects(ports.prepareSpeech!(run,{...script.messages[0], content:"Unverified"},signal));
  await assert.rejects(ports.loadRun!("different",signal));
});
