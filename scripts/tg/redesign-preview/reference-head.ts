import * as T from 'three';
import type {RobotPose} from '@conclavia/avatar-kit/characters/robot';

export type HeadScan = {
  size: [number,number];
  nodes: [number,number,number][];
  indices: number[];
  rim: number[];
  upper: number[];
  lower: number[];
  donor: [number,number][];
};
export type HeadReference = {scan:HeadScan; portrait:T.Texture<HTMLImageElement>; vowel:T.Texture<HTMLImageElement>};

const pitch = .00425;
const cx = 568;
const cy = 260;
const iris = [[33,133,159,145],[362,263,386,374]];
const clamp = (x:number) => T.MathUtils.clamp(x,0,1);
const fade = (x:number) => {const t=clamp(x);return t*t*(3-2*t);};

function geometry(data:number[], uv:number[], indices:number[]) {
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(data,3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  return g;
}

export function referenceHead(group:T.Group, reference:HeadReference) {
  const {scan,portrait,vowel} = reference;
  const {nodes,indices,rim,upper,lower,donor,size:[width,height]} = scan;
  const map = new T.MeshBasicMaterial({map:portrait,side:T.DoubleSide,toneMapped:false});
  const positions = nodes.flatMap(([x,y,z])=>[(x-cx)*pitch,(cy-y)*pitch,z]);
  const uv = nodes.flatMap(([x,y])=>[x/width,1-y/height]);
  const mesh = new T.Mesh(geometry(positions,uv,indices),map);
  mesh.frustumCulled = false;
  group.add(mesh);

  // Close the scan around the camera-facing volume. The rim carries the
  // existing colors, so a modest three-quarter move retains the identity.
  const rimPositions = rim.flatMap(i=>positions.slice(i*3,i*3+3));
  const rimUV = rim.flatMap(i=>uv.slice(i*2,i*2+2));
  const cap: number[] = [];
  for(let i=0;i<rim.length;i++) {
    const next=(i+1)%rim.length;
    cap.push(i,next,i+rim.length,next,next+rim.length,i+rim.length);
  }
  const back = new T.Mesh(geometry([
    ...rimPositions,
    ...rim.flatMap(i=>[positions[i*3]*.77,positions[i*3+1]*.93,-.32]),
  ],[...rimUV,...rimUV],cap),map);
  group.add(back);
  const corners = upper.length;
  const faces = Array.from({length:corners-1},(_,i)=>[i,i+1,i+corners,i+1,i+corners+1,i+corners]).flat();
  const lips = new T.Mesh(geometry(new Array(corners*6).fill(0),donor.flatMap(([x,y])=>[x,1-y]),faces),
    new T.MeshBasicMaterial({map:vowel,side:T.DoubleSide,toneMapped:false}));
  lips.frustumCulled = false;
  group.add(lips);

  const lid = iris.map(([a,b,u,l])=>{
    const [x,y]=nodes[a], [xx,yy]=nodes[b];
    return {
      x:(x+xx)/2, y:(y+yy)/2+1,
      slope:(yy-y)/(xx-x), width:xx-x,
      height:nodes[l][1]-nodes[u][1],
    };
  });
  const pos = mesh.geometry.getAttribute('position');
  const inner = lips.geometry.getAttribute('position');
  const [mouthX,mouthY] = nodes[13];
  return (pose:RobotPose)=>{
    const jaw = pose.mouth.opening;
    for (let i=0;i<nodes.length;i++) {
      const [x,y,z] = nodes[i];
      let dy = 0;
      for (let eye=0;eye<lid.length;eye++) {
        const q=lid[eye];
        const from = y-(q.y+q.slope*(x-q.x));
        const a = eye===0 ? pose.blink : pose.trailingBlink ?? pose.blink;
        const l = fade(1-(Math.abs(from)-q.height*.55)/11);
        dy -= from*(1-a)*.94*l*fade(1-(Math.abs(x-q.x)-q.width*.22)/(q.width*.42));
        const brow = eye===0 ? pose.face.browLeft : pose.face.browRight;
        dy -= fade(1-Math.hypot((x-q.x)/54,(y-q.y+31)/22))*brow*8;
      }
      const along = x-mouthX, below=y-mouthY;
      const lip = fade(1-(Math.abs(along)-20)/53)*fade(1-(Math.abs(below)-6)/39);
      dy += jaw*.62*lip*clamp((below+7)/20);
      dy += jaw*.52*fade(1-Math.hypot(along/78,(below-53)/67));
      dy -= pose.mouth.curve*.9*lip*Math.min(1,Math.abs(along)/48);
      const dx = along*lip*(pose.mouth.halfWidth-12)*.038;
      pos.setXYZ(i,(x+dx-cx)*pitch,(cy-y-dy)*pitch,z);
    }
    pos.needsUpdate=true;
    lips.visible=jaw>.28;
    if(!lips.visible) return;
    for(let i=0;i<corners;i++){
      const u=upper[i], l=lower[i];
      const shape=Math.sin(Math.PI*i/(corners-1))**.82;
      const base=.5*(pos.getY(u)+pos.getY(l));
      const depth=.5*(pos.getZ(u)+pos.getZ(l))+.012;
      const round=pose.viseme==='o'||pose.viseme==='u';
      inner.setXYZ(i,pos.getX(u),base+jaw*shape*pitch*(round ? .73 : .44),depth);
      inner.setXYZ(i+corners,pos.getX(l),base-jaw*shape*pitch*(round ? 1.53 : 1.82),depth);
    }
    inner.needsUpdate=true;
  };
}
