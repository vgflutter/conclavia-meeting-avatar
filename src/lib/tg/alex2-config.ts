import 'server-only';
import { createHash } from 'node:crypto';
import timers from 'node:timers/promises';
import { elevenLabsVoice, ElevenLabsSpeechError, type ElevenLabsSettings } from '@conclavia/avatar-kit/speech/server';
import { TgEditorialError } from './editorial';
import {ProviderHttpError} from '../podcast/provider-failure';

export const ALEX2_VOICE_NAME = 'Alex 2 - daily';
/** This module never exports credential values through status or manifests. */
export function alex2Config(env: Record<string,string|undefined> = process.env) {
  const apiKey = env.TG_ELEVENLABS_API_KEY || env.ELEVENLABS_API_KEY;
  const voiceId = env.TG_IT_ELEVENLABS_VOICE_ID;
  if (!apiKey || !voiceId || !/^[A-Za-z0-9_-]{8,80}$/u.test(voiceId)) throw new TgEditorialError('Alex 2: configurare privatamente chiave ElevenLabs e ID della voce approvata');
  if (env.TG_ELEVENLABS_MODEL_ID !== 'eleven_v4') throw new TgEditorialError('Alex 2: configurare esplicitamente il modello approvato eleven_v4');
  let settings: ElevenLabsSettings | undefined;
  if (env.TG_IT_ELEVENLABS_SETTINGS) {
    try {
      settings = JSON.parse(env.TG_IT_ELEVENLABS_SETTINGS);
      if (!settings || Array.isArray(settings) || typeof settings !== 'object'
        || Object.keys(settings).some(k => !['stability','similarity_boost'].includes(k))
        || Object.values(settings).some(v => typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1)) throw Error();
    } catch { throw new TgEditorialError('Alex 2: impostazioni private non valide; usare soltanto stabilità e somiglianza verificate'); }
  }
  return {apiKey, voiceId, model:'eleven_v4' as const, settings};
}
export function alex2ConfigStatus(env: Record<string,string|undefined> = process.env) {
  let configured = false;
  try { alex2Config(env); configured = true; } catch {}
  return {configured, keyPresent:Boolean(env.TG_ELEVENLABS_API_KEY || env.ELEVENLABS_API_KEY), voiceIdPresent:Boolean(env.TG_IT_ELEVENLABS_VOICE_ID),
    modelSelected:env.TG_ELEVENLABS_MODEL_ID === 'eleven_v4', settingsOverridePresent:Boolean(env.TG_IT_ELEVENLABS_SETTINGS)};
}
export const alex2ConfigDigest = (config: ReturnType<typeof alex2Config>) => createHash('sha256')
  .update(JSON.stringify({voiceId:config.voiceId,model:config.model,settings:config.settings ?? null})).digest('hex');
/** Only this read-only GET can retry locally. Longer delays stay with the
 * worker and the paid synthesis keeps its own exclusive attempt marker. */
export async function verifyAlex2Identity(signal: AbortSignal, config = alex2Config()) {
  const delays = [2000, 5000];
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    let status: number | undefined, quota = false;
    try {
      const voice = await elevenLabsVoice(config.voiceId, signal, {apiKey:config.apiKey, fetcher:async (input, init) => {
        const response = await fetch(input, init);
        status = response.status;
        if (status !== 429) return response;
        // The shared adapter discards error bodies. Keep only a billing stop.
        const body = await response.json().catch(() => undefined);
        const code = body?.detail?.code ?? body?.detail?.status ?? body?.error?.code ?? body?.error?.type;
        quota = typeof code === 'string' && /^(quota_exceeded|insufficient_quota|billing_hard_limit_reached|billing_not_active|credit_balance_too_low)$/u.test(code);
        return new Response(null, {status, headers:response.headers});
      }});
      signal.throwIfAborted();
      if (voice.name !== ALEX2_VOICE_NAME) throw new TgEditorialError('La voce configurata non è Alex 2 - daily: nessuna sostituzione automatica');
      return config;
    } catch (error) {
      signal.throwIfAborted();
      if (!(error instanceof ElevenLabsSpeechError) || error.stage !== 'voice') throw error;
      const failure = new ProviderHttpError('ElevenLabs', error.status, quota ? {error:{code:'insufficient_quota'}} : undefined, error.retryAfter);
      const retryAfter = failure.failure.retryAfterMs ?? 0;
      // A malformed HTTP 200 can also surface as an adapter 502 or 503.
      if (attempt >= delays.length || !failure.failure.retryable || retryAfter > 5000 ||
          ![408, 429, 500, 502, 503, 504].includes(status ?? error.status)) throw failure;
      await timers.setTimeout(Math.max(delays[attempt], retryAfter), undefined, {signal});
    }
  }
}
