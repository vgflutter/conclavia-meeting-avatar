import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {referenceHead,type HeadReference} from './reference-head';
import {
 adultHeadFrame,adultPresenterArms,adultPresenterHands,studioActorStageView,type RobotPose,
} from '@conclavia/avatar-kit/characters/robot';

type Point={x:number;y:number;z:number};
const world=({x,y,z}:Point)=>new T.Vector3(x*.01,(420-y)*.01,z*.01);
const deskSurface=-.0825;
const smooth=(x:number)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
const bell=(x:number,m:number,s:number)=>Math.exp(-(((x-m)/s)**2));
const unit=new T.Vector3(0,1,0);
const mat=(color:string,roughness=.48,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const ivory=mat('#e9dfd1',.39),lapel=mat('#233953',.59);
const jacket=new T.MeshPhysicalMaterial({color:'#243953',roughness:.74,sheen:.53,sheenColor:'#607a97',sheenRoughness:.78});
const titanium=mat('#41556b',.33,.65),black=mat('#121927',.39,.24),blue=new T.MeshStandardMaterial({
 color:'#69bbff',emissive:'#2063db',emissiveIntensity:.52,roughness:.24,
});
const ceramicSegment=mat('#e1d6c7',.37);
const round=new T.SphereGeometry(1,24,16);
const tube=new T.CylinderGeometry(1,1,1,16,1);
const fingerShell=new T.CylinderGeometry(.91,1,1,18,1);
function mesh(geometry:T.BufferGeometry,material:T.Material,parent:T.Object3D){
 const result=new T.Mesh(geometry,material);parent.add(result);return result;
}
function oval(parent:T.Object3D,material:T.Material,x:number,y:number,z:number,a:number,b:number,c:number){
 const m=mesh(round,material,parent);
 m.position.set(x,y,z);m.scale.set(a,b,c);return m;
}
function connect(m:T.Mesh,a:T.Vector3,b:T.Vector3,x:number,z=x){
 const axis=b.clone().sub(a);
 m.position.copy(a).lerp(b,.5);m.scale.set(x,Math.max(.001,axis.length()),z);
 m.quaternion.setFromUnitVectors(unit,axis.normalize());
}

function elbowForSupport(shoulder:T.Vector3,elbow:T.Vector3,wrist:T.Vector3,support:T.Vector3){
 const axis=support.clone().sub(shoulder);
 const length=axis.length();
 const upper=shoulder.distanceTo(elbow),lower=elbow.distanceTo(wrist);
 const d=T.MathUtils.clamp(length,Math.abs(upper-lower)+.0001,upper+lower-.0001);
 axis.normalize();
 const pole=elbow.clone().sub(shoulder);
 pole.addScaledVector(axis,-pole.dot(axis)).normalize();
 const along=(upper*upper+d*d-lower*lower)/(2*d);
 const bend=Math.sqrt(Math.max(0,upper*upper-along*along));
 return shoulder.clone().addScaledVector(axis,along).addScaledVector(pole,bend);
}

const skullProfile=[
 [-1.00,.035,.12],[-.92,.33,.36],[-.76,.51,.49],[-.54,.64,.58],[-.27,.72,.64],
 [0,.735,.67],[.27,.75,.675],[.49,.746,.662],[.66,.704,.617],[.82,.59,.53],[.98,.38,.34],[1.07,.02,.04],
];
function profile(section:number[][],y:number){
 const next=section.findIndex(row=>row[0]>=y);
 const i=next===-1?section.length-1:Math.max(1,next);
 const [l,a,b]=section[i-1],[r,c,d]=section[i];
 const t=Math.max(0,Math.min(1,(y-l)/(r-l)));
 // Interpolate continuous sections with shared endpoint slopes.
 const curve=(index:number,left:number,right:number)=>{
  const before=section[Math.max(0,i-2)],after=section[Math.min(section.length-1,i+1)];
  const s=(right-before[index])/(r-before[0])*(r-l);
  const e=(after[index]-left)/(after[0]-l)*(r-l);
  return (2*t**3-3*t*t+1)*left+(t**3-2*t*t+t)*s+(-2*t**3+3*t*t)*right+(t**3-t*t)*e;
 };
 return [curve(1,a,c),curve(2,b,d)];
}
function face(x:number,y:number,cos:number,depth:number){
 const front=Math.max(0,cos)**1.8;
 const ridge=(.092*bell(y,.12,.30)+.171*bell(y,-.112,.139))*bell(x,0,.120);
 const alae=.030*(bell(x,.118,.079)+bell(x,-.118,.079))*bell(y,-.18,.080);
 const cheeks=.075*bell(Math.abs(x),.45,.19)*bell(y,-.18,.23);
 const sockets=-.092*bell(Math.abs(x),.31,.20)*bell(y,.15,.145);
 const brow=.022*bell(Math.abs(x),.31,.20)*bell(y,.35,.11);
 const mouth=.037*bell(x,0,.30)*bell(y,-.43,.13);
 return depth*cos+front*(ridge+alae+cheeks+sockets+brow+mouth);
}
function faceZ(x:number,y:number){
 const [width,depth]=profile(skullProfile,y),cos=Math.sqrt(Math.max(0,1-(x/width)**2));
 return face(x,y,cos,depth);
}
function surface(rings:number,sides:number,sample:(row:number,angle:number)=>Point){
 const values:number[]=[],indices:number[]=[];
 for(let row=0;row<=rings;row++)for(let side=0;side<sides;side++){
  const v=sample(row/rings,side/sides*Math.PI*2);values.push(v.x,v.y,v.z);
  if(row<rings){
   const a=row*sides+side,next=row*sides+(side+1)%sides;
   indices.push(a,next,a+sides,next,next+sides,a+sides);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(values,3));
 g.setIndex(indices);g.computeVertexNormals();
 return g;
}
const skull=surface(77,88,(t,theta)=>{
 const y=-1+2.07*t,[w,d]=profile(skullProfile,y);
 const x=w*Math.sin(theta),cos=Math.cos(theta);
 return {x,y,z:face(x,y,cos,d)};
});
const positions=skull.getAttribute('position');
const skinColors=[];
for(let i=0;i<positions.count;i++){
 const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
 const tint=new T.Color('#f1e7db').lerp(new T.Color('#baa99d'),.28*bell(Math.abs(x),.59,.21)+.16*bell(y,-.87,.20));
 tint.lerp(new T.Color('#b28c79'),.065*bell(y,-.18,.24)*Math.max(0,z));
 skinColors.push(tint.r,tint.g,tint.b);
}
skull.setAttribute('color',new T.Float32BufferAttribute(skinColors,3));
const faceMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.39});

const hair=surface(43,88,(t,theta)=>{
 const front=Math.max(0,Math.cos(theta));
 const hairline=.05+front**.7*(.56+.16*Math.sin(theta+.35))+.014*Math.cos(theta*7);
 const y=hairline+(1.07-hairline)*t,[w,d]=profile(skullProfile,y);
 const swept=.034+.026*(.5+.5*Math.cos(theta-.7))*Math.sin(t*Math.PI);
 const x=(w+swept*(1-t**4))*Math.sin(theta),z=(d+swept*(1-t**4))*Math.cos(theta)-.014;
 return {x,y:y+.038*smooth(t),z};
});
const hairColors=[];
const hp=hair.getAttribute('position');
for(let i=0;i<hp.count;i++){
 const x=hp.getX(i),y=hp.getY(i),z=hp.getZ(i);
 const flow=y-x*.25+z*.12;
 const shade=.13+.30*bell(flow,.85,.07)+.10*(.5+.5*Math.cos(flow*81))*bell(flow,.84,.18);
 const color=new T.Color('#091927').lerp(new T.Color('#677c8d'),shade);
 hairColors.push(color.r,color.g,color.b);
}
hair.setAttribute('color',new T.Float32BufferAttribute(hairColors,3));

type Edge=(s:number)=>number;
function strip(parent:T.Object3D,material:T.Material){
 const count=36,coords=new Float32Array((count+1)*6),faces:number[]=[];
 for(let i=0;i<count;i++){const j=i*2;faces.push(j,j+1,j+2,j+1,j+3,j+2);}
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(coords,3).setUsage(T.DynamicDrawUsage));
 g.setIndex(faces);
 const m=mesh(g,material,parent);
 m.frustumCulled=false;
 return (center:number,width:number,upper:Edge,lower:Edge,offset:number)=>{
  for(let i=0;i<=count;i++){
   const t=i/count*2-1,x=center+t*width,a=upper(t),b=lower(t);
   coords.set([x,a,faceZ(x,a)+offset,x,b,faceZ(x,b)+offset],i*6);
  }
  g.attributes.position.needsUpdate=true;g.computeVertexNormals();
 };
}
const sclera=mat('#bdcad2',.30),irisOuter=mat('#193747',.27),irisInner=mat('#49868c',.30);
const pupil=mat('#050d15',.18),brow=mat('#182733',.63),lash=mat('#263441',.49);
const lip=mat('#916c64',.49),mouthShadow=mat('#261622',.68),teeth=mat('#f5e4d7',.40);
const gleam=new T.MeshBasicMaterial({color:'#d0e8ff'});
function eye(parent:T.Object3D,sign:number){
 const white=strip(parent,sclera),outline=strip(parent,lash);
 const rings=[strip(parent,irisOuter),strip(parent,irisInner),strip(parent,pupil),strip(parent,gleam)];
 const eyebrow=strip(parent,brow);
 return (pose:RobotPose)=>{
  const blink=sign<0?pose.blink:pose.trailingBlink??pose.blink;
  const aperture=Math.max(.016,blink*Math.min(1.08,Math.max(.53,pose.face.eyeOpen)));
  const center=sign*.312,y=.138,half=.216;
  const shape=(t:number)=>Math.max(0,1-t*t)**.63;
  const base=(t:number)=>y+sign*t*.018;
  const top=(t:number)=>base(t)+shape(t)*.083*aperture;
  const bottom=(t:number)=>base(t)-shape(t)*.053*aperture;
  white(center,half,top,bottom,.017);
  outline(center,half,t=>top(t)+shape(t)*.013,t=>top(t)-.004,.026);
  const gazeX=Math.max(-.035,Math.min(.035,pose.motion.gazeX*.08+.008));
  const gazeY=Math.max(-.018,Math.min(.018,pose.motion.gazeY*.07));
  const roundInEye=(index:number,x:number,cy:number,r:number,flat:number,z:number)=>{
   const clip=(t:number,val:number)=>{
    const at=(x+t*r-center)/half;
    return T.MathUtils.clamp(val,bottom(at)+.002,Math.max(bottom(at)+.002,top(at)-.003));
   };
   rings[index](x,r,t=>clip(t,cy+shape(t)*r*flat),t=>clip(t,cy-shape(t)*r*flat),z);
  };
  const ix=center+gazeX,iy=y+gazeY+.004;
  roundInEye(0,ix,iy,.076,.95,.029);roundInEye(1,ix,iy,.057,.94,.034);
  roundInEye(2,ix,iy,.031,1.07,.040);roundInEye(3,ix-.021,iy+.029,.013,.8,.047);
  const lift=Math.max(-.06,Math.min(.10,(sign<0?pose.face.browLeft:pose.face.browRight)*.060));
  const arch=(t:number)=>.325+lift+.050*shape(t)+sign*t*.016-sign*t*.014*pose.face.browPinch;
  eyebrow(center,.244,t=>arch(t)+.029*shape(t),t=>arch(t)-.011*shape(t),.024);
 };
}
function mouth(parent:T.Object3D){
 const cavity=strip(parent,mouthShadow),upperLip=strip(parent,lip),lowerLip=strip(parent,lip),upperTeeth=strip(parent,teeth);
 return (pose:RobotPose)=>{
  const opening=pose.mouthOpen?Math.min(.123,pose.mouthAmplitude*.016):.001;
  const rounded=pose.viseme==='o'||pose.viseme==='u';
  const half=(rounded?.188:.248)+Math.min(.017,pose.mouthAmplitude*.002);
  const smile=(pose.face.cornerLeft+pose.face.cornerRight)*.028;
  const width=(t:number)=>Math.max(0,1-t*t)**.75;
  const middle=(t:number)=>-.443+smile*t*t+pose.face.asymmetry*.016*t;
  const a=(t:number)=>middle(t)+opening*.30*width(t);
  const b=(t:number)=>middle(t)-opening*.70*width(t);
  cavity(0,half,a,b,.022);
  upperLip(0,half,t=>a(t)+width(t)*(.018+.010*bell(Math.abs(t),.31,.15)),a,.028);
  lowerLip(0,half,b,t=>b(t)-width(t)*.023,.030);
  upperTeeth(0,Math.max(.001,half*.82),t=>a(.82*t)-.004*width(t),
   t=>a(.82*t)-Math.min(.026,opening*.34)*width(t),opening>.022?.032:-.055);
 };
}

const jacketProfile=[[-.38,.83,.55],[.25,.83,.54],[.78,.92,.57],[1.15,1.12,.57],[1.30,1.19,.50],[1.47,.94,.39],[1.57,.38,.325]];
const fabric=surface(36,58,(t,a)=>{
 const y=-.38+t*1.95,[w,d]=profile(jacketProfile,y);
 return {x:w*Math.sin(a),y,z:d*Math.cos(a)};
});
function suitPanel(parent:T.Object3D,points:number[][],material:T.Material,zOffset:number){
 const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
 const flat=new T.ShapeGeometry(shape).toNonIndexed();
 const source=flat.getAttribute('position'),coords:number[]=[],normals:number[]=[];
 // Tessellation follows the actual cloth surface. Large flat triangles
 // intersected the jacket along the inside edge of the lapels.
 const clothZ=(x:number,y:number)=>{
  const [w,d]=profile(jacketProfile,y);
  return d*Math.sqrt(Math.max(.18,1-(x/w)**2));
 };
 const emit=(x:number,y:number)=>{
  const step=.002,z=clothZ(x,y);
  coords.push(x,y,z+zOffset);
  const normal=new T.Vector3(clothZ(x-step,y)-clothZ(x+step,y),clothZ(x,y-step)-clothZ(x,y+step),2*step).normalize();
  normals.push(normal.x,normal.y,normal.z);
 };
 for(let i=0;i<source.count;i+=3){
  const n=11,x=source.getX(i),y=source.getY(i);
  const u=[(source.getX(i+1)-x)/n,(source.getY(i+1)-y)/n];
  const v=[(source.getX(i+2)-x)/n,(source.getY(i+2)-y)/n];
  const at=(a:number,b:number)=>emit(x+u[0]*a+v[0]*b,y+u[1]*a+v[1]*b);
  for(let a=0;a<n;a++)for(let b=0;a+b<n;b++){
   at(a,b);at(a+1,b);at(a,b+1);
   if(a+b+1<n){at(a+1,b);at(a+1,b+1);at(a,b+1);}
  }
 }
 flat.dispose();
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3));
 geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 return mesh(geometry,material,parent);
}

function fittedSleeve(scene:T.Scene, material:T.Material) {
 const rings=24, sides=28;
 const indices:number[]=[];
 for(let row=0;row<rings;row++)for(let side=0;side<sides;side++){
  const a=row*sides+side,b=row*sides+(side+1)%sides;
  indices.push(a,b,a+sides,b,b+sides,a+sides);
 }
 const geometry=new T.BufferGeometry();
 const position=new T.BufferAttribute(new Float32Array((rings+1)*sides*3),3).setUsage(T.DynamicDrawUsage);
 geometry.setAttribute('position',position);geometry.setIndex(indices);
 const coords=Array.from({length:(rings+1)*sides},(_,i)=>[(i%sides)/sides,Math.floor(i/sides)/rings]);
 geometry.setAttribute('uv',new T.Float32BufferAttribute(coords.flat(),2));
 const sleeve=mesh(geometry,material,scene);
 sleeve.frustumCulled=false;
 sleeve.castShadow=true;
 const point=new T.Vector3();
 return (inside:T.Vector3,shoulder:T.Vector3,elbow:T.Vector3,wrist:T.Vector3)=>{
  const line=new T.CatmullRomCurve3([inside,shoulder,elbow,wrist],false,'centripetal');
  const {normals,binormals}=line.computeFrenetFrames(rings,false);
  for(let row=0;row<=rings;row++){
   const t=row/rings;line.getPointAt(t,point);
   const radius=(.264-.102*t+.016*Math.exp(-((t-.55)**2)/.026))*(.67+.33*smooth(t/.16));
   for(let side=0;side<sides;side++){
    const theta=2*Math.PI*side/sides;
    const a=Math.cos(theta)*radius,b=Math.sin(theta)*radius*.94;
    const n=normals[row],m=binormals[row];
    position.setXYZ(row*sides+side,point.x+a*n.x+b*m.x,point.y+a*n.y+b*m.y,point.z+a*n.z+b*m.z);
   }
  }
  position.needsUpdate=true;geometry.computeVertexNormals();
 };
}

function portraitTailoring(parent:T.Group, reference:HeadReference){
 const shape=fabric.clone();
 const positions=shape.getAttribute('position');
 const uv=new Float32Array(positions.count*2);
 const [w,h]=reference.scan.size;
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i);
  const y=positions.getY(i);
  // Crop above both photographed hands; in the rig only the articulated
  // foreground meshes can put fingers above the table.
  const py=T.MathUtils.clamp(1120-y*329,610,1118);
  const allowed=py<690?289:py<790?319:338;
  const px=568+T.MathUtils.clamp(x*267,-allowed,allowed);
  uv.set([px/w,1-py/h],i*2);
 }
 shape.setAttribute('uv',new T.BufferAttribute(uv,2));
 const tailored=new T.MeshBasicMaterial({map:reference.portrait,toneMapped:false,side:T.DoubleSide});
 mesh(shape,tailored,parent).castShadow=true;
}

function weave(reference:HeadReference){
 const tile=document.createElement('canvas');
 tile.width=tile.height=128;
 const brush=tile.getContext('2d')!;
 brush.filter='brightness(1.58) saturate(1.12)';
 brush.drawImage(reference.portrait.image,270,825,128,128,0,0,128,128);
 const texture=new T.CanvasTexture(tile);
 texture.colorSpace=T.SRGBColorSpace;
 texture.anisotropy=4;
 return texture;
}

export function createAlexStudio(scene:T.Scene, reference?:HeadReference){
 scene.add(new T.HemisphereLight('#cee5ff','#6f6279',1.43));
 function light(color:string,intensity:number,x:number,y:number,z:number){
  const lamp=new T.DirectionalLight(color,intensity);
  lamp.position.set(x,y,z);scene.add(lamp);
  return lamp;
 }
 const key=light('#ffe9d4',reference?1.72:2.25,-3,5,6);
 light('#95bdff',reference?1.24:1.52,5,4,-3);light('#bfd8ff',.47,4,1,5);
 if(reference){
  key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:1,far:16});
  key.shadow.normalBias=.018;
 }

 const body=new T.Group();scene.add(body);
 const fabricMap=reference?weave(reference):undefined;
 const darkFabric=reference?new T.MeshPhysicalMaterial({
  color:'#e6e9eb',map:fabricMap,emissiveMap:fabricMap,emissive:'#9badbb',emissiveIntensity:.60,
  roughness:.89,sheen:.24,sheenColor:'#56656f',
 }):jacket;
 if(reference)darkFabric.side=T.DoubleSide;
 if(reference){
  portraitTailoring(body,reference);
 }else{
  mesh(fabric,darkFabric,body);
  suitPanel(body,[[-.32,1.52],[-.33,1.29],[-.16,.53],[0,.19],[.23,.55],[.32,1.31],[.28,1.52]],ivory,.014);
  for(const s of [-1,1]){
   const points=[ [.31,1.555],[.71,1.396],[.51,1.184],[.59,1.096],[.18,.49],[.07,.30],[.18,.99] ];
   suitPanel(body,points.map(([x,y])=>[x*s,y]),lapel,.035);
  }
 }
 const badge=mesh(new T.BoxGeometry(.15,.020,.026),blue,body);
 badge.position.set(-.56,1.02,.503);badge.rotation.z=.11;
 badge.visible=!reference;

 const neck=new T.Group();scene.add(neck);
 const neckMaterial=reference?mat('#39363c',.59,.32):black;
 mesh(new T.CylinderGeometry(.216,.247,.64,32),neckMaterial,neck);
 for(let i=0;i<3;i++){
  const rim=mesh(new T.TorusGeometry(.227+i*.004,.011,10,42),reference?neckMaterial:titanium,neck);
  rim.rotation.x=Math.PI/2;rim.position.y=.16-i*.115;
 }
 const collar=mesh(new T.CylinderGeometry(.246,.295,.114,44),ivory,body);
 collar.position.set(0,1.525,.108);
 collar.visible=!reference;

 const head=new T.Group();scene.add(head);
 head.scale.set(reference?.88:.94,reference?.91:.96,.95);
 let headAct:(pose:RobotPose)=>void;
 if(reference){
  headAct=referenceHead(head,reference);
 }else{
  mesh(skull,faceMaterial,head);
  mesh(hair,new T.MeshStandardMaterial({vertexColors:true,roughness:.31,metalness:.31}),head);
  for(const s of [-1,1]){
   oval(head,black,s*.714,.043,-.010,.103,.228,.150);
   oval(head,titanium,s*.762,.052,.009,.069,.196,.123);
   oval(head,blue,s*.825,.064,.018,.012,.091,.015);
   oval(head,black,s*.826,-.048,.006,.009,.014,.027);
  }
  const eyes=[eye(head,-1),eye(head,1)],talk=mouth(head);
  headAct=pose=>{eyes.forEach(apply=>apply(pose));talk(pose);};
 }
 const porcelain=reference?mat('#bf9e7d',.42,.03):ceramicSegment;
 const articulatedJoint=reference?mat('#9a806a',.57):ivory;
 const limbs=[-1,1].map(()=>({
  tailored:reference?fittedSleeve(scene,darkFabric):undefined,
  upper:mesh(new T.CylinderGeometry(.26,.218,1,24),jacket,scene),
  lower:mesh(new T.CylinderGeometry(.167,.227,1,24),jacket,scene),
  shoulder:oval(scene,darkFabric,0,0,0,.252,.208,.237),
  elbow:oval(scene,jacket,0,0,0,.215,.205,.205),
  cuff:mesh(tube,titanium,scene),
  palm:oval(scene,porcelain,0,0,0,1,1,1),
  digits:Array.from({length:5},()=>Array.from({length:3},(_,index)=>({
   bone:mesh(reference?fingerShell:tube,porcelain,scene),
   joint:oval(scene,reference&&index===2?porcelain:articulatedJoint,0,0,0,1,1,1),
  }))),
 }));
 if(reference)for(const limb of limbs){
  for(const old of [limb.upper,limb.lower,limb.shoulder,limb.elbow])old.visible=false;
  limb.palm.castShadow=true;
  for(const digit of limb.digits)for(const {bone,joint} of digit){bone.castShadow=true;joint.castShadow=true;}
 }

 const desk=new T.Group();scene.add(desk);
 const deck=reference?mat('#292124',.72):mat('#101e32',.33,.39),edge=reference?deck:mat('#3b5067',.29,.51);
 // The desk has a single horizontal contact plane beneath the rig's resting cuffs.
 const panel=mesh(new RoundedBoxGeometry(5.24,.105,2.76,3,.045),deck,desk);
 panel.position.set(0,-.135,.93);
 panel.receiveShadow=true;
 const strip=mesh(new RoundedBoxGeometry(5.08,.019,.016,2,.006),blue,desk);
 strip.position.set(0,-.120,2.316);
 const fascia=mesh(new RoundedBoxGeometry(5.22,.45,.094,3,.044),edge,desk);
 fascia.position.set(0,-.394,2.274);
 const pad=mesh(new RoundedBoxGeometry(4.18,.019,1.55,2,.008),mat('#111b2a',.84),desk);
 pad.position.set(0,-.083,1.07);
 strip.visible=pad.visible=!reference;
 const mic=new T.Group();desk.add(mic);mic.position.set(-1.92,-.074,1.12);
 oval(mic,black,0,-.006,0,.265,.033,.215);
 const micArm=mesh(tube,titanium,mic);
 connect(micArm,new T.Vector3(0,.027,0),new T.Vector3(.205,.51,.04),.035);
 const capsule=new T.Group();mic.add(capsule);
 capsule.position.set(.242,.595,.054);capsule.rotation.z=-.43;
 const shell=mesh(new T.CapsuleGeometry(.102,.24,8,22),black,capsule);
 for(let i=0;i<7;i++){
  const cut=mesh(new T.TorusGeometry(.102,.006,8,26),i===6?blue:titanium,capsule);
  cut.position.y=.104-i*.031;cut.rotation.x=Math.PI/2;
 }
 shell.position.y=.018;
 mic.visible=!reference;

 const stage={yaw:0,point:(p:Point)=>p,rotate:(p:Point)=>p};
 return (pose:RobotPose)=>{
  const current=studioActorStageView(pose,stage);
  const at=(p:Point)=>world(current.point(p));
  const frame=adultHeadFrame(pose,true);
  head.position.copy(at({x:frame.x,y:frame.y+3,z:12}));
  head.rotation.set(pose.acting.pitch*.88,pose.acting.yaw*1.06+(reference?.035:.075),-frame.angle,'YXZ');
  neck.position.copy(at({x:frame.x*.76,y:reference?261:254,z:reference?-8:11}));
  neck.rotation.z=-frame.angle*.5;
  body.position.copy(at({x:0,y:419,z:0}));
  body.rotation.set(-(pose.motion.chestLean??0)*(reference?.84:.31),(pose.motion.chestTurn??0)*(reference?1.2:.56),
   reference?-(pose.motion.chestTilt??0)*.63:-pose.motion.torso*.68);
  if(reference){
   body.scale.set(1+(pose.motion.chestLean??0)*.20,1+pose.breath*.004,1);
  }
  headAct(pose);
  const arms=adultPresenterArms(pose,'desk','anatomical');
  const hands=adultPresenterHands(pose,'desk','anatomical');
  for(const [i,arm] of arms.entries()){
   const m=limbs[i],hand=hands[i],frame=hand.wristFrame!;
   const s=at(arm.shoulder),baseElbow=at(arm.elbow),baseWrist=at(arm.wrist);
   const underside=reference?Math.min(
    at(hand.project(0,15,6)).y,at(hand.project(0,15,-6)).y,
    ...hand.digits.flatMap(digit=>digit.joints.map((point,j)=>at(point).y-digit.radii[j]*.0088)),
   ):deskSurface;
   // Translate the whole hand out of the tabletop. Reshape the elbow bend
   // around that fixed-length chain without scaling any hand segment.
   const contactLift=reference?Math.max(0,deskSurface+.001-underside):0;
   const handAt=(point:Point)=>at(point).addScaledVector(unit,contactLift);
   const e=contactLift>0?elbowForSupport(s,baseElbow,baseWrist,handAt(arm.wrist)):baseElbow;
   const w=handAt(frame.cuff),joint=handAt(frame.joint);
   m.shoulder.position.copy(s);m.elbow.position.copy(e);
   connect(m.upper,e,s,1,.95);connect(m.lower,e,w,1,.92);
   m.tailored?.(s.clone().lerp(at({x:0,y:arm.shoulder.y-4,z:arm.shoulder.z}),.31),s,e,w);
   connect(m.cuff,w,joint,.145,.121);
   const center=handAt(hand.project(0,15));
   const across=handAt(hand.project(1,15)).sub(center).normalize();
   const forward=handAt(hand.project(0,16)).sub(center).normalize();
   const normal=across.clone().cross(forward).normalize();
   m.palm.position.copy(center);
   m.palm.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(across,forward,normal));
   m.palm.scale.set(.147,.206,.069);
   hand.digits.forEach((digit,j)=>m.digits[j].forEach(({bone,joint:knuckle},k)=>{
    const a=handAt(digit.joints[k]),b=handAt(digit.joints[k+1]),radius=digit.radii[k]*.0088;
    connect(bone,a,b,radius,radius*.88);knuckle.position.copy(b);
    knuckle.scale.setScalar(digit.radii[k+1]*(reference?.0081:.0093));
   }));
  }
 };
}
