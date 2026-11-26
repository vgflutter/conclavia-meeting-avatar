/** Independent test decoder for the wire table. No production import. */
export function decodeEventCatalog(text:string){
 const [first,...lines]=text.split('\n'),header=JSON.parse(first) as {columns:string[];origins:string[];publishedAtPrefix:string;publishedAtSuffix:string};
 const body=lines.join('\n');
 const events=body?body.split('\n\n').map(group=>group.split('\n').map(line=>{
  const cells=line.split('\t').map(cell=>cell.replace(/\\([\\trn])/gu,(_,c:string)=>({'\\':'\\',t:'\t',r:'\r',n:'\n'})[c]!));
  return [cells[0],Number(cells[1]),header.publishedAtPrefix+cells[2]+header.publishedAtSuffix,cells[3],cells[4]];
 })):[];
 return {columns:header.columns,origins:header.origins,events};
}
