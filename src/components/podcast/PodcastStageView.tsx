"use client";
import { resolveVideoTopic } from "@/lib/podcast/video-topic";

import { PodcastStage } from "@conclavia/avatar-kit/components/PodcastStage";
import { StudioStage } from "@conclavia/avatar-kit/studio/react";
import type { TalkInput } from "@/types/podcast";
import type { PodcastGuest } from "@conclavia/avatar-kit/types/podcast";
import type { TalkRunMessageResponse } from "@/types/podcast-run";
import { getStudioTheme, normalizeStudioCast } from "@/lib/podcast/studio-themes";
import { podcastPerformanceFrame, type PodcastPerformance } from "@/lib/podcast/performance-playback";
import type { RehearsalVoice } from "@/lib/podcast/rehearsal-player";
import { podcastActingBeat, podcastStudioFrame, podcastStudioEligibility, type PodcastDirection, type PodcastShot, type PodcastEmotion } from "@/lib/podcast/studio-frame";
import { usePodcastCopy } from './PodcastUi';
export type { PodcastPerformance } from "@/lib/podcast/performance-playback";
export type { PodcastDirection, PodcastEmotion, PodcastLayout, PodcastShot } from "@/lib/podcast/studio-frame";
export const DEFAULT_DIRECTION: PodcastDirection = { layout: "studio", focus: "all", emotion: "attention", intensity: 0.65, emotion2: "curiosity", intensity2: 0.55, emotion3:'attention',intensity3:.55,captions: true, automatic: true };

/** Editorial intent drives visual reaction; this does not infer a guest's emotions. */
export function resolvePodcastDirection(direction: PodcastDirection, talk: Pick<TalkInput, "participants">, message?: TalkRunMessageResponse, performance?: PodcastPerformance): PodcastDirection {
  if (!direction.automatic) return direction;
  if (!message) return { ...direction, focus: "all", emotion: "attention", emotion2: "curiosity" };
  const aiIndices = talk.participants.map((person, index) => person.kind === "ai" ? index : -1).filter((index) => index >= 0);
  const isGuest = message.participantIndex !== undefined && talk.participants[message.participantIndex]?.kind === "human";
  const focus: PodcastShot = message.participantIndex === undefined ? "all" : isGuest ? "guest" : message.participantIndex === aiIndices[0] ? "host-1" : message.participantIndex === aiIndices[1] ? "host-2" : message.participantIndex===aiIndices[2]?'host-3':"all";
  const cue = performance ?? podcastPerformanceFrame(message)?.cue;
  if (!isGuest && cue) {
    const moods=aiIndices.map(index=>index===cue.speakerIndex?cue.mood:cue.listenerMood);
    const intensities=aiIndices.map(index=>index===cue.speakerIndex?cue.intensity:cue.listenerIntensity);
    return { ...direction, focus,emotion:moods[0]??direction.emotion,emotion2:moods[1]??direction.emotion2,
      emotion3:moods[2]??direction.emotion3,intensity:intensities[0]??direction.intensity,
      intensity2:intensities[1]??direction.intensity2,intensity3:intensities[2]??direction.intensity3 };
  }
  const speakingEmotion: PodcastEmotion = message.intent === "challenge" ? "doubt" : message.intent === "partial_agreement" ? "agreement" : message.intent === "question" ? "curiosity" : message.intent === "closing" ? "empathy" : "attention";
  return { ...direction, focus,
    emotion: isGuest ? "empathy" : focus === "host-2" ? "curiosity" : speakingEmotion,
    emotion2: isGuest ? "curiosity" : focus === "host-2" ? speakingEmotion : message.intent === "challenge" ? "attention" : message.intent === "partial_agreement" ? "empathy" : "doubt",
    emotion3:isGuest?'curiosity':focus==='host-3'?speakingEmotion:'attention' };
}

export function PodcastStageView({ talk, direction = DEFAULT_DIRECTION, guestStream, guestPresentation, guestAvatar, speakingIndex, audioLevel = 0, viseme = "rest", onCanvasReady, performance, reserveGuest, voices, spokenTopic, playbackSeconds, programmeSeconds, caption, recordedMessages, currentMessage }: {
  talk: Pick<TalkInput, "title" | "topic" | "participants" | "settings">;
  direction?: PodcastDirection;
  guestStream?: MediaStream | null;
  guestPresentation?: "video" | "avatar";
  guestAvatar?: PodcastGuest["avatar"];
  speakingIndex?: number;
  audioLevel?: number;
  viseme?: string;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  performance?: PodcastPerformance;
  reserveGuest?: boolean;
  voices?: readonly RehearsalVoice[];
  spokenTopic?: string;
  playbackSeconds?: number;
  programmeSeconds?: number;
  caption?: string;
  recordedMessages?:readonly TalkRunMessageResponse[];
  currentMessage?:TalkRunMessageResponse;
}) {
  const copy=usePodcastCopy();
  const ai = talk.participants.map((participant, index) => ({ participant, index })).filter(({ participant }) => participant.kind === "ai");
  const guest = talk.participants.find((participant) => participant.kind === "human");
  const eligibility=podcastStudioEligibility(talk,{hasGuestMedia:Boolean(guestStream)||Boolean(guestAvatar),reserveGuest});
  if(eligibility.unsupported)return <div data-testid="podcast-unsupported-stage" role="status" style={{display:'grid',placeItems:'center',aspectRatio:'16 / 9',padding:28,textAlign:'center',background:'#183b32',color:'#f5f0de',fontSize:16,lineHeight:1.6}}>{copy('Scegli due o tre AI. Con un ospite, usa due AI per mostrare tutta la scena.','Choose two or three AIs. With a guest, use two AIs to show the complete scene.')}</div>;
  const showGuest = eligibility.guest;
  const focus = direction.focus === "guest" && !showGuest ? "all" : direction.focus;
  const studio=podcastStudioFrame({talk,direction:focus===direction.focus?direction:{...direction,focus},hasGuest:showGuest,speakingIndex,audioLevel,viseme,performance,voices,spokenTopic,playbackSeconds,programmeSeconds,caption,recordedMessages,currentMessage});
  if(studio)return <StudioStage frame={studio.frame} time={studio.time} onCanvasReady={onCanvasReady} />;
  return <PodcastStage cast={normalizeStudioCast(talk.settings.studioCast)} title={talk.title} topic={talk.topic} headline={resolveVideoTopic(talk, spokenTopic)} visualStyle={getStudioTheme(talk.settings.studioTheme).visualStyle}
    layout={direction.layout} focus={focus==='host-3'?'all':focus} onCanvasReady={onCanvasReady}
    speakers={ai.slice(0, 2).map(({ participant, index }, position) => {
      const voice = voices?.find(entry => entry.message.origin === "ai" && entry.message.participantIndex === index);
      const ownCue = voice && direction.automatic ? podcastPerformanceFrame(voice.message, voice.progress)?.cue : undefined;
      const cue = direction.automatic ? ownCue ?? performance : undefined;
      const speaking = voices ? Boolean(voice) : speakingIndex === index;
      return { id: String(index), name: participant.name, role: participant.role, appearance: participant.sex,
        emotion: cue ? index === cue.speakerIndex ? cue.mood : cue.listenerMood : position === 1 ? direction.emotion2 ?? direction.emotion : direction.emotion,
        intensity: cue ? index === cue.speakerIndex ? cue.intensity : cue.listenerIntensity : position === 1 ? direction.intensity2 ?? direction.intensity : direction.intensity, speaking,
        performance: cue ? { ...podcastActingBeat(cue, index, speaking),
          gaze: focus === "guest" ? "guest" as const : "partner" as const } : undefined,
        audioLevel: voice?.level ?? (speaking ? audioLevel : 0), viseme: voice?.viseme ?? (speaking ? viseme : "rest") };
    })}
    guest={showGuest ? { name: guest?.name ?? "Ospite", presentation: guestPresentation, stream: guestPresentation === "avatar" ? undefined : guestStream, avatar: guestAvatar } : undefined} />;
}
