/** Keep working through a failed heartbeat only while the confirmed lease is valid. */
export function watchWorkerLease(initialExpiry:Date|undefined,renew:()=>Promise<Date|undefined>){
 const controller=new AbortController();
 let expiry=initialExpiry?.getTime()??0,renewing=false,stopped=false;
 let deadline:ReturnType<typeof setTimeout>;
 const stop=()=>{stopped=true;clearInterval(heartbeat);clearTimeout(deadline);};
 const lost=()=>{stop();controller.abort();};
 const heartbeat=setInterval(async()=>{
  if(renewing)return;
  renewing=true;
  try{
   const next=await renew();
   if(stopped)return;
   if(Date.now()>=expiry||!next){lost();return;}
   expiry=next.getTime();armDeadline();
  }catch{
   // A transport failure does not establish that the database rejected the lease.
   if(!stopped&&Date.now()>=expiry)lost();
  }finally{renewing=false;}
 },30000);
 function armDeadline(){
  clearTimeout(deadline);
  if(expiry<=Date.now()){lost();return;}
  deadline=setTimeout(lost,expiry-Date.now());
 }
 armDeadline();
 return {signal:controller.signal,stop};
}
