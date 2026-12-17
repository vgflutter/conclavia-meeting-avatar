/** node --conditions=react-server --import tsx --env-file-if-exists=.env.local scripts/podcast/generate-episode.ts --episode-dir=... [--generate] */
import path from 'node:path';
import {generateLlmJson} from '../../src/lib/podcast/llm-provider';
import {reviewEditorialArc} from '../../src/lib/podcast/talk-editorial-review';
import {generateFileEpisode,prepareFileEpisode,withEpisodeLock,withEpisodeProviderBudget} from '../../src/lib/podcast/file-episode-run';

async function main(){
 const value=process.argv.find(arg=>arg.startsWith('--episode-dir='))?.slice('--episode-dir='.length);
 if(!value)throw Error('Pass --episode-dir for an existing private episode with editorial-budget.json and source-pack.json');
 const directory=path.resolve(value);
 if(directory===path.resolve('public')||directory.startsWith(path.resolve('public')+path.sep))throw Error('Episode generation must remain outside public');
 await withEpisodeLock(directory,async()=>{
  const prepared=await prepareFileEpisode(directory);
  if(!process.argv.includes('--generate')){
   console.log(JSON.stringify({state:'planned',episodeId:prepared.budget.episodeId,inputSha256:prepared.inputSha256,
    model:prepared.budget.model,participantTurns:prepared.input.settings.maxTurns,closingTurns:1,
    maxCalls:prepared.budget.maxCalls,rootReviewCallsReserved:prepared.budget.rootReviewCallsReserved,
    sourceFilesVerified:prepared.pack.sources.length,database:false,newProviderRequests:0,publication:false}));return;
  }
  if(process.env.PODCAST_AI_ENABLED!=='true')throw Error('Explicit existing PODCAST_AI_ENABLED=true is required');
  // Process-local selection applies to both spoken turns and the existing off-air review.
  process.env.PODCAST_OPENAI_MODEL=prepared.budget.model;
  const result=await withEpisodeProviderBudget(directory,'generation',()=>generateFileEpisode(directory,{generate:generateLlmJson,review:reviewEditorialArc}));
  console.log(JSON.stringify({state:result.run.status,episodeId:prepared.budget.episodeId,turns:result.run.messages.length,
   estimatedAirtimeSeconds:result.run.estimatedAirtimeSeconds,draft:path.join(directory,'programme.draft.json'),publication:false}));
 });
}
void main().catch(error=>{console.error(error instanceof Error?error.message:'Private episode generation stopped');process.exitCode=1;});
