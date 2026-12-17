import type {Metadata} from 'next';
import {PodcastLab} from '@/components/podcast/PodcastLab';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {notFound} from 'next/navigation';
import {recordedEpisodeIdPattern,validateRecordedEpisode,type RecordedPodcastEpisode} from '@/lib/podcast/recorded-episode';
export const metadata:Metadata={title:'Podcast · Il nuovo studio'};
export default async function PodcastLabPage({searchParams}:{searchParams:Promise<{render?:string;direction?:string;shot?:string;format?:string;single?:string;episode?:string}>}){
 const query=await searchParams;
 let programme:RecordedPodcastEpisode|undefined,assetBase:string|undefined,episodeSha256:string|undefined;
 if(query.episode!==undefined){
  if(typeof query.episode!=='string'||query.episode.length>80||!recordedEpisodeIdPattern.test(query.episode))notFound();
  const id=query.episode;
  const bytes=await readFile(path.join(process.cwd(),'public','podcast','episodes',id,'episode.json')).catch(()=>undefined);
  if(!bytes)notFound();
  programme=validateRecordedEpisode(JSON.parse(bytes.toString('utf8')));
  if(programme.id!==id)notFound();
  assetBase='/podcast/episodes/'+id;episodeSha256=createHash('sha256').update(bytes).digest('hex');
 }
 return <PodcastLab key={episodeSha256??'pilot'} renderOnly={query.render==='1'} initialDirection={query.direction==='editorial'||query.direction==='signal'?query.direction:'salon'}
  initialShot={query.shot==='wide'||query.shot==='speaker'||query.shot==='duo'?query.shot:'auto'}
  portrait={query.format==='portrait'} single={query.single==='1'} programme={programme} assetBase={assetBase} episodeSha256={episodeSha256}/>;
}
