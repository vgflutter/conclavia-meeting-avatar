import assert from "node:assert/strict";
import test from "node:test";
import type { TalkRunResponse } from "../../src/types/podcast-run";
import type { PodcastScript } from "../../src/types/podcast-script";
import { rewriteScriptTurns, writeScriptTurns } from "../../src/components/podcast/script-writing";

function run(size: number, status: TalkRunResponse["status"] = "idle") {
  return { id: "run", maxTurns: 6, status, messages: Array.from({ length: size }, (_, i) => ({ sequence: i + 1 })) } as TalkRunResponse;
}

test("editorial writing commits the current text before a pause and continues in order", async () => {
  let calls = 0;
  let paused = false;
  let current = run(0);
  const next = async () => {
    assert.equal(current.messages.length, calls);
    calls++;
    if (calls === 2) paused = true;
    return run(calls, calls === 5 ? "completed" : "idle");
  };
  const write = () => writeScriptTurns(current, next, r => { current = r; }, () => paused);
  await write();
  assert.equal(calls, 2);
  assert.equal(current.messages.length, 2);
  paused = false;
  await write();
  await write();
  assert.equal(calls, 5);
  assert.equal(current.status, "completed");
});

test("editorial writing stops on conflicting sessions, bad progress or failed and uncertain turns", async () => {
  const never = () => false;
  let attempts = 0;
  for (const result of [run(0), { ...run(1), id: "different" }, run(3)]) {
    await assert.rejects(writeScriptTurns(run(0), async () => { attempts++; return result; }, () => assert.fail(), never), /Session sequence/);
  }
  await assert.rejects(writeScriptTurns(run(0), async () => { attempts++; throw new Error("network"); }, () => assert.fail(), never), /network/);
  await writeScriptTurns(run(0), async () => { attempts++; return run(0, "failed"); }, r => assert.equal(r.status, "failed"), never);
  assert.equal(attempts, 5);
});

const script = (revision = 0): PodcastScript => ({
  revision, approved: false, remainingRegenerations: 4 - revision, messages: run(4).messages,
});

test("the selected range regenerates only from committed revisions, in order and within its remaining allowance", async () => {
  let current = script();
  const calls: [number, number][] = [];
  const rewrite = (start: number, count: number, stop = () => false) => rewriteScriptTurns(current, start, count, async (revision, sequence) => {
    assert.equal(revision, current.revision);
    calls.push([revision, sequence]);
    return script(revision + 1);
  }, updated => { current = updated; }, stop);
  await rewrite(1, 1);
  await rewrite(2, 2);
  assert.deepEqual(calls, [[0,2],[1,3],[2,4]]);
  await assert.rejects(rewrite(2,2), /limit/);
  current.approved = true;
  await assert.rejects(rewrite(1,1), /limit/);
  current = script();
  await rewrite(1, 3, () => current.revision === 1);
  assert.equal(calls.length, 4);
  assert.equal(current.revision, 1);
});

test("a stale or missing response cannot launch another regeneration", async () => {
  let requests = 0;
  const change = (stale: boolean) => rewriteScriptTurns(script(), 0, 3, async () => {
    requests++;
    if (stale) return script();
    throw new Error("network");
  }, () => assert.fail(), () => false);
  await assert.rejects(change(true), /revision/);
  await assert.rejects(change(false), /network/);
  assert.equal(requests, 2);
});
