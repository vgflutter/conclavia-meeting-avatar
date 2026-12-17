/** Confirm what distribution will actually read after the website commits. */
export async function verifyPublicDaily(date,fetcher=fetch,{expectedKey,checkDelivery=false}={}){
 const base='https://daily.conclavia.me/edizioni/it/';
 const pending=(issue,distributionEligible)=>({state:'website-verification-pending',date,issues:[issue],distributionEligible});
 const read=async url=>{
  const response=await fetcher(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error('Public metadata unavailable');
  return response.json();
 };
 let latest,release;
 try{
  latest=await read(base+'latest.json');
  if(latest?.date!==date||latest.edition!=='it'||latest.kind!=='daily'||!/^[a-f0-9]{64}$/u.test(latest.publicationKey??'')
   ||latest.releaseUrl!==base+date+'/'+latest.publicationKey+'/release.json')return pending('L’indice pubblico non espone ancora la release del giorno');
  release=await read(latest.releaseUrl);
 }catch{return pending('Indice o release pubblica non leggibile. Verifica al prossimo tick');}
 if(release?.date!==date||release.edition!=='it'||release.kind!=='daily'||release.publicationKey!==latest.publicationKey||release.url!==base+date+'/')
  return pending('La release pubblica non coincide con data e chiave dell’indice');
 if(expectedKey!==undefined&&latest.publicationKey!==expectedKey)return pending('La chiave pubblica non coincide con la ricevuta del produttore');
 if(release.distribution?.eligible!==true)
  return pending('La release pubblica non espone distribution.eligible=true',release.distribution?.eligible===false?false:undefined);
 const confirmed={state:'website-published',date,url:release.url,publicationKey:latest.publicationKey,distributionEligible:true};
 if(!checkDelivery)return confirmed;
 // Read only the official manifest. The status of derivatives cannot revoke
 // the full edition and never authorizes sending a social post.
 let deliveryReady=false,coversReady=false;
 if(latest.coversUrl===base+date+'/'+latest.publicationKey+'/covers/covers.json')try{
  const manifest=await read(latest.coversUrl),delivery=manifest.delivery;
  const bound=manifest.date===date&&manifest.edition==='it'&&manifest.publicationKey===latest.publicationKey
   &&Array.isArray(delivery?.pending)
   &&/^[a-f0-9]{64}$/u.test(release.sha256??'')&&delivery.releaseSha256===release.sha256;
  deliveryReady=bound&&delivery.state==='ready'&&delivery.pending.length===0;
  // The publisher marks each missing full-edition cover separately. Only
  // the two Short slots may still be outstanding when we start excerpts.
  coversReady=deliveryReady||bound&&delivery.state==='preparing'&&manifest.schema===1
   &&Array.isArray(manifest.stories)&&delivery.pending.length>0
   &&delivery.pending.every(slot=>slot==='diurno'||slot==='serale');
 }catch{/* An unavailable derivative remains pending. */}
 return {...confirmed,deliveryReady,coversReady};
}

/** Route today's ready job to Deploy, which re-reads and verifies the package. */
export async function handoffReviewedEdition({current,date,upload}){
 if(!['ready','publishing'].includes(current?.state))return {state:current?.state,date,awaitingMediaReview:current?.state==='needs_review',videoUploaded:false};
 if(current.date!==date)throw Error('Pacchetto sito di un’altra edizione');
 if(!/^[a-f0-9]{24}$/u.test(current.id??''))throw Error('Identità del job sito mancante');
 const expectedUrl=`https://daily.conclavia.me/edizioni/it/${date}/`;
 const result=await upload(current.id);
 if(result.published===false&&result.date===date&&typeof result.state==='string')
  return {state:result.state,date,issues:result.issues??[],videoUploaded:false};
 if(result.published!==true||result.url!==expectedUrl||result.jobId!==undefined&&result.jobId!==current.id)
  throw Error('Ricevuta di pubblicazione sito non confermata');
 if(result.alreadyPublished===true)return {state:'website-published',date,url:result.url,alreadyPublished:true};
 return {state:'website-published',date,job:current.id,url:result.url,result,videoUploaded:true};
}
