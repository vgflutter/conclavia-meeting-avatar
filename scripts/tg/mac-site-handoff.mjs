/** Transfer only a released-for-website job. prepare rechecks the actual DB
 * approval, A/B, final media review, freshness, window and asset hashes. */
export async function handoffReviewedEdition({current,date,prepare,upload}){
 if(!['ready','publishing'].includes(current?.state))return {state:current?.state,date,awaitingMediaReview:current?.state==='needs_review',videoUploaded:false};
 const pack=await prepare();
 if(pack.date!==date)throw Error('Pacchetto sito di un’altra edizione');
 if(!pack.ready)return {state:pack.state,date,issues:pack.issues??[],videoUploaded:false};
 const expectedUrl=`https://daily.conclavia.me/edizioni/it/${date}/`;
 if(pack.alreadyPublished){
  if(pack.url!==expectedUrl)throw Error('Ricevuta di pubblicazione sito non confermata');
  return {state:'website-published',date,url:pack.url,alreadyPublished:true};
 }
 if(!/^[a-f0-9]{24}$/u.test(pack.jobId??'')||!/^[a-f0-9]{64}$/u.test(pack.publicationKey??''))throw Error('Identità del pacchetto sito mancante');
 const result=await upload(pack.jobId);
 if(result.published!==true||result.url!==expectedUrl)throw Error('Ricevuta di pubblicazione sito non confermata');
 return {state:'website-published',date,job:pack.jobId,url:result.url,result,videoUploaded:true};
}
