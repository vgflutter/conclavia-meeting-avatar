import { advanceRobotPose, type RobotPose } from '@conclavia/avatar-kit/characters/robot';
import { tgPromoFrameAt } from '@conclavia/avatar-kit/formats/tg';
import { dailySeatedStudioVideoIdentity, dailySeatedStudioYaw } from '../../../src/components/tg/daily-seated-studio-video-identity';
import { dailyStudioVideoIdentity } from '../../../src/components/tg/daily-studio-video-identity';
import { DAILY_SEATED_STUDIO_STYLE, dailyStudioStyle } from '../../../src/lib/tg/bookend-revision';
import { dailyProductionRenderOptions } from '../../../src/lib/tg/daily-render-profile';
import { dailyRenderSequence } from '../../../src/lib/tg/daily-render-sequence';
import { bindAlexMotion } from './alex-retarget';
import { articulations, joinedFrontPoint } from './articulated-motion';
import { seatedBody, type Arm, type Point } from './body-motion';
import { deskSupportAt, planDeskSupport } from './desk-support';
import { advanceHandMotion, fixedHand, handMotionAt, type HandLock, type HandMotion, type HandTravel } from './hand-lock';
import { handMesh, poseHandMesh } from './hand-mesh';
import { phraseMotionAt, phraseBreaths } from './phrase-breath';
import { lidDisplacement, measuredLids, portraitExpression } from './face-motion';
import { seatedDirectionAt, seatedScore, seatLimb } from './seated-direction';
import { portraitSpeechTrack } from './speech-motion';

type Angle = 'front' | 'angle';
type Layout = 'portrait' | 'landscape';
type Shot = { angle: Angle; label: string; headline?: string };
type Plate = {
  angle: Angle;
  width: number;
  height: number;
  points: Point[];
  indices: number[];
  hands: Point[][];
  arms?: [Arm, Arm];
};
type Calibration = {
  plates: Plate[];
  mouth: { atlas: Point[]; upper: number[]; lower: number[] };
  gesture?: {
    rest: Point[]; raised: Point[]; indices: number[];
    bounds: [number, number, number, number];
    silhouettes: [Point[], Point[]];
    handLock?: HandLock;
  } | null;
};
type Manifest = Parameters<typeof dailyRenderSequence>[0];
type Timeline = Parameters<typeof dailyProductionRenderOptions>[1];
type Mesh = {
  position: Float32Array;
  input: WebGLVertexArrayObject;
  coordinates: WebGLBuffer;
  texture: WebGLTexture;
  peak?: WebGLTexture;
  count: number;
};

const unit = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => { const t = unit(n); return t * t * (3 - 2 * t); };
const influence = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
  ease(1 - Math.hypot((x - cx) / rx, (y - cy) / ry));
const image = async (url: string) => {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
};
const vertexSource = `#version 300 es
layout(location=0) in vec2 p;
layout(location=1) in vec2 source;
layout(location=2) in vec2 raised;
out vec2 uv;
out vec2 raisedUV;
void main() {
  uv=source;
  raisedUV=raised;
  gl_Position=vec4(2.0*p.x-1.0,1.0-2.0*p.y,0.0,1.0);
}`;
const fragmentSource = `#version 300 es
precision highp float;
in vec2 uv;
in vec2 raisedUV;
uniform sampler2D plate;
uniform sampler2D raisedPlate;
uniform sampler2D silhouettes;
uniform float phase;
uniform float opacityScale;
uniform int layer;
uniform vec4 bounds;
uniform float handEdge;
uniform bool slowShadow;
uniform vec4 contact;
uniform vec4 seatedContacts[2];
out vec4 color;
float handShadow(float x, float lift) {
  vec2 offset=(uv-vec2(x,.918))/vec2(.141+lift*.084,.025+lift*.026);
  return exp(-dot(offset,offset)*1.82)*mix(.34,.083,lift);
}
float seatedShadow(vec4 hand) {
  float lift=hand.w;
  vec2 broad=(uv-vec2(mix(hand.x,hand.y,.53),hand.z-.008+lift*.013))
    /vec2(.111+lift*.045,.023+lift*.017);
  vec2 tips=(uv-vec2(hand.y,hand.z))/vec2(.066,.011);
  return exp(-dot(broad,broad)*1.8)*mix(.25,.075,lift)
    +exp(-dot(tips,tips)*1.6)*.25*(1.0-smoothstep(0.0,.25,lift));
}
void main() {
  vec4 rest=texture(plate,uv);
  if (layer==0 || layer==5) { color=vec4(rest.rgb,rest.a*opacityScale); return; }
  if (layer==6) {
    vec2 elbow=(uv-vec2(.163,.902))/vec2(.21,.019);
    float shadow=handShadow(contact.x,contact.y)+handShadow(contact.z,contact.w)
      +exp(-dot(elbow,elbow)*1.55)*.26;
    color=vec4(rest.rgb*(1.0-shadow),rest.a);
    return;
  }
  if (layer==7) {
    float shadow=seatedShadow(seatedContacts[0])+seatedShadow(seatedContacts[1]);
    color=vec4(rest.rgb*(1.0-shadow),rest.a);
    return;
  }
  if (layer==3) {
    float actor=texture(silhouettes,uv).r;
    // At desk height keep the original table/hand contact. The arm accent is
    // composited over this pass with its own matte and shadow.
    color=vec4(rest.rgb,mix(actor,1.0,smoothstep(.774,.811,uv.y)));
    return;
  }
  vec2 distance=min(uv-bounds.xy,bounds.zw-uv);
  float blendEdge=smoothstep(0.04,0.19,uv.x)
    * smoothstep(0.0,0.025,bounds.z-uv.x) * smoothstep(0.0,0.022,distance.y);
  vec2 coverage=texture(silhouettes,uv).rg;
  if (layer==1) {
    // Use the unobstructed tabletop from the lifted pose at native coordinates.
    float uncovered=smoothstep(.035,.22,coverage.r)*(1.0-smoothstep(.09,.60,coverage.g));
    float desk=smoothstep(.892,.911,uv.y)*(1.0-smoothstep(.955,.993,uv.y));
    float underHand=smoothstep(.35,.43,uv.x) * (1.0-smoothstep(.77,.83,uv.x));
    float falloff=slowShadow?smoothstep(.015,.46,phase):smoothstep(.0,.18,phase);
    float restoration=max(uncovered,desk*underHand*falloff)
      *(1.0-smoothstep(.08,.75,coverage.g));
    color=vec4(texture(raisedPlate,uv).rgb,blendEdge*restoration);
    return;
  }
  // The rest silhouette defines one continuous shape. The second texture
  // contributes only where the lifted sleeve covers the matching UV.
  float inRaised=smoothstep(.45,.87,texture(silhouettes,raisedUV).g);
  float ceramic=smoothstep(.057,.11,rest.r-rest.b)*smoothstep(.21,.38,rest.r);
  float hand=smoothstep(.40,.47,uv.x);
  float opacity=blendEdge*coverage.r*mix(1.0,ceramic,hand);
  if (layer==4) {
    // The moving hand is always sampled from exactly the same portrait.
    color=vec4(rest.rgb,opacity*smoothstep(handEdge,handEdge+.023,uv.x));
    return;
  }
  float fitted=inRaised;
  if (handEdge>=0.0) {
    fitted*=1.0-smoothstep(handEdge-.024,handEdge+.005,uv.x);
    opacity*=1.0-smoothstep(handEdge+.023,handEdge+.038,uv.x);
  }
  color=vec4(mix(rest.rgb,texture(raisedPlate,raisedUV).rgb,phase*fitted),opacity);
}`;

function paintMeshes(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true, preserveDrawingBuffer: true });
  if (!context) throw Error('WebGL2 is required to render the plates');
  const gl = context;
  const shader = (type: number, source: string) => {
    const part = gl.createShader(type)!;
    gl.shaderSource(part, source);
    gl.compileShader(part);
    if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part) ?? 'Shader failed');
    return part;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) ?? 'Program failed');
  gl.useProgram(program);
  gl.viewport(0, 0, width, height);
  gl.uniform1i(gl.getUniformLocation(program,'plate'),0);
  gl.uniform1i(gl.getUniformLocation(program,'raisedPlate'),1);
  gl.uniform1i(gl.getUniformLocation(program,'silhouettes'),2);
  const phaseUniform = gl.getUniformLocation(program,'phase');
  const opacityUniform = gl.getUniformLocation(program,'opacityScale');
  const layerUniform = gl.getUniformLocation(program,'layer');
  const boundsUniform = gl.getUniformLocation(program,'bounds');
  const handEdgeUniform = gl.getUniformLocation(program,'handEdge');
  const slowShadowUniform = gl.getUniformLocation(program,'slowShadow');
  const contactUniform = gl.getUniformLocation(program,'contact');
  const seatedContactsUniform = gl.getUniformLocation(program,'seatedContacts[0]');

  function textureFrom(img: TexImageSource) {
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  function create(img: HTMLImageElement, uv: Point[], indices: number[], raised?: { image: HTMLImageElement; uv: Point[] }): Mesh {
    const input = gl.createVertexArray()!;
    const coordinates = gl.createBuffer()!;
    const position = new Float32Array(uv.length * 2);
    gl.bindVertexArray(input);
    gl.bindBuffer(gl.ARRAY_BUFFER, coordinates);
    gl.bufferData(gl.ARRAY_BUFFER, position.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const [index, points] of [uv,raised?.uv].entries()) {
      if (!points) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points.flat()), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(index+1);
      gl.vertexAttribPointer(index+1, 2, gl.FLOAT, false, 0, 0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    const texture = textureFrom(img);
    const peak = raised && textureFrom(raised.image);
    return { position, input, coordinates, texture, peak, count: indices.length };
  }

  function draw(mesh: Mesh, effect?: {
    phase?: number; layer: 1 | 2 | 3 | 4 | 5 | 6 | 7; mask?: WebGLTexture;
    bounds?: NonNullable<Calibration['gesture']>['bounds'];
    handEdge?: number;
    slowShadow?: boolean;
    contact?: [number, number, number, number];
    seatedContacts?: number[];
    opacity?: number;
  }) {
    gl.bindVertexArray(mesh.input);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.coordinates);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.position);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mesh.texture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, mesh.peak ?? mesh.texture);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, effect?.mask ?? mesh.texture);
    gl.uniform1f(phaseUniform,effect?.phase ?? 0);
    gl.uniform1f(opacityUniform,effect?.opacity ?? 1);
    gl.uniform1i(layerUniform,effect?.layer ?? 0);
    gl.uniform1f(handEdgeUniform,effect?.handEdge ?? -1);
    gl.uniform1i(slowShadowUniform,effect?.slowShadow ? 1 : 0);
    if (effect?.contact) gl.uniform4fv(contactUniform, effect.contact);
    if (effect?.seatedContacts) gl.uniform4fv(seatedContactsUniform, effect.seatedContacts);
    if (effect) {
      if (effect.bounds) gl.uniform4fv(boundsUniform,effect.bounds);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    } else {
      gl.disable(gl.BLEND);
    }
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  return { canvas, create, draw, textureFrom };
}

const browPoints = [
  [46, 53, 52, 65, 55, 70, 63, 105, 66, 107],
  [285, 295, 282, 283, 276, 336, 296, 334, 293, 300],
];
const irisGroups = [[468, 469, 470, 471, 472], [473, 474, 475, 476, 477]];
const eyeCorners = [[33, 133], [362, 263]];
const fingertipIndices = [8, 12, 16, 20];

function deform(plate: Plate, pose: RobotPose, output: Float32Array, body: ReturnType<typeof seatedBody>,
  keepNearHand = false, lids?: ReturnType<typeof measuredLids>, glance = 0, faceOnly = false,
  expression?: ReturnType<ReturnType<typeof portraitExpression>>) {
  const { points, hands, width, height } = plate;
  const { acting, face, motion, mouth } = pose;
  const [headX, headY] = points[168];
  const [mouthX, mouthY] = points[13];
  const halfMouth = (points[291][0] - points[61][0]) / 2;
  const lipSlope = (points[291][1] - points[61][1]) / (2 * halfMouth);
  const headTurn = acting.tilt * .63;
  const headSlide = acting.yaw * 34 + motion.shift * .36 + (body?.neck[0] ?? 0)*.79;
  const headDrop = acting.pitch * 76 + acting.downcast * 10 - acting.lean * 41 + (body?.neck[1] ?? 0)*.82;
  const breath = pose.breath * 1.15;
  const eyes = eyeCorners.map(([a, b], side) => {
    const [x1, y1] = points[a];
    const [x2, y2] = points[b];
    const blink = expression?.eyelids[side] ?? (side === 0 ? pose.blink : pose.trailingBlink ?? pose.blink);
    const lid = side === 0 ? face.lowerLidLeft : face.lowerLidRight;
    return {
      x: (x1 + x2) / 2, y: (y1 + y2) / 2, width: x2 - x1,
      slope: (y2 - y1) / (x2 - x1), blink, lid,
    };
  });
  const wrists = (keepNearHand ? [] : hands).map((hand, side) => {
    const [x, y] = hand[0];
    const [knuckleX] = hand[9];
    const fingerSign = Math.sign(knuckleX - x);
    const gesture = side === 0 ? motion.right : motion.left;
    const curl = [gesture.indexCurl, gesture.middleCurl, gesture.ringCurl, gesture.littleCurl];
    const fingers = fingertipIndices.map((index, i) => ({ tip: hand[index], curl: curl[i] ?? gesture.curl }));
    return { x, y, centerX: x + fingerSign * 94, centerY: y + 36, fingerSign, gesture, fingers };
  });
  const opening = mouth.opening;
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    const edge = ease(Math.min(x, width-x) / 45) * ease(Math.min(y, height-y) / 26);
    const headWeight = ease(1 - (Math.abs(x - headX) - 176) / 86) * ease(1 - (y - 515) / 160);
    const chest = influence(x, y, width * .5, 714, width * .58, 419);
    const shoulder = (x < headX ? motion.shoulderRight : motion.shoulderLeft) * .42;
    const [bodyX,bodyY] = body?.at(x,y) ??
      [chest * motion.shift * .8,-chest * (breath + acting.lean*29 + shoulder)];
    let dx = faceOnly ? 0 : headWeight * (headSlide - (y-headY)*headTurn) + bodyX;
    let dy = faceOnly ? 0 : headWeight * (headDrop + (x-headX)*headTurn) + bodyY;
    if (expression) {
      const [u, v] = expression.displacement(i);
      dx += u;
      dy += v;
    }

    for (const [side, eye] of eyes.entries()) {
      const line = eye.y + (x-eye.x)*eye.slope + 1.8;
      const eyelidSpan = ease(1 - (Math.abs(x-eye.x) - eye.width*.21) / (eye.width*.42));
      const heightFromLid = y-line;
      const lidSpan = ease(1 - (Math.abs(heightFromLid) - 12) / 11);
      const upper = heightFromLid < 0;
      const squeeze = unit(1 - eye.blink + eye.lid*.20 - (face.eyeOpen-.74)*.15);
      if (lids) dy += lidDisplacement(lids[side],x,y,eye.blink);
      else dy -= heightFromLid * (upper ? .985 : .94) * squeeze * eyelidSpan * lidSpan;
      if (!expression && irisGroups[side].includes(i)) {
        dx += (motion.gazeX * 2.35 - glance*(plate.angle==='angle' ? 1.8 : .95)) * eye.blink;
        dy += (motion.gazeY * 2.6 + acting.downcast * 8 + glance*2.9) * eye.blink;
      }
      const [browX,browY] = points[browPoints[side][2]];
      const browWeight = browPoints[side].includes(i)
        ? 1 : influence(x,y,browX,browY,59,40) * .75;
      const brow = side === 0 ? face.browLeft : face.browRight;
      const distanceToNose = (x-headX) / 93;
      const innerWeight = 1 - unit(Math.abs(distanceToNose));
      dx -= browWeight * distanceToNose * face.browPinch * 3.6;
      dy -= browWeight * (brow * 7.5 + face.innerBrow * innerWeight * 5.7);
    }

    const alongLip = x-mouthX;
    const fromLip = y-mouthY-alongLip*lipSlope;
    const lipWeight = ease(1 - (Math.abs(alongLip) - halfMouth*.55)/(halfMouth*.84))
      * ease(1 - (Math.abs(fromLip)-10)/32);
    const jawWeight = influence(x, y, mouthX, mouthY+60, halfMouth*1.9, 104);
    dx += alongLip * (mouth.halfWidth - 12) * .047 * lipWeight;
    // The painted lip contour follows the lower jaw and the cheeks. The
    // actual opening is textured separately from the same character.
    dy += opening * (jawWeight*(expression ? 1.08 : .9) + lipWeight*unit((fromLip+7)/20)*.62);
    dy -= lipWeight * mouth.curve * Math.min(1, Math.abs(alongLip)/halfMouth) * 2.9;

    for (const wrist of wrists) {
      const { centerX, centerY, fingerSign, gesture } = wrist;
      const forearm = influence(x,y,wrist.x-fingerSign*55,wrist.y-31,157,103);
      const palm = ease(1-(Math.abs(x-centerX)-97)/73) * ease(1-(Math.abs(y-centerY)-48)/51);
      const contact = ease((y-(centerY+77))/-32);
      const follow = Math.max(palm, forearm*.55) * contact;
      const release = unit(gesture.reach*.65 + gesture.lift*.55);
      const support = ease(((x-wrist.x)*fingerSign-68)/160);
      // Keep the heel of each hand planted. The small horizontal accent is
      // strongest at the index/middle fingertips, then returns to contact.
      dx += follow * support * (fingerSign*((gesture.sweep ?? 0)*13 + release*4) + gesture.spread*4.5);
      dy -= follow * support * (release*5 + gesture.lift*10);
      for (const {tip, curl} of wrist.fingers) {
        const articulation = influence(x,y,tip[0],tip[1]-8,29,44) * follow * release;
        dy -= articulation * (1.8 + curl*3.5);
        dx -= articulation * curl * fingerSign * 3.4;
      }
    }
    output[i*2] = (x + dx*edge) / width;
    output[i*2+1] = (y + dy*edge) / height;
  }
}

function drawMouth(plate: Plate, pose: RobotPose, lip: Calibration['mouth'], surface: Mesh, atlas: Mesh,
  fitted = false, blend = 1) {
  const { height } = plate;
  const { opening } = pose.mouth;
  const count = lip.upper.length;
  const roundness = fitted ? unit((12-pose.mouth.halfWidth)/4)*.36
    : pose.viseme === 'u' ? .45 : pose.viseme === 'o' ? .25 : 0;
  const upperShare = (fitted ? .49 : .43) + roundness;
  const lowerShare = (fitted ? 1.56 : 1.78) - roundness * .6;
  for (let i = 0; i < count; i++) {
    const profile = Math.sin(Math.PI * i / (count - 1)) ** (fitted ? .94 : .82);
    const upper = lip.upper[i];
    const lower = lip.lower[i];
    const displacedY = (surface.position[upper*2+1] + surface.position[lower*2+1]) / 2;
    // Shared opening and width are sampled from the phoneme/PCM clock.
    // The narrow strip is pinned at both corners, so every sound keeps
    // the facial identity, with different opening for A, E, O/U and F/V.
    atlas.position[i*2] = surface.position[upper*2];
    atlas.position[(i+count)*2] = surface.position[lower*2];
    const upperRest = surface.position[upper*2+1], lowerRest = surface.position[lower*2+1];
    atlas.position[i*2+1] = upperRest + (displacedY - opening*profile*upperShare/height - upperRest)*blend;
    atlas.position[(i+count)*2+1] = lowerRest + (displacedY + opening*profile*lowerShare/height - lowerRest)*blend;
    // Give the photo and the lip insert the same moving boundary, keeping
    // the original lip texture outside the opening and the donor inside.
    if (fitted && upper!==lower) {
      surface.position[upper*2+1] = atlas.position[i*2+1];
      surface.position[lower*2+1] = atlas.position[(i+count)*2+1];
    }
  }
}

function positionGesture(mesh: Mesh, geometry: NonNullable<Calibration['gesture']>, phase: number,
  plate: Plate, body: ReturnType<typeof seatedBody>, travel?: HandTravel) {
  const lock = geometry.handLock;
  const fixed = lock && fixedHand(lock, phase, travel);
  const {width,height} = plate;
  for (const [i, point] of geometry.rest.entries()) {
    const raised = geometry.raised[i];
    const x = (point[0] + (raised[0]-point[0])*phase)*width;
    const y = (point[1] + (raised[1]-point[1])*phase)*height;
    const [dx,dy] = body?.at(x,y) ?? [0,0];
    const sleeve = ease((.49-x/width)/.23)*ease((.89-y/height)/.15)*ease((y/height-.61)/.10);
    let px=x+sleeve*dx, py=y+sleeve*dy;
    if (fixed && lock) {
      const restX = point[0]*width, restY = point[1]*height;
      const cuff = ease((restX-(lock.edge-30))/26);
      const [hx,hy] = fixed(restX,restY);
      px += (hx-px)*cuff;
      py += (hy-py)*cuff;
    }
    mesh.position[2*i] = px/width;
    mesh.position[2*i+1] = py/height;
  }
}

function positionHand(mesh: Mesh, rectangle: Point[], lock: HandLock, phase: number, plate: Plate, travel?: HandTravel) {
  const apply = fixedHand(lock,phase,travel);
  const {width,height} = plate;
  for (const [i, point] of rectangle.entries()) {
    const [x,y] = apply(point[0]*width,point[1]*height);
    mesh.position[2*i] = x/width;
    mesh.position[2*i+1] = y/height;
  }
}

function silhouetteTexture(width: number, height: number, outlines: [Point[], Point[]]) {
  const mask = document.createElement('canvas');
  mask.width = width;
  mask.height = height;
  const ctx = mask.getContext('2d', { alpha: false })!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0,0,width,height);
  ctx.globalCompositeOperation = 'lighter';
  ctx.filter = 'blur(1.4px)';
  for (const [i, [first, ...points]] of outlines.entries()) {
    ctx.fillStyle = i === 0 ? '#f00' : '#0f0';
    ctx.beginPath();
    ctx.moveTo(...first);
    for (const point of points) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fill();
  }
  return mask;
}

function fadeEdges(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(5,12,22,.24)');
  shade.addColorStop(.20, 'transparent');
  shade.addColorStop(.85, 'transparent');
  shade.addColorStop(1, 'rgba(5,12,22,.82)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
}

function paintHeadline(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  for (const [i, value] of lines.entries()) ctx.fillText(value, x, y+i*73, width);
}

async function prepare(manifest: Manifest, timing: Timeline, layout: Layout, scale = 1, refined = false,
  layered = false, study = false, followAlex = false) {
  const data: Calibration = await (await fetch('/calibration.json')).json();
  if (followAlex) data.plates = data.plates.filter(plate => plate.angle === 'front');
  const images = await Promise.all(data.plates.map(plate => image('/'+plate.angle+'.png')));
  const [donor, logo] = await Promise.all([image('/ah.png'), image('/brand/cdaily-white.svg')]);
  const [width, height] = [data.plates[0].width, data.plates[0].height];
  const renderer = paintMeshes(width, height);
  const surfaces = data.plates.map((plate, i) =>
    renderer.create(images[i], plate.points.map(([x,y]) => [x/width,y/height]), plate.indices));
  const studio = await Promise.all(data.plates.map(async plate => {
    if (layered) return undefined;
    if (!plate.arms) return undefined;
    const [set,matte] = await Promise.all([image('/'+plate.angle+'-studio.jpg'),image('/'+plate.angle+'-matte.png')]);
    const quad: Point[] = [[0,0],[1,0],[0,1],[1,1]];
    const background = renderer.create(set,quad,[0,1,2,1,3,2]);
    background.position.set(quad.flat());
    return {background,mask:renderer.textureFrom(matte)};
  }));
  const geometry = data.gesture;
  const angleImage = images[data.plates.findIndex(plate => plate.angle === 'angle')];
  const gesture = !layered && geometry && await (async () => {
    const raised = await image('/lift.png');
    const arm = renderer.create(angleImage,geometry.rest,geometry.indices,{ image:raised, uv:geometry.raised });
    const [x0,y0,x1,y1] = geometry.bounds;
    const rectangle: Point[] = [[x0,y0],[x1,y0],[x0,y1],[x1,y1]];
    const back = renderer.create(angleImage,rectangle,[0,1,2,1,3,2],{ image:raised, uv:rectangle });
    back.position.set(rectangle.flat());
    const mask = renderer.textureFrom(silhouetteTexture(width,height,geometry.silhouettes));
    const lock = geometry.handLock;
    const hand = lock && (() => {
      const [left,top,right,bottom] = lock.bounds;
      const uv: Point[] = [[left,top],[right,top],[left,bottom],[right,bottom]];
      return { uv, mesh:renderer.create(angleImage,uv,[0,1,2,1,3,2]) };
    })();
    return { arm, back, mask, hand };
  })();
  const plates = await Promise.all(data.plates.map(async plate => {
    if (!layered || (!study && plate.angle === 'front')) return undefined;
    if (!plate.arms || !plate.hands[0] || (plate.angle === 'front' && !plate.hands[1]))
      throw new Error('Missing painted joints for ' + plate.angle);
    const folder = plate.angle === 'front' ? '/layers/front/' : '/layers/';
    const [stage, desk, body, head, near] = await Promise.all([
      image(folder + 'stage.png'), image(folder + 'desk.png'),
      image(folder + (followAlex ? 'actor.png' : 'body.png')),
      followAlex ? undefined : image(folder + 'head.png'), image(folder + 'near.png'),
    ]);
    const quad: Point[] = [[0, 0], [1, 0], [0, 1], [1, 1]];
    const fixed = (img: HTMLImageElement) => {
      const mesh = renderer.create(img, quad, [0, 1, 2, 1, 3, 2]);
      mesh.position.set(quad.flat());
      return mesh;
    };
    const moving = (img: HTMLImageElement) =>
      renderer.create(img, plate.points.map(([x, y]) => [x / width, y / height]), plate.indices);
    const nearGrid = followAlex ? handMesh(width, height, 'near') : undefined;
    const farGrid = followAlex ? handMesh(width, height, 'far') : undefined;
    const foreground = (img: HTMLImageElement, grid?: ReturnType<typeof handMesh>) =>
      grid ? renderer.create(img, grid.points.map(([x, y]) => [x / width, y / height]), grid.indices) : moving(img);
    const far = plate.angle === 'front' ? foreground(await image(folder + 'far.png'), farGrid) : undefined;
    return { stage: fixed(stage), desk: fixed(desk), stageImage: stage,
      body: moving(body), head: head && moving(head), near: foreground(near, nearGrid), far, nearGrid, farGrid };
  }));
  const count = data.mouth.upper.length;
  const lipIndices = Array.from({ length: count-1 }, (_,i) => [i,i+1,i+count,i+1,i+count+1,i+count]).flat();
  const lip = renderer.create(donor, data.mouth.atlas, lipIndices);
  const options = dailyProductionRenderOptions(manifest, timing);
  const sequence = { ...dailyRenderSequence(manifest, options), words: options.words };
  if (followAlex) {
    const plans = new Map<string, ReturnType<typeof seatedScore>>();
    for (const cue of sequence.cues) {
      const original = cue.choreography;
      if (!original) continue;
      const plan = plans.get(original.key) ?? seatedScore(original);
      plans.set(original.key, plan);
      cue.choreography = plan;
    }
  }
  const breaths = refined ? phraseBreaths(options.words) : undefined;
  const speech = followAlex ? portraitSpeechTrack(sequence.cues, sequence.duration) : undefined;
  const lids = refined ? data.plates.map(plate=>measuredLids(plate.points)) : undefined;
  const faces = study ? data.plates.map(plate => portraitExpression(plate.points)) : undefined;
  const rests = study ? planDeskSupport(options.words, manifest.date, followAlex) : undefined;
  const alexPalette = followAlex
    ? (dailyStudioStyle(manifest.bookends?.revision) === DAILY_SEATED_STUDIO_STYLE
      ? dailySeatedStudioVideoIdentity : dailyStudioVideoIdentity).palette
    : undefined;
  const bindings = alexPalette && data.plates.map(plate => plate.arms
    && bindAlexMotion(plate.arms, plate.angle, alexPalette, plate.angle === 'angle' ? dailySeatedStudioYaw : 0));
  await Promise.all([document.fonts.load('650 30px Manrope'), document.fonts.load('620 64px Bricolage')]);

  const vertical = layout === 'portrait';
  const w = vertical ? 1080 : 1920;
  const h = vertical ? 1920 : 1080;
  const out = document.querySelector('canvas')!;
  out.width = Math.round(w * scale);
  out.height = Math.round(h * scale);
  const ctx = out.getContext('2d', { alpha: false })!;
  ctx.scale(scale, scale);
  ctx.imageSmoothingQuality = 'high';
  const backgrounds = vertical ? images.map((img, index) => {
    const layer = document.createElement('canvas');
    layer.width = w / 3;
    layer.height = h / 3;
    const painter = layer.getContext('2d')!;
    painter.filter = 'blur(16px) brightness(.30) saturate(.82)';
    painter.drawImage(plates[index]?.stageImage ?? img, -39, -16, layer.width+78, layer.height+32);
    return layer;
  }) : [];
  const editorialDate = new Intl.DateTimeFormat('it-IT',{dateStyle:'long',timeZone:'UTC'})
    .format(new Date(manifest.date+'T12:00:00Z'));
  let pose: RobotPose | undefined;
  let lift = 0;
  let handMotion: HandMotion | undefined;
  let farMotion: HandMotion | undefined;

  function advance(time: number, frame: ReturnType<typeof tgPromoFrameAt>, seated: boolean) {
    const dt = pose ? time-pose.seconds : 0;
    const next = advanceRobotPose(pose,frame.speaker,time,dt,false,
      alexPalette?.posture ?? (seated ? 'desk' : undefined), alexPalette?.headGeometry);
    pose = next;
    if (alexPalette) return next;
    const wrist = next.motion.right;
    const target = .70*ease(study ? (wrist.lift - .043) / .31 : (wrist.lift - .10) / .26);
    if (refined) {
      // A cue directed down to the desk travels less than an open
      // explanatory gesture. The original palm is shared by both.
      const accent = 1-.24*unit(wrist.pointDown ?? 0);
      handMotion = advanceHandMotion(handMotion,target*accent,dt);
      if (study) farMotion = advanceHandMotion(farMotion,
        .70 * ease((next.motion.left.lift - .043) / .31), dt);
    } else {
      lift += (target-lift)*(1-Math.exp(-dt/(target>lift ? .095 : .13)));
    }
    return next;
  }

  return (time: number, { angle, label, headline }: Shot, inspectPhase?: number) => {
    const index = data.plates.findIndex(plate => plate.angle === angle);
    const plate = data.plates[index];
    const frame = tgPromoFrameAt(sequence, time, vertical);
    if (!pose || time<pose.seconds || time-pose.seconds>.2) {
      pose = undefined;
      lift = 0;
      handMotion = undefined;
      farMotion = undefined;
      if (refined) {
        // Carry the preceding expression and gesture momentum into a cut.
        // These samples are for posing only and never enter the media.
        const frames = Math.min(alexPalette ? 150 : 25,Math.floor(time*50+1e-8));
        for (let i=frames;i>0;i--) {
          const earlier = Math.max(0,time-i/50);
          advance(earlier,tgPromoFrameAt(sequence,earlier,vertical),Boolean(plate.arms));
        }
      }
    }
    const actor = advance(time,frame,Boolean(plate.arms));
    const motion = handMotion && handMotionAt(handMotion);
    const far = farMotion && handMotionAt(farMotion);
    const layers = plates[index];
    const travel = inspectPhase === undefined ? motion?.travel : undefined;
    const phase = layers || (angle === 'angle' && gesture)
      ? inspectPhase === undefined ? motion?.phase ?? lift : unit(inspectPhase) : 0;
    const phrase = breaths && phraseMotionAt(breaths,time);
    const articulation = speech?.(time);
    const faceActor = articulation ? { ...actor, mouth: { ...actor.mouth, ...articulation },
      face: { ...actor.face, jawDrop: unit(articulation.opening / 10) * 5.5 } } : actor;
    const mouthOpacity = articulation ? ease((articulation.opening - .08) / 1.10) : 1;
    const mouthOpen = articulation ? mouthOpacity > 0 : actor.mouth.opening > .25;
    if (layers) {
      if (!plate.arms) throw new Error('Missing layered pose calibration');
      const support = rests && deskSupportAt(rests, time);
      const farPhase = far?.phase ?? 0;
      const direction = followAlex ? seatedDirectionAt(frame.speaker.performance) : undefined;
      let source = bindings?.[index]?.(actor);
      if (source && direction) {
        source = { ...source, limbs: [seatLimb(source.limbs[0], direction.weights[0], direction.gestures[0]),
          seatLimb(source.limbs[1], direction.weights[1], direction.gestures[1])] };
      }
      const joints = articulations(actor, plate.arms, plate.hands[0],
        phase, travel?.rotation ?? phase, phrase?.breath ?? 0, support && {
          view: angle, farHand: plate.hands[1], farPhase, farRoll: far?.travel.rotation ?? 0, support,
          source, headCenter: plate.points[168], joined: followAlex, nod: direction?.nod,
        });
      const transform = (mesh: Mesh, at: (x: number, y: number) => Point, rest?: Point[]) => {
        for (let i = 0; i < mesh.position.length / 2; i++) {
          const [x, y] = rest?.[i] ?? [mesh.position[i * 2] * width, mesh.position[i * 2 + 1] * height];
          const [u, v] = at(x, y);
          mesh.position[i * 2] = u / width;
          mesh.position[i * 2 + 1] = v / height;
        }
      };
      const expression = faces?.[index](faceActor, phrase?.glance ?? 0, support?.focus ?? 0);
      const face = layers.head ?? layers.body;
      deform(plate, faceActor, face.position, undefined, true, lids?.[index], phrase?.glance, true, expression);
      if (mouthOpen) drawMouth(plate, faceActor, data.mouth, face, lip, true, mouthOpacity);
      if (layers.head) {
        transform(layers.body, joints.body, plate.points);
        transform(layers.head, joints.head);
      } else {
        for (const [i, rest] of plate.points.entries()) {
          const original: Point = [face.position[i * 2] * width, face.position[i * 2 + 1] * height];
          const [x, y] = joinedFrontPoint(rest, original, joints.body, joints.head);
          face.position[i * 2] = x / width;
          face.position[i * 2 + 1] = y / height;
        }
      }
      if (layers.nearGrid) poseHandMesh(layers.nearGrid, joints.near, layers.near.position, width, height);
      else transform(layers.near, joints.near, plate.points);
      if (layers.far && joints.far) {
        if (layers.farGrid) poseHandMesh(layers.farGrid, joints.far, layers.far.position, width, height);
        else transform(layers.far, joints.far, plate.points);
      }
      renderer.draw(layers.stage);
      renderer.draw(layers.body, { layer: 5 });
      if (layers.head) renderer.draw(layers.head, { layer: 5 });
      if (mouthOpen) {
        transform(lip, (x, y) => followAlex
          ? joinedFrontPoint([x, y], [x, y], joints.body, joints.head) : joints.head(x, y));
        renderer.draw(lip, { layer: 5, opacity: mouthOpacity });
      }
      if (followAlex && joints.far) {
        const contact = (hand: Point[], at: typeof joints.near, wrist: Point) => {
          const [baseX, baseY] = hand[0];
          const tips = fingertipIndices.map(i => hand[i]);
          const x = tips.reduce((sum, tip) => sum + at(...tip, 0)[0], 0) / tips.length;
          const y = tips.reduce((sum, tip) => sum + tip[1], 0) / tips.length;
          return [(wrist[0] + (hand[9][0] - baseX) * .60) / width, x / width,
            (y + 12) / height, unit((baseY - wrist[1]) / 110)];
        };
        renderer.draw(layers.desk, { layer: 7, seatedContacts: [
          ...contact(plate.hands[0], joints.near, joints.nearWrist),
          ...contact(plate.hands[1], joints.far, joints.farWrist),
        ] });
      } else {
        const palm = (hand: Point[], wrist: Point, rest: Point) => (wrist[0] + hand[9][0] - rest[0]) / width;
        renderer.draw(layers.desk, { layer: 6, contact: [
          source ? joints.near(...plate.hands[0][9])[0] / width : palm(plate.hands[0], joints.nearWrist, plate.arms[0][2]),
          unit(joints.nearLift + (support?.clearance[0] ?? 0) * .12),
          joints.far ? joints.far(...plate.hands[1][9])[0] / width
            : layers.far ? palm(plate.hands[1], joints.farWrist, plate.arms[1][2]) : -1,
          unit(joints.farLift + (support?.clearance[1] ?? 0) * .12),
        ] });
      }
      if (layers.far) renderer.draw(layers.far, { layer: 5 });
      renderer.draw(layers.near, { layer: 5 });
    } else {
      const body = seatedBody(plate,actor,ease(phase/.30),phrase?.breath);
      const surface = surfaces[index];
      deform(plate,actor,surface.position,body,angle==='angle' && Boolean(geometry?.handLock),lids?.[index],phrase?.glance);
      if (mouthOpen) drawMouth(plate,actor,data.mouth,surface,lip,refined);
      const layer = studio[index];
      if (layer) renderer.draw(layer.background);
      renderer.draw(surface,layer && {mask:layer.mask,layer:3});
      if (gesture && geometry && phase > .002) {
        positionGesture(gesture.arm,geometry,phase,plate,body,travel);
        const lock = geometry.handLock;
        const effect = { phase, bounds:geometry.bounds, mask:gesture.mask, handEdge:lock && lock.edge/width,
          slowShadow:refined };
        renderer.draw(gesture.back,{ ...effect, layer:1 });
        renderer.draw(gesture.arm,{ ...effect, layer:2 });
        if (gesture.hand && lock) {
          positionHand(gesture.hand.mesh,gesture.hand.uv,lock,phase,plate,travel);
          renderer.draw(gesture.hand.mesh,{ ...effect, layer:4 });
        }
      }
      if (mouthOpen) renderer.draw(lip);
    }

    ctx.fillStyle = '#07111e';
    ctx.fillRect(0,0,w,h);
    if (vertical) {
      ctx.drawImage(backgrounds[index],0,0,w,h);
      const imageY = 299;
      const imageHeight = w * height / width;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(0, imageY, w, imageHeight, 4);
      ctx.clip();
      ctx.drawImage(renderer.canvas,0,imageY,w,imageHeight);
      const shadow = ctx.createLinearGradient(0,imageY,0,imageY+imageHeight);
      shadow.addColorStop(0,'rgba(7,17,30,.58)');
      shadow.addColorStop(.035,'transparent');
      shadow.addColorStop(.94,'transparent');
      shadow.addColorStop(1,'rgba(7,17,30,.78)');
      ctx.fillStyle = shadow;
      ctx.fillRect(0,imageY,w,imageHeight);
      ctx.restore();
      ctx.drawImage(logo, 73, 116, 210, 58);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#dde6f4';
      ctx.font = '650 33px Manrope';
      ctx.fillText(editorialDate,1006,154);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#76a9f4';
      ctx.fillRect(74,1724,34,3);
      ctx.fillStyle = '#e8eff9';
      ctx.font = '650 34px Manrope';
      ctx.fillText(label, 126, 1736);
      if (frame.caption) {
        ctx.fillStyle = '#f2f5fa';
        ctx.font = '650 47px Manrope';
        ctx.fillText(frame.caption, 74, 1817, 932);
      }
    } else {
      const imageWidth = h*width/height;
      ctx.drawImage(renderer.canvas, 0, 0, imageWidth, h);
      const panel = ctx.createLinearGradient(imageWidth-82, 0, w, 0);
      panel.addColorStop(0,'transparent');
      panel.addColorStop(.10,'#091625');
      panel.addColorStop(1,'#101e31');
      ctx.fillStyle = panel;
      ctx.fillRect(imageWidth-82,0,w-imageWidth+82,h);
      fadeEdges(ctx,w,h);
      ctx.drawImage(logo, 1020, 143, 196, 54);
      ctx.fillStyle = '#76a9f4';
      ctx.font = '650 26px Manrope';
      ctx.fillText(label.toLocaleUpperCase('it'),1081,393);
      ctx.fillRect(1024,383,35,3);
      ctx.fillStyle = '#f0f3f7';
      ctx.font = '620 64px Bricolage';
      paintHeadline(ctx,headline ?? editorialDate,1020,496,775);
      if (frame.caption) {
        ctx.font = '650 32px Manrope';
        ctx.fillStyle = '#a9bdd7';
        ctx.fillText(frame.caption, 1024, 871, 775);
      }
    }
    return out.toDataURL('image/jpeg',.94).split(',')[1];
  };
}

declare global {
  interface Window {
    preparePortraitMotion: typeof prepare;
    portraitMotion?: Awaited<ReturnType<typeof prepare>>;
  }
}
window.preparePortraitMotion = prepare;
