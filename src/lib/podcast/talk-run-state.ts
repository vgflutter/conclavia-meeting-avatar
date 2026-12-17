/** Pure state transitions shared by the interactive and file-only podcast runners. */
import {discussionTimeReached,estimateAirtimeSeconds,hasClosingVoice,minimumMeaningfulTurns,updateDiscussionState} from './talk-director';
import type {GenerationResult} from './llm-provider';
import type {TalkResponse} from '@/types/podcast';
import type {TalkRunPhase,TalkRunResponse,TalkRunTurnPlan,TalkRunDiscussionState,TalkRunMessageResponse,TalkRunPerformance} from '@/types/podcast-run';

export interface RunTransition {
  phase: TalkRunPhase;
  participantTurnCount: number;
  nextParticipantIndex: number;
  estimatedAirtimeSeconds: number;
  completed: boolean;
}


export function transitionAfterTurn(
  talk: TalkResponse,
  run: TalkRunResponse,
  plan: TalkRunTurnPlan,
  discussionState: TalkRunDiscussionState,
  interventionAirtimeSeconds: number,
): RunTransition {
  let phase = run.phase;
  let participantTurnCount = run.participantTurnCount;
  let nextParticipantIndex = run.nextParticipantIndex;
  const estimatedAirtimeSeconds =
    run.estimatedAirtimeSeconds + interventionAirtimeSeconds;

  if (plan.intent === "opening") {
    phase = "discussion";
  } else if (plan.intent === "closing") {
    phase = "completed";
  } else if (plan.speakerType === "participant") {
    participantTurnCount += 1;
    nextParticipantIndex = ((plan.participantIndex ?? 0) + 1) % talk.participants.length;
    const hardLimitReached =
      participantTurnCount >= run.maxTurns ||
      discussionTimeReached(talk, run.targetDurationMinutes, estimatedAirtimeSeconds);
    const semanticConclusionReached =
      participantTurnCount >= minimumMeaningfulTurns(run.maxTurns) &&
      (discussionState.conclusionReadiness === "ready" ||
        discussionState.conclusionReadiness === "forced");
    if (hardLimitReached || semanticConclusionReached) {
      phase = hasClosingVoice(talk) ? "closing" : "completed";
    }
  } else {
    phase = "discussion";
  }

  return {
    phase,
    participantTurnCount,
    nextParticipantIndex,
    estimatedAirtimeSeconds,
    completed: phase === "completed",
  };
}

export function projectedRunAfterTurn(
  talk: TalkResponse,
  run: TalkRunResponse,
  plan: TalkRunTurnPlan,
  content: string,
  generation: Pick<GenerationResult, "provider" | "model" | "providerModel"> & { performance?: TalkRunPerformance },
  origin: "ai" | "human" = "ai",
): TalkRunResponse {
  const wordCount = content.split(/\s+/u).filter(Boolean).length;
  const estimatedAirtime = estimateAirtimeSeconds(wordCount, plan.speakerType);
  const discussionState = updateDiscussionState(
    run.discussionState,
    plan,
    content,
    run.messages.length + 1,
  );
  const transition = transitionAfterTurn(
    talk,
    run,
    plan,
    discussionState,
    estimatedAirtime,
  );
  const now = new Date().toISOString();
  const message: TalkRunMessageResponse = {
    sequence: run.messages.length + 1,
    speakerType: plan.speakerType,
    participantIndex: plan.participantIndex,
    speakerName: plan.speakerName,
    speakerRole: plan.speakerRole,
    intent: plan.intent,
    targetParticipantIndex: plan.targetParticipantIndex,
    targetSpeakerName: plan.targetSpeakerName,
    threadLabel: plan.threadLabel,
    arcPhase: plan.arcPhase,
    preparationMode: plan.preparationMode,
    referenceStyle: plan.referenceStyle,
    wordCount,
    estimatedAirtimeSeconds: estimatedAirtime,
    origin,
    provider: origin === "ai" ? generation.provider : undefined,
    model: origin === "ai" ? generation.model : undefined,
    providerModel: origin === "ai" ? generation.providerModel : undefined,
    audienceCue: plan.audienceCue,
    content,
    performance: origin === "ai" ? generation.performance : undefined,
    createdAt: now,
  };

  return {
    ...run,
    status: transition.completed ? "completed" : "idle",
    phase: transition.phase,
    participantTurnCount: transition.participantTurnCount,
    nextParticipantIndex: transition.nextParticipantIndex,
    estimatedAirtimeSeconds: transition.estimatedAirtimeSeconds,
    activeTurn: undefined,
    audienceCue: undefined,
    hasPreparedTurn: false,
    discussionState,
    messages: [...run.messages, message],
    completedAt: transition.completed ? now : undefined,
    updatedAt: now,
  };
}
