/** Programme work begins only after the Daily's own public confirmation. */
const publicDaily=daily=>daily.state==='website-published'&&daily.distributionEligible===true
 &&/^\d{4}-\d{2}-\d{2}$/u.test(daily.date??'')&&/^[a-f0-9]{64}$/u.test(daily.publicationKey??'');

/** Queue only: never await the auxiliary worker from the Daily pipeline. */
function queueDailyTask(daily,launch){
 if(publicDaily(daily)&&launch)void Promise.resolve().then(()=>launch({date:daily.date,publicationKey:daily.publicationKey})).catch(()=>undefined);
 return daily;
}
export const queueDailyShorts=queueDailyTask;
export const queueDailyCovers=queueDailyTask;
// Offline historical replay only. Live delivery uses the two queues above.
export async function afterDaily(daily,produce){
 if(!produce||!publicDaily(daily))return daily;
 try{return {...daily,maQuindi:await produce({date:daily.date,publicationKey:daily.publicationKey})};}
 catch{return {...daily,maQuindi:{state:'preparing',issue:'Rubrica da riprendere dal checkpoint privato'}};}
}
