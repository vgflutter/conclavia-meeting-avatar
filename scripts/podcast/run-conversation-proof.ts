/** Bounded private real-dialogue proof. Planning is offline; --generate is explicit. */
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { generateLlmJson } from '../../src/lib/podcast/llm-provider';
import { reviewEditorialArc } from '../../src/lib/podcast/talk-editorial-review';
import { episodeSha256, generateFileEpisode, prepareFileEpisode, readEpisodeJson, saveEpisodeJson, withEpisodeLock, withEpisodeProviderBudget } from '../../src/lib/podcast/file-episode-run';
import type { TalkInput } from '../../src/types/podcast';

async function main() {
  const value = process.argv.find(arg => arg.startsWith('--episode-dir='))?.slice('--episode-dir='.length);
  if (!value) throw Error('Pass --episode-dir for an existing private proof with a frozen budget and talk-input.private.json');
  const directory = path.resolve(value);
  if (directory === path.resolve('public') || directory.startsWith(path.resolve('public') + path.sep)) throw Error('The proof must remain outside public');
  const configuration = await readEpisodeJson<TalkInput>(path.join(directory, 'talk-input.private.json'));
  const sourcePack = await readEpisodeJson<{kind?:string}>(path.join(directory, 'source-pack.json'));
  const privateTopic = sourcePack?.kind === 'private-topic';
  if (!configuration || configuration.participants.length !== 3 || configuration.settings.defaultModel !== 'openai-default'
    || configuration.participants.some(person => person.kind !== 'ai' || person.modelOverride !== 'openai-default')
    || (privateTopic ? !Number.isInteger(configuration.settings.maxTurns) || configuration.settings.maxTurns < 3 || configuration.settings.maxTurns > 17 : configuration.settings.maxTurns !== 5))
    throw Error('The frozen proof requires a bounded turn count and three OpenAI characters');
  await withEpisodeLock(directory, async () => {
    const prepared = await prepareFileEpisode(directory, configuration);
    if (!process.argv.includes('--generate')) {
      console.log(JSON.stringify({ state: 'planned', episodeId: prepared.budget.episodeId, inputSha256: prepared.inputSha256,
        model: prepared.budget.model, participantTurns: prepared.input.settings.maxTurns, closingTurns: 1,
        maxCalls: prepared.budget.maxCalls, rootReviewCallsReserved: prepared.budget.rootReviewCallsReserved,
        maxInputTokens: prepared.budget.maxInputTokens, maxOutputTokens: prepared.budget.maxOutputTokens,
        sourceFilesVerified: prepared.pack.sources.length, database: false, providerCalls: 0, publication: false }));
      return;
    }
    if (process.env.PODCAST_AI_ENABLED !== 'true') throw Error('The existing PODCAST_AI_ENABLED=true flag is required for explicit generation');
    process.env.PODCAST_OPENAI_MODEL = prepared.budget.model;
    const result = await withEpisodeProviderBudget(directory, 'generation', () => generateFileEpisode(directory,
      { generate: generateLlmJson, review: reviewEditorialArc }, { configuration, stopAfterTurns: configuration.settings.maxTurns + 1 }));
    const sourceFile = path.join(directory, 'run.private.json');
    const sourceRunSha256 = episodeSha256(await readFile(sourceFile));
    // Only transport IDs change for the local Studio API boundary. Text, speaker,
    // intent and every generated sentence/listener mood remain exactly preserved.
    const talkId = episodeSha256('proof-talk:' + prepared.budget.episodeId).slice(0, 24);
    const runId = episodeSha256('proof-run:' + prepared.budget.episodeId).slice(0, 24);
    const talk = { ...result.run.talkSnapshot!, id: talkId };
    const run = { ...result.run, id: runId, talkId, talkSnapshot: talk };
    await saveEpisodeJson(path.join(directory, 'playback.private.json'), {
      schema: 1, episodeId: prepared.budget.episodeId, sourceRunSha256, sourceFile: 'run.private.json',
      source: 'real-generated-dialogue', transport: 'local-cached-api-boundary', database: false, publication: false,
      talk, run,
    });
    console.log(JSON.stringify({ state: result.run.status, episodeId: prepared.budget.episodeId, turns: result.run.messages.length,
      estimatedAirtimeSeconds: result.run.estimatedAirtimeSeconds, sourceRunSha256,
      playback: path.join(directory, 'playback.private.json'), database: false, publication: false }));
  });
}
void main().catch(error => { console.error(error instanceof Error ? error.message : 'Private conversation proof stopped'); process.exitCode = 1; });
