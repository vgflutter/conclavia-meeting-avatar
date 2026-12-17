import assert from 'node:assert/strict';
import test from 'node:test';
import { createStudioAudioMix, startStudioRecording, STUDIO_RECORDING_LIMITS, STUDIO_RECORDING_MIMES, type StudioRecordingResult } from '../../src/lib/podcast/studio-recording';

function fixture({ unsupported = false, constructorFails = false, stopThrows = false, missingStopEvent = false } = {}) {
  const videoTrack = { kind: 'video', stops: 0, stop() { this.stops++; } };
  const audioTrack = { kind: 'audio', stops: 0, stop() { this.stops++; } };
  const stream = (tracks: typeof videoTrack[]) => ({ getTracks: () => tracks, getVideoTracks: () => tracks.filter(t => t.kind === 'video'), getAudioTracks: () => tracks.filter(t => t.kind === 'audio') });
  const output = {}, captures: object[] = [], connections = new Set<object>();
  const master = { connect(node: object) { connections.add(node); }, disconnect(node?: object) { if (node) connections.delete(node); else connections.clear(); } };
  const context = { destination: output, createGain: () => master, createMediaStreamDestination() { const node = { stream: stream([audioTrack]) }; captures.push(node); return node; } };
  const mix = createStudioAudioMix(context as unknown as AudioContext);
  const instances: FakeRecorder[] = [];
  let delay = 0, cleared = 0, stopped = 0, stopping = 0, nextTimer = 0, stopCalls = 0;
  const timers = new Map<number, () => void>();
  let combined: typeof videoTrack[] = [], completed: StudioRecordingResult | undefined;
  const errors: string[] = [], supported: string[] = [];
  class FakeRecorder {
    static isTypeSupported(mime: string) { supported.push(mime); return !unsupported && mime === STUDIO_RECORDING_MIMES[0]; }
    state: RecordingState = 'inactive';
    ondataavailable?: (event: { data: Blob }) => void;
    onstop?: () => void;
    onerror?: () => void;
    constructor(_stream: unknown, public options: MediaRecorderOptions) { if (constructorFails) throw Error('local test'); instances.push(this); }
    start(timeslice: number) { assert.equal(timeslice, 1000); this.state = 'recording'; }
    stop() { stopCalls++; if (stopThrows) throw Error('Browser could not stop'); this.state = 'inactive'; if (!missingStopEvent) queueMicrotask(() => this.onstop?.()); }
  }
  const start = () => startStudioRecording({
    canvas: { captureStream: () => stream([videoTrack]) } as unknown as HTMLCanvasElement,
    mix, onStopping() { stopping++; }, onStopped() { stopped++; }, onComplete(result) { completed = result; }, onError(error) { errors.push(error.code); },
  }, {
    recorder: FakeRecorder as unknown as typeof MediaRecorder,
    createStream(tracks) { combined = tracks as unknown as typeof videoTrack[]; return stream(combined) as unknown as MediaStream; },
    setTimer(callback, milliseconds) { const id = ++nextTimer; timers.set(id, callback); delay = milliseconds; return id as unknown as ReturnType<typeof setTimeout>; },
    clearTimer(id) { cleared++; timers.delete(id as unknown as number); },
  });
  return { start, mix, master, connections, output, captures, videoTrack, audioTrack, errors, supported,
    get recorder() { return instances.at(-1)!; }, get completed() { return completed; }, get delay() { return delay; },
    get combined() { return combined; }, get stopped() { return stopped; }, get stopping() { return stopping; }, get cleared() { return cleared; },
    get timerCount() { return timers.size; }, get stopCalls() { return stopCalls; },
    expire() { const entry = timers.entries().next().value; assert.ok(entry); timers.delete(entry[0]); entry[1](); } };
}

test('recording combines canvas and the audible AI mix with explicit video AND audio codecs', async () => {
  const f = fixture();
  assert.deepEqual([...f.connections], [f.output]);
  const recording = f.start();
  assert.deepEqual(f.combined.map(track => track.kind), ['video', 'audio']);
  assert.equal(f.recorder.options.mimeType, 'video/webm;codecs=vp9,opus');
  assert.equal(f.connections.size, 2);
  assert.equal(f.delay, 20 * 60 * 1000);
  f.recorder.ondataavailable!({ data: new Blob(['actual recorded bytes']) });
  recording.stop(); await Promise.resolve();
  assert.equal(await f.completed!.blob.text(), 'actual recorded bytes');
  assert.equal(f.completed!.extension, 'webm');
  assert.equal(f.connections.size, 1, 'stopping capture preserves the speakers');
  assert.equal(f.connections.has(f.output), true);
  assert.equal(f.stopped, 1); assert.equal(f.cleared, 2); assert.equal(f.timerCount, 0);
  assert.ok(f.videoTrack.stops > 0); assert.ok(f.audioTrack.stops > 0);
  f.mix.dispose(); assert.equal(f.connections.size, 0);
});

test('video-only compatibility never silently creates a muted recording or starts capture', () => {
  const f = fixture({ unsupported: true });
  assert.throws(f.start, { code: 'codec' });
  assert.equal(f.captures.length, 0);
  assert.ok(f.supported.every(mime => mime.includes('opus') || mime.includes('mp4a.40.2')));
  f.mix.dispose();
});

test('the actual recording timer stops at twenty minutes and detaches only the recorder branch', async () => {
  const f = fixture(); f.start();
  f.recorder.ondataavailable!({ data: new Blob(['clip']) });
  f.expire(); await Promise.resolve();
  assert.equal(f.recorder.state, 'inactive'); assert.equal(f.stopped, 1);
  assert.equal(f.completed!.blob.size, 4); assert.equal(f.connections.size, 1);
  f.mix.dispose();
});

test('over-limit media is never delivered, and recorder failure or unmount releases tracks/timers', async () => {
  const oversized = fixture(); oversized.start();
  oversized.recorder.ondataavailable!({ data: { size: STUDIO_RECORDING_LIMITS.bytes + 1 } as Blob });
  await Promise.resolve();
  assert.deepEqual(oversized.errors, ['size']); assert.equal(oversized.completed, undefined);
  assert.equal(oversized.stopped, 1); assert.equal(oversized.connections.size, 1);
  oversized.mix.dispose();
  const failed = fixture(); failed.start(); failed.recorder.onerror!(); await Promise.resolve();
  assert.deepEqual(failed.errors, ['recorder']); assert.equal(failed.completed, undefined); assert.equal(failed.stopped, 1);
  failed.mix.dispose();
  const unmounted = fixture(); const handle = unmounted.start();
  unmounted.recorder.ondataavailable!({ data: new Blob(['discard on unmount']) });
  handle.dispose(); handle.dispose(); await Promise.resolve();
  assert.equal(unmounted.completed, undefined); assert.equal(unmounted.stopped, 1); assert.equal(unmounted.cleared, 1);
  unmounted.mix.dispose(); assert.equal(unmounted.connections.size, 0);
});

test('constructor failure cleans acquired capture tracks and leaves playback usable', () => {
  const f = fixture({ constructorFails: true });
  assert.throws(f.start, { code: 'recorder' });
  assert.ok(f.videoTrack.stops > 0); assert.ok(f.audioTrack.stops > 0);
  assert.equal(f.stopped, 1); assert.equal(f.connections.size, 1);
  f.mix.dispose(); f.mix.dispose();
  assert.throws(() => f.mix.capture(), { code: 'stream' });
});

test('a browser stop exception releases capture exactly once without muting playback or leaving a recording stuck',()=>{
  const f=fixture({stopThrows:true}),handle=f.start();
  f.recorder.ondataavailable!({data:new Blob(['partial data'])});
  assert.doesNotThrow(()=>handle.stop());
  assert.deepEqual(f.errors,['recorder']);assert.equal(f.stopped,1);assert.equal(f.stopCalls,1);
  assert.equal(f.timerCount,0);assert.equal(f.completed,undefined);
  assert.equal(f.connections.size,1);assert.ok(f.connections.has(f.output));
  handle.stop();handle.dispose();f.recorder.onerror!();
  assert.equal(f.stopped,1);assert.equal(f.errors.length,1);f.mix.dispose();
});

test('a missing final browser event times out and late events cannot deliver an incomplete or obsolete recording',()=>{
  const f=fixture({missingStopEvent:true}),handle=f.start();
  f.recorder.ondataavailable!({data:new Blob(['partial data'])});
  handle.stop();handle.stop();
  assert.equal(f.stopping,1,'the UI enters finalization once while the last data is pending');
  assert.equal(f.stopCalls,1);assert.equal(f.delay,STUDIO_RECORDING_LIMITS.finalizationMilliseconds);
  assert.equal(f.timerCount,1);assert.equal(f.stopped,0);
  f.expire();
  assert.equal(f.timerCount,0);assert.equal(f.stopped,1);assert.deepEqual(f.errors,['timeout']);
  assert.equal(f.connections.size,1);assert.ok(f.connections.has(f.output));
  f.recorder.ondataavailable!({data:new Blob(['late bytes'])});f.recorder.onstop!();handle.dispose();
  assert.equal(f.completed,undefined);assert.equal(f.stopped,1);assert.equal(f.errors.length,1);f.mix.dispose();
});

test('an empty recording reports an actionable failure and a delayed final chunk is still retained on a successful stop',async()=>{
  const empty=fixture();empty.start().stop();await Promise.resolve();
  assert.deepEqual(empty.errors,['empty']);assert.equal(empty.completed,undefined);assert.equal(empty.stopped,1);assert.equal(empty.timerCount,0);
  empty.mix.dispose();
  const final=fixture({missingStopEvent:true}),handle=final.start();
  final.recorder.ondataavailable!({data:new Blob(['first '])});handle.stop();
  final.recorder.ondataavailable!({data:new Blob(['final'])});final.recorder.onstop!();
  assert.equal(await final.completed!.blob.text(),'first final');assert.equal(final.timerCount,0);assert.equal(final.stopped,1);
  assert.deepEqual(final.errors,[]);final.mix.dispose();
});

test('unmount discards media even when the native recorder cannot stop',()=>{
  const f=fixture({stopThrows:true}),handle=f.start();
  assert.doesNotThrow(()=>{handle.dispose();handle.dispose();});
  assert.equal(f.stopCalls,1);assert.equal(f.stopped,1);assert.equal(f.timerCount,0);
  assert.equal(f.connections.size,1);assert.deepEqual(f.errors,[]);assert.equal(f.completed,undefined);f.mix.dispose();
});
