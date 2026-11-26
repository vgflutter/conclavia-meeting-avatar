import {createHash} from 'node:crypto';
export type Json=null|boolean|number|string|Json[]|{[key:string]:Json};
export function assertJson(value:unknown):asserts value is Json {
 if(value===null||typeof value==='string'||typeof value==='boolean')return;
 if(typeof value==='number'&&Number.isFinite(value)&&!Object.is(value,-0))return;
 if(Array.isArray(value)){for(const child of value)assertJson(child);return;}
 if(value&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype){for(const child of Object.values(value))assertJson(child);return;}
 throw Error('Shadow accepts plain JSON only; no silent coercion');
}
export function digest(value:unknown):string {
 assertJson(value);
 const canonical=(v:Json):Json=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
}
export interface CompactCatalog {
 version:1;sha256:string;columns:string[];shapes:number[][];
 dictionaries:Record<string,string[]>;rows:Json[][];
}
/** Lossless for every JSON field, not merely the currently known TgSource keys. */
export function encodeCatalog<T extends object>(articles:readonly T[]):CompactCatalog {
 assertJson(articles);
 const records=articles as Record<string,Json>[],columns=[...new Set(records.flatMap(Object.keys))];
 const dictionaries:Record<string,string[]>={};
 for(const name of ['publisher','independentGroup','feedId']){
  const values=records.filter(r=>Object.hasOwn(r,name)).map(r=>r[name]);
  if(values.length&&values.every(v=>typeof v==='string'))dictionaries[String(columns.indexOf(name))]=[...new Set(values)] as string[];
 }
 const shapes:number[][]=[];
 const rows=records.map(record=>{
  const shape=Object.keys(record).map(k=>columns.indexOf(k));let index=shapes.findIndex(s=>JSON.stringify(s)===JSON.stringify(shape));
  if(index<0){index=shapes.length;shapes.push(shape);}
  return [index,...shape.map(i=>{const value=record[columns[i]],dictionary=dictionaries[String(i)];return dictionary?dictionary.indexOf(value as string):structuredClone(value);})];
 });
 return {version:1,sha256:digest(records),columns,shapes,dictionaries,rows};
}
export function decodeCatalog<T extends object>(packed:CompactCatalog):T[]{
 assertJson(packed);
 if(packed.version!==1||new Set(packed.columns).size!==packed.columns.length)throw Error('Invalid compact catalog');
 const articles=packed.rows.map(row=>{
  const shape=typeof row[0]==='number'?packed.shapes[row[0]]:undefined;
  if(!shape||new Set(shape).size!==shape.length||row.length!==shape.length+1)throw Error('Invalid compact row');
  const entries=shape.map((column,n)=>{
   if(!Number.isInteger(column)||column<0||column>=packed.columns.length)throw Error('Invalid column');
   const value=row[n+1],dictionary=packed.dictionaries[String(column)];
   if(dictionary&&(typeof value!=='number'||!Number.isInteger(value)||value<0||value>=dictionary.length))throw Error('Invalid dictionary reference');
   return [packed.columns[column],structuredClone(dictionary?dictionary[value as number]:value)];
  });
  return Object.fromEntries(entries);
 });
 if(digest(articles)!==packed.sha256)throw Error('Compact catalog checksum mismatch');
 return articles as T[];
}
