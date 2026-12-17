import assert from "node:assert/strict";
import test from "node:test";
import { newPodcast } from "../../src/components/podcast/podcast-defaults";
import { chooseNextTurn, createInitialDiscussionState, estimateAirtimeSeconds, podcastTiming } from "../../src/lib/podcast/talk-director";
import { projectedRunAfterTurn } from "../../src/lib/podcast/talk-run-state";
import { buildTurnPrompt } from "../../src/lib/podcast/talk-run-prompt";
import type { TalkPace, TalkResponse } from "../../src/types/podcast";
import type { TalkRunResponse } from "../../src/types/podcast-run";

function setup(minutes: number, pace: TalkPace, limit = podcastTiming(minutes).suggestedTurns) {
  const stamp = new Date(0).toISOString();
  const talk: TalkResponse = { ...newPodcast(), id: "local-" + minutes + pace, createdAt: stamp, updatedAt: stamp };
  Object.assign(talk.settings, { maxTurns: limit, targetDurationMinutes: minutes, pace });
  const run: TalkRunResponse = {
    id: "test", talkId: talk.id, phase: "discussion", status: "idle", targetDurationMinutes: minutes,
    participantTurnCount: 0, maxTurns: limit, nextParticipantIndex: 0, estimatedAirtimeSeconds: 0,
    hasPreparedTurn: false, messages: [], talkSnapshot: talk, discussionState: createInitialDiscussionState(talk),
    createdAt: stamp, updatedAt: stamp, startedAt: stamp,
  };
  return { talk, run };
}
const generation = { provider: "openai", model: "openai-default", providerModel: "fixture" } as const;

test("spoken duration stays close to the archived Italian studio recording", () => {
  // Counts measured from bitcoin-01-20261210/audio.json. Keep media out of the test dependency tree.
  const counts = [28, 28, 22, 23, 17, 58, 23, 36, 27, 42, 17, 50, 24, 52];
  const estimate = counts.reduce((sum, words) => sum + estimateAirtimeSeconds(words, "participant"), 0);
  assert.ok(Math.abs(estimate - 173.74) < 3);
});

test("pace changes word allocation while the discussion, synthesis and a single closing fit the plan", () => {
  for (const minutes of [1, 2, 3, 5, 7, 10, 15, 20]) {
    const timing = podcastTiming(minutes);
    assert.ok(timing.suggestedTurns <= 50);
    assert.ok(timing.opening < timing.discussionEnd);
    assert.equal(timing.discussionEnd + timing.closing, minutes * 60);
    for (const pace of ["fast","balanced","deep"] as const) {
      for (const distribution of ["minimum","typical","maximum"]) {
        const fixture = setup(minutes, pace);
        let run = fixture.run;
        for (let i=0; i<=run.maxTurns && run.phase!=="completed"; i++) {
          const plan = chooseNextTurn(fixture.talk, run)!;
          assert.ok(plan.minWords >= 8 && plan.minWords <= plan.maxWords && plan.maxWords <= 100);
          if (plan.arcPhase === "synthesis") assert.notEqual(plan.intent, "question");
          const words = distribution === "maximum" ? plan.maxWords : distribution === "minimum" ? plan.minWords :
            Math.round((plan.minWords + plan.maxWords) / 2);
          run = projectedRunAfterTurn(fixture.talk, run, plan, "parola ".repeat(words).trim(), generation);
        }
        assert.equal(run.status, "completed");
        assert.ok(run.messages.some(message => message.arcPhase === "synthesis"));
        assert.equal(run.messages.filter(message => message.intent === "closing").length, 1);
        assert.equal(run.messages.at(-1)?.intent, "closing");
        assert.notEqual(run.messages.at(-1)?.speakerName, run.messages.at(-2)?.speakerName);
        assert.ok(run.estimatedAirtimeSeconds <= timing.total && run.estimatedAirtimeSeconds >= timing.total * .93,
          [minutes, pace, distribution, run.estimatedAirtimeSeconds].join(" "));
      }
    }
  }
});

test("a long reply leaves the closing voice its reserved slot, even without an editorial review", () => {
  const { talk, run } = setup(3, "balanced");
  run.estimatedAirtimeSeconds = 149;
  run.participantTurnCount = 8;
  const reply=chooseNextTurn(talk, run)!;
  assert.equal(reply.arcPhase, "synthesis");
  const next=projectedRunAfterTurn(talk, run, reply, "risposta ".repeat(38), generation);
  assert.equal(next.phase, "closing");
  const close=chooseNextTurn(talk, next)!;
  assert.equal(close.intent, "closing");
  const prompt=buildTurnPrompt(talk, next, close);
  assert.match(prompt.input, /last 18s/);
  assert.match(prompt.instructions, /Answer the opening question/);
  assert.doesNotMatch(prompt.input, /Le posizioni iniziali non sono ancora/);
  const completed=projectedRunAfterTurn(talk, next, close, "ultima ".repeat(close.maxWords), generation);
  assert.equal(completed.status,"completed");
  assert.ok(completed.estimatedAirtimeSeconds<=180);
});

test("a smaller explicit turn cap ends the debate without stretching or losing the final answer", () => {
  const { talk, run }=setup(10, "balanced", 2);
  let current=run;
  for (let i=0; i<2; i++) {
    const plan=chooseNextTurn(talk,current)!;
    current=projectedRunAfterTurn(talk,current,plan,"parola ".repeat(plan.minWords), generation);
  }
  assert.equal(current.phase,"closing");
  assert.equal(chooseNextTurn(talk,current)?.intent,"closing");
  assert.equal(current.participantTurnCount,2);
  assert.ok(current.estimatedAirtimeSeconds < 120);
});
