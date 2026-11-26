import {dominantProviderError} from '../podcast/provider-failure';
/** Bounded concurrency; await every started operation even if a sibling fails. */
export async function mapLimited<T,R>(items:readonly T[],limit:number,work:(item:T,index:number)=>Promise<R>):Promise<R[]>{
 if(!Number.isInteger(limit)||limit<1||limit>8)throw Error('Invalid concurrency');
 const result:R[]=new Array(items.length);let next=0,error:unknown,failed=false;
 await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{
  while(!failed){const index=next++;if(index>=items.length)return;try{result[index]=await work(items[index],index);}catch(e){error=failed?dominantProviderError([error,e]):e;failed=true;}}
 }));
 if(failed)throw error;return result;
}
