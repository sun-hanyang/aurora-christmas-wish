import * as T from './vendor/three/three.module.min.js';

// The same eased parameter is used on both shapes so the bloom can reverse mid-flight.
const transform = `
  float smooth01(float x){return clamp(x,0.,1.);}
  float phase(float m,float lag){return smoothstep(0.,1.,smooth01((m-lag*.28)/(1.-lag*.28)));}
  vec3 turn(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z);}
  vec3 morph(vec3 start,vec3 end,vec2 seed,float amount,float clock,float yaw,float fit,vec3 brush){
    float q=phase(amount,seed.x), r=length(end.xz)/3.65;
    end.y+=.049*sin(clock*.74+seed.y*6.28);
    vec3 o=turn(end,yaw*.85+clock*(.137+(1.-r)*.14));
    float tilt=o.z*.66+o.y*.75;
    vec3 e=vec3(.83*o.x-.557*tilt,.557*o.x+.83*tilt,o.z*.75-o.y*.66)*fit+vec3(0.,3.17,0.);
    start=turn(start,-yaw);
    vec3 p=mix(start,e,q);
    float arch=sin(q*3.14159265);
    p=turn(p,arch*(.7+seed.y*.94));
    p.y+=arch*(.52+(seed.x-.32)*1.14);
    float d=length(p.xy-brush.xy);
    float push=exp(-d*d*.84)*brush.z*q;
    p.xy+=(p.xy-brush.xy)*push*.56;
    p.z+=(sin(clock*1.2+seed.y*6.28)*.23+.20)*push;
    return p;
  }
`;
const vertex = `
  attribute vec3 destination;
  attribute vec4 seed;
  uniform float amount,clock,px,flash,yaw,fit;
  uniform vec3 brush;
  varying vec4 info;
  varying vec3 tint;
  ${transform}
  void main(){
    vec3 p=morph(position,destination,seed.xy,amount,clock,yaw,fit,brush);
    float q=phase(amount,seed.x);
    vec4 mv=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*mv;
    float twinkle=pow(.5+.5*sin(clock*2.25+seed.y*62.),2.4);
    gl_PointSize=clamp(px*(.017+pow(seed.z,3.4)*.107)*(1.+twinkle*.45+flash*.30),1.9,32.);
    float emerge=smoothstep(.12,.30,amount+seed.x*.13);
    float d=length(p.xy-brush.xy);
    float brushLight=exp(-d*d*1.36)*brush.z*q;
    info=vec4(emerge,twinkle,seed.z,brushLight);
    vec3 cyan=vec3(.36,1.,.96), lilac=vec3(.74,.49,1.), rose=vec3(1.,.58,.80), pearl=vec3(.93,.98,1.);
    tint=mix(cyan,lilac,smoothstep(.12,.67,seed.w));
    tint=mix(tint,rose,smoothstep(.64,1.,seed.w));
    tint=mix(tint,pearl,brushLight*.60+flash*.20);
  }
`;
const pointFragment = `
  uniform float flash;
  varying vec4 info;
  varying vec3 tint;
  void main(){
    vec2 p=gl_PointCoord*2.-1.;float d=length(p);
    float heart=1.-smoothstep(.045,.25,d);
    float bloom=exp(-4.7*d)*(1.-smoothstep(.72,1.,d));
    float cross=(exp(-abs(p.x)*22.)+exp(-abs(p.y)*22.))*pow(max(0.,1.-d),2.4);
    bloom+=cross*.29*smoothstep(.81,.99,info.z);
    float a=info.x*(heart*.75+bloom*.94)*(.62+info.y*.42+info.w*.49+flash*.27);
    gl_FragColor=vec4(mix(tint,vec3(.99,.98,1.),heart*.5),min(1.,a));
  }
`;
const lineFragment = `
  uniform float amount,flash;
  varying vec4 info;
  varying vec3 tint;
  void main(){gl_FragColor=vec4(mix(tint,vec3(.8,.86,1.),.43),smoothstep(.73,1.,amount)*(.25+.23*info.y+.34*info.w+.18*flash));}
`;

export function makeGalaxy(host, source, rng, compact){
  const count=compact?3700:6600;
  const coords=[],dest=[],seeds=[];
  const nodeStart=[],nodeDest=[],nodeSeeds=[];
  const weight=(a,b,t)=>a+(b-a)*t;
  const tau=Math.PI*2;
  const center=3.17;
  const home=()=>{
    const offset=Math.floor(rng()*(source.length/9))*9;
    // Random barycentric positions along real needles; no unrelated cone underneath.
    const u=rng(),s=rng()*(1-u), t=1-u-s;
    return [source[offset]*t+source[offset+3]*u+source[offset+6]*s,
      source[offset+1]*t+source[offset+4]*u+source[offset+7]*s,
      source[offset+2]*t+source[offset+5]*u+source[offset+8]*s];
  };
  const nebulaPoint=(r,a,dy)=>{
    const x=Math.cos(a)*r,z=Math.sin(a)*r;
    return [x,dy,z];
  };
  for(let i=0;i<count;i++){
    const s=home(), k=i%3;
    const halo=i%10===0;
    const rad=halo?weight(1.48,3.70,rng()):.105+Math.pow(rng(),1.48)*3.37;
    const scatter=(rng()+rng()+rng()-1.5);
    const a=k*tau/3+rad*1.49+scatter*(halo?1.88:.52)+rng()*.20;
    const depth=(rng()+rng()+rng()-1.5)*(halo?2.17:.16+rad*.21);
    const size=Math.pow(rng(),1.18)*.94;
    const hue=Math.max(0,Math.min(1,(k*.31)+(rng()-.12)*.39));
    coords.push(...s);dest.push(...nebulaPoint(rad,a,depth));
    seeds.push(Math.max(0,Math.min(1,(5.65-s[1])/6+rng()*.17)),rng(),size,hue);
  }
  // Three loose constellations along the arms. The points and their edges share positions.
  const ends=[[.94,1.31,1.65,2.16,2.71,3.07], [1.48,1.91,2.4,2.82,3.21], [1.16,1.5,1.98,2.43,2.97,3.52]];
  let index=0;
  const armEdges=[];
  for(let arm=0;arm<ends.length;arm++){
    for(let i=0;i<ends[arm].length;i++){
      const rad=ends[arm][i],a=arm*tau/3+rad*1.47+(i%2?.09:-.11)+.28;
      const s=home();
      const end=nebulaPoint(rad,a,(i%3===1?.31:-.055)+arm*.09);
      const seed=[.28+arm*.22,rng(),.93+rng()*.064,.12+arm*.42];
      nodeStart.push(s);nodeDest.push(end);nodeSeeds.push(seed);
      coords.push(...s);dest.push(...end);seeds.push(...seed);
      if(i!==0)armEdges.push([index-1,index]);
      index++;
    }
  }
  function geometry(p,d,s){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geo.setAttribute('destination',new T.Float32BufferAttribute(d,3));
    geo.setAttribute('seed',new T.Float32BufferAttribute(s,4));
    return geo;
  }
  const uniforms={clock:{value:0},amount:{value:0},px:{value:100},flash:{value:0},yaw:{value:0},fit:{value:1},brush:{value:new T.Vector3()}};
  const shared={vertexShader:vertex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms};
  const points=new T.Points(geometry(coords,dest,seeds),new T.ShaderMaterial({...shared,fragmentShader:pointFragment}));
  points.renderOrder=5;points.frustumCulled=false;host.add(points);
  const start=[],end=[],lineSeeds=[];
  for(const [a,b] of armEdges)for(const i of [a,b]){
    start.push(...nodeStart[i]);end.push(...nodeDest[i]);lineSeeds.push(...nodeSeeds[i]);
  }
  const lines=new T.LineSegments(geometry(start,end,lineSeeds),new T.ShaderMaterial({...shared,fragmentShader:lineFragment}));
  lines.renderOrder=4;lines.frustumCulled=false;host.add(lines);
  const coreTex=document.createElement('canvas');coreTex.width=coreTex.height=256;
  const ctx=coreTex.getContext('2d'),g=ctx.createRadialGradient(128,128,0,128,128,128);
  for(const [at,color] of [[0,'#fff6ffbb'],[.15,'#dcc9ff91'],[.37,'#ba76fb54'],[.65,'#7574f224'],[1,'#5672ec00']])g.addColorStop(at,color);
  ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
  const tex=new T.CanvasTexture(coreTex);tex.colorSpace=T.SRGBColorSpace;
  const halo=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0}));
  halo.position.y=center;halo.material.rotation=.48;halo.scale.set(5.2,2.93,1);halo.renderOrder=3;host.add(halo);
  return {uniforms,frame(t,amount,wish,brush,yaw){
    points.visible=amount>.008;lines.visible=amount>.73;halo.visible=amount>.14;
    uniforms.clock.value=t;uniforms.amount.value=amount;uniforms.flash.value=wish;uniforms.yaw.value=yaw;
    uniforms.brush.value.set(brush.x,brush.y,brush.power);
    halo.material.opacity=amount*amount*.78+wish*amount*.34;
  }};
}
