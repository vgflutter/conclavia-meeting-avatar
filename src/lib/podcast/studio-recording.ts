/** Studio capture is an application concern; speech still uses the canonical player. */
export const STUDIO_RECORDING_LIMITS = { milliseconds: 20 * 60 * 1000, bytes: 500_000_000, finalizationMilliseconds: 10_000 } as const;
export const STUDIO_RECORDING_MIMES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
] as const;

export class StudioRecordingError extends Error {
  constructor(public readonly code: 'unsupported' | 'codec' | 'stream' | 'recorder' | 'size' | 'empty' | 'timeout') {
    super(`Studio recording unavailable: ${code}`);
    this.name = 'StudioRecordingError';
  }
}

export interface StudioAudioMix {
  destination: GainNode;
  capture(): { stream: MediaStream; dispose(): void };
  dispose(): void;
}

/** One audible mix. Recording taps this same signal; it never requests a microphone. */
export function createStudioAudioMix(context: AudioContext): StudioAudioMix {
  const master = context.createGain();
  master.connect(context.destination);
  const captures = new Set<() => void>();
  let disposed = false;
  return {
    destination: master,
    capture() {
      if (disposed) throw new StudioRecordingError('stream');
      const node = context.createMediaStreamDestination();
      master.connect(node);
      let closed = false;
      const dispose = () => {
        if (closed) return;
        closed = true;
        master.disconnect(node);
        node.stream.getTracks().forEach(track => track.stop());
        captures.delete(dispose);
      };
      captures.add(dispose);
      return { stream: node.stream, dispose };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      [...captures].forEach(close => close());
      master.disconnect();
    },
  };
}

export interface StudioRecording {
  stop(): void;
  dispose(): void;
}
export interface StudioRecordingResult { blob: Blob; extension: 'webm' | 'mp4'; mimeType: string }
interface RecordingDependencies {
  recorder?: typeof MediaRecorder;
  createStream?: (tracks: MediaStreamTrack[]) => MediaStream;
  setTimer?: (callback: () => void, milliseconds: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (timer: ReturnType<typeof setTimeout>) => void;
}

/** Capture real elapsed scene/audio, including waits. Never starts speech or generation. */
export function startStudioRecording(options: {
  canvas: HTMLCanvasElement;
  mix: StudioAudioMix;
  onComplete(result: StudioRecordingResult): void;
  onStopping?(): void;
  onStopped(): void;
  onError(error: StudioRecordingError): void;
}, dependencies: RecordingDependencies = {}): StudioRecording {
  const Recorder = dependencies.recorder ?? globalThis.MediaRecorder;
  if (!options.canvas?.captureStream || !Recorder) throw new StudioRecordingError('unsupported');
  const mimeType = STUDIO_RECORDING_MIMES.find(mime => Recorder.isTypeSupported(mime));
  if (!mimeType) throw new StudioRecordingError('codec');
  const schedule = dependencies.setTimer ?? setTimeout, cancelTimer = dependencies.clearTimer ?? clearTimeout;
  let video: MediaStream | undefined, audio: ReturnType<StudioAudioMix['capture']> | undefined;
  let stream: MediaStream | undefined, recorder: MediaRecorder | undefined, timer: ReturnType<typeof setTimeout> | undefined;
  let finalizationTimer: ReturnType<typeof setTimeout> | undefined;
  let closed = false, discard = false, stopping = false, failed = false, bytes = 0;
  const chunks: Blob[] = [];
  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (timer !== undefined) { cancelTimer(timer); timer = undefined; }
    if (finalizationTimer !== undefined) { cancelTimer(finalizationTimer); finalizationTimer = undefined; }
    stream?.getTracks().forEach(track => track.stop());
    video?.getTracks().forEach(track => track.stop());
    audio?.dispose();
    options.onStopped();
  };
  const fail = (error: StudioRecordingError) => {
    if (closed || failed) return;
    failed = true; discard = true;
    const shouldStop = !stopping && recorder?.state !== 'inactive';
    stopping = true;
    // A browser stop failure must never leave the capture tracks, mix branch
    // or GUI in the recording state. Recursive recorder events are ignored.
    try { if (shouldStop) recorder?.stop(); }
    catch { /* Cleanup below is authoritative even if the browser cannot stop. */ }
    finally { cleanup(); options.onError(error); }
  };
  const stop = () => {
    if (closed || stopping) return;
    stopping = true;
    if (timer !== undefined) { cancelTimer(timer); timer = undefined; }
    try {
      options.onStopping?.();
      if (recorder?.state !== 'inactive') recorder?.stop();
      // stop() queues a final chunk and onstop. Bound that wait so a missing
      // browser event cannot block the controls for the rest of the session.
      if (!closed) finalizationTimer = schedule(() => fail(new StudioRecordingError('timeout')), STUDIO_RECORDING_LIMITS.finalizationMilliseconds);
    } catch { fail(new StudioRecordingError('recorder')); }
  };
  try {
    video = options.canvas.captureStream(30);
    audio = options.mix.capture();
    const tracks = [...video.getVideoTracks(), ...audio.stream.getAudioTracks()];
    if (!video.getVideoTracks().length || !audio.stream.getAudioTracks().length) throw new StudioRecordingError('stream');
    stream = (dependencies.createStream ?? (tracks => new MediaStream(tracks)))(tracks);
    recorder = new Recorder(stream, { mimeType, videoBitsPerSecond: 4_000_000, audioBitsPerSecond: 128_000 });
    recorder.ondataavailable = event => {
      if (closed || discard || !event.data.size) return;
      bytes += event.data.size;
      if (bytes > STUDIO_RECORDING_LIMITS.bytes) { fail(new StudioRecordingError('size')); return; }
      chunks.push(event.data);
      // Leave space for the browser's final chunk; the hard delivery limit above still applies.
      if (bytes >= STUDIO_RECORDING_LIMITS.bytes - 2_000_000) stop();
    };
    recorder.onstop = () => {
      if (closed) return;
      if (!discard && !chunks.length) { fail(new StudioRecordingError('empty')); return; }
      cleanup();
      if (!discard && chunks.length) options.onComplete({ blob: new Blob(chunks, { type: mimeType }), extension: mimeType.startsWith('video/mp4') ? 'mp4' : 'webm', mimeType });
    };
    recorder.onerror = () => fail(new StudioRecordingError('recorder'));
    recorder.start(1000);
    timer = schedule(stop, STUDIO_RECORDING_LIMITS.milliseconds);
    return {
      stop,
      dispose() {
        if (closed) return;
        discard = true;
        try { if (recorder?.state !== 'inactive') recorder?.stop(); }
        catch { /* Disposal discards the file and must still release resources. */ }
        finally { cleanup(); }
      },
    };
  } catch (error) {
    discard = true;
    cleanup();
    throw error instanceof StudioRecordingError ? error : new StudioRecordingError('recorder');
  }
}
