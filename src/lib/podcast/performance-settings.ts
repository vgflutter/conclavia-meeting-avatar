import type { TalkSettings, TalkMoodStyle } from '@/types/podcast';

export const PODCAST_MOOD_STYLES = ['subtle', 'natural', 'marked'] as const;
export const MAX_INTERRUPTION_OVERLAP_MS = 650;
export const PODCAST_VISUAL_PERFORMANCE_KEYS = ['expressionStrength', 'listenerReactivity', 'gestureStrength', 'cameraEnergy'] as const;

/** Opt-in episode presets: applying one never modifies an existing run snapshot. */
export const PODCAST_PERFORMANCE_PRESETS = {
  conversation: { moodStyle: 'natural', expressionStrength: .6, listenerReactivity: .55, gestureStrength: .55, cameraEnergy: .45, allowInterruptions: true, interruptionOverlapMs: 180 },
  debate: { moodStyle: 'marked', expressionStrength: .8, listenerReactivity: .75, gestureStrength: .75, cameraEnergy: .65, allowInterruptions: true, interruptionOverlapMs: 320 },
  sparks: { moodStyle: 'marked', expressionStrength: .95, listenerReactivity: .9, gestureStrength: .85, cameraEnergy: .8, allowInterruptions: true, interruptionOverlapMs: 500 },
} as const satisfies Record<string, Partial<TalkSettings>>;
export type PodcastPerformancePreset = keyof typeof PODCAST_PERFORMANCE_PRESETS;

export function podcastHasVisualPerformance(settings: Partial<TalkSettings>): boolean {
  return PODCAST_VISUAL_PERFORMANCE_KEYS.some(key => settings[key] !== undefined);
}

/** Preserve absent legacy settings; stored snapshots remain the session authority. */
export function podcastPerformanceSettings(value: Partial<TalkSettings>) {
  return {
    ...(PODCAST_MOOD_STYLES.includes(value.moodStyle as TalkMoodStyle) ? { moodStyle: value.moodStyle } : {}),
    ...Object.fromEntries(PODCAST_VISUAL_PERFORMANCE_KEYS
      .filter(key => typeof value[key] === 'number' && Number.isFinite(value[key]) && value[key]! >= 0 && value[key]! <= 1)
      .map(key => [key, value[key]])),
    ...(Number.isInteger(value.interruptionOverlapMs) && value.interruptionOverlapMs! >= 0 && value.interruptionOverlapMs! <= MAX_INTERRUPTION_OVERLAP_MS ? { interruptionOverlapMs: value.interruptionOverlapMs } : {}),
  };
}

export function validatePodcastPerformanceSettings(value: Record<string, unknown>, issues: string[]) {
  if (value.moodStyle !== undefined && !PODCAST_MOOD_STYLES.includes(value.moodStyle as TalkMoodStyle)) issues.push('settings.moodStyle must be subtle, natural, or marked');
  for (const key of PODCAST_VISUAL_PERFORMANCE_KEYS) {
    const number = value[key];
    if (number !== undefined && (typeof number !== 'number' || !Number.isFinite(number) || number < 0 || number > 1)) issues.push(`settings.${key} must be a finite number from 0 to 1`);
  }
  const overlap = value.interruptionOverlapMs;
  if (overlap !== undefined && (!Number.isInteger(overlap) || (overlap as number) < 0 || (overlap as number) > MAX_INTERRUPTION_OVERLAP_MS)) issues.push(`settings.interruptionOverlapMs must be an integer from 0 to ${MAX_INTERRUPTION_OVERLAP_MS}`);
}

export function podcastMoodInstruction(style?: TalkMoodStyle): string | undefined {
  if (!style) return;
  const direction = style === 'marked'
    ? 'Performance style: marked. Make justified emotion clearly recognizable in delivery and listening reactions. A pointed objection or spirited reply may use intensity 0.65–0.95; a quieter or accepted point must still relax. Distinguish disagreement, skeptical doubt, amusement and surprise with clear contrasts. If a sentence explicitly rejects an interlocutor’s premise or conclusion, choose disagreement rather than treating opposition as hesitant doubt; reserve doubt for uncertainty or skeptical questioning. The main fictional AI addressee may react with disagreement to a direct challenge, surprise to an unexpected implication, or empathy to a genuine concern when the content and established position warrant it. Do not use listener attention as a catch-all for those specific reactions. When a reply addresses an objection or earns a concession, let the next sentence soften visibly and vocally instead of sustaining the previous peak. An emphatic entry can settle into a precise explanation; a sincere question can open into surprise or amusement if the actual reply warrants it. Keep a specific conversational target and give that person room to answer. Intensity is conviction, not a request to shout every sentence.'
    : style === 'subtle'
      ? 'Performance style: subtle. Prefer small but specific reactions, usually intensity 0.15–0.45. Keep objections clear in the words without forcing a raised voice or exaggerated response.'
      : 'Performance style: natural. Use a lively conversational range, usually intensity 0.3–0.75, with brief stronger peaks when earned by the exchange.';
  return direction + ' Follow the actual argument and this character’s temperament; do not impose an emotion quota, a fight, reconciliation or a rotation of moods. Listener reactions express attention or a specific response, never automatic agreement. This selected style replaces the default restraint range, not factual or character constraints.';
}
