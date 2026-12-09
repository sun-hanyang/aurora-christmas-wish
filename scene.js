import * as T from './vendor/three/three.module.min.js';
import {makeGalaxy} from './galaxy.js';

const tau = 2 * Math.PI;
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const mix = (a, b, m) => a + (b - a) * m;
const anglePoint = (a, radius, y) => v(Math.cos(a) * radius, y, Math.sin(a) * radius);
const ramp = (a,b,t) => {const u=Math.min(1,Math.max(0,(t-a)/(b-a)));return u*u*(3-2*u);};

export function random(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), seed | 1);
    x = x + Math.imul(x ^ (x >>> 7), x | 61) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function bitmap(w, h = w) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return [canvas, canvas.getContext('2d')];
}

function texture(canvas) {
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function lightGradient(stops, size = 128) {
  const [canvas, g] = bitmap(size);
  const rad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [key, value] of stops) rad.addColorStop(key, value);
  g.fillStyle = rad; g.fillRect(0, 0, size, size);
  return texture(canvas);
}

function environment(renderer) {
  const [canvas, g] = bitmap(512, 256);
  g.fillStyle = '#11162e'; g.fillRect(0, 0, 512, 256);
  for (const [x, y, rx, ry, color] of [
    [112, 79, 47, 39, '#dcfffb'], [294, 57, 28, 52, '#c2beff'], [422, 123, 62, 43, '#513f95'],
    [223, 122, 12, 25, '#fff2fb'], [482, 38, 35, 31, '#efbede'], [57, 149, 38, 20, '#20778d'],
  ]) {
    g.save(); g.translate(x, y); g.scale(rx, ry);
    const r = g.createRadialGradient(0, 0, .17, 0, 0, 1);
    r.addColorStop(0, color); r.addColorStop(.56, color); r.addColorStop(1, '#11162e00');
    g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore();
  }
  const map = texture(canvas);
  map.mapping = T.EquirectangularReflectionMapping;
  const generator = new T.PMREMGenerator(renderer);
  const env = generator.fromEquirectangular(map);
  generator.dispose(); map.dispose();
  return env.texture;
}

const baseHeight = .52;
const crown = 5.56;
const top = 5.92;
const treeRadius = y => 2.18 * Math.pow(Math.max(.004, (crown - y) / (crown - baseHeight)), 1.14) + .045;

function makeFir(host, rng, compact) {
  const p = [], colors = [];
  const pine = ['#1f3761','#1b4d66','#276377','#31708c','#326786','#384f84','#4765a5','#3a7d93','#5b6fa7','#548b9b','#54518c','#628cac'].map(s => new T.Color(s));
  const frost = ['#b9ffd9','#a7e5ff','#b3a4ff'].map(s => new T.Color(s));
  const twig = new T.Color('#293b65');
  const tint = new T.Color();
  const dark = new T.Color('#131b37');
  function triangle(a, b, c, ca, cb, cc, gain = 1) {
    p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    colors.push(ca.r * gain, ca.g * gain, ca.b * gain, cb.r * gain, cb.g * gain, cb.b * gain, cc.r * gain, cc.g * gain, cc.b * gain);
  }
  function needle(origin, dir, lateral, length, width, base, tip) {
    const end = origin.clone().addScaledVector(dir, length);
    const l = origin.clone().lerp(end, .46).addScaledVector(lateral, width);
    const r = origin.clone().lerp(end, .53).addScaledVector(lateral, -width);
    triangle(origin, l, r, base, tip, base, .82);
    triangle(l, end, r, tip, tip, base);
  }
  function shoot(start, end, arch, count, value, forceFrost = false) {
    const direction = end.clone().sub(start).normalize();
    const right = v(-direction.z, 0, direction.x).normalize();
    const up = direction.clone().cross(right).normalize().multiplyScalar(-1);
    const length = start.distanceTo(end);
    const shootWidth = .006 + length * .007;
    const mid = start.clone().lerp(end, .53).add(v(0, arch, 0));
    const stemA = start.clone().addScaledVector(right, shootWidth);
    const stemB = start.clone().addScaledVector(right, -shootWidth);
    triangle(stemA, stemB, mid.clone().addScaledVector(right, -shootWidth * .5), dark, twig, twig);
    triangle(stemA, mid.clone().addScaledVector(right, -shootWidth * .5), mid.clone().addScaledVector(right, shootWidth * .5), dark, twig, twig);
    triangle(mid.clone().addScaledVector(right, shootWidth * .55), mid.clone().addScaledVector(right, -shootWidth * .55), end, twig, twig, dark);
    const stride = compact ? count * .78 : count;
    for (let i = 0; i < stride; i++) {
      const u = (i + rng()) / stride;
      const branchPt = start.clone().lerp(end, u).add(v(0, arch * 4 * u * (1 - u), 0));
      for (let k = 0; k < 4; k++) {
        const t = k * tau / 4 + (i % 2) * .54 + rng() * .48;
        const lateral = right.clone().multiplyScalar(Math.cos(t)).addScaledVector(up, Math.sin(t));
        const out = lateral.clone().addScaledVector(direction, .54 + rng() * .55).normalize();
        const bladeLen = (.046 + rng() * .10 + Math.min(length, .44) * .105)
          * (.37 + .63 * Math.sin(Math.PI * (.19 + u * .78))) * (forceFrost ? .84 : 1);
        const color = pine[Math.floor(rng() * pine.length)];
        const shading = Math.max(.25, value * (.7 + .28 * u) * (.82 + out.y * .25));
        tint.copy(forceFrost && rng() > .60 || out.y > .42 && rng() > .94 ? frost[Math.floor(rng() * 3)] : color).multiplyScalar(shading);
        const shaded = tint.clone().lerp(dark, .42).multiplyScalar(.82);
        needle(branchPt, out, out.clone().cross(direction).normalize(), bladeLen, .007 + rng() * .008, shaded, tint);
      }
    }
  }

  const trunk = new T.Mesh(new T.CylinderGeometry(.026, .091, 5.34, 9), new T.MeshStandardMaterial({color:'#273564',roughness:.34,metalness:.54}));
  trunk.position.y = 2.80; host.add(trunk);
  const levels = 15;
  for (let row = 0; row < levels; row++) {
    const height = baseHeight + row * .326;
    const arms = Math.max(6, Math.floor(12 - row * .36));
    const phase = row * 2.39 + .79;
    const scale = treeRadius(height) * (row % 3 === 1 ? .94 : 1);
    for (let i = 0; i < arms; i++) {
      const angle = phase + (i + (rng() - .5) * .47) * tau / arms;
      const radius = scale * (.87 + rng() * .17);
      const h = height + (rng() - .5) * .15;
      const lift = .08 + rng() * .20;
      const reach = anglePoint(angle, radius, h + lift);
      const start = v(0, h + .16, 0);
      const shade = .89 + Math.sin(angle + 1.1) * .11 + rng() * .2;
      shoot(start, reach, -.14, Math.floor(radius * 33 + 8), shade);
      const growths = Math.floor(6 + radius * 2.3);
      for (let j = 1; j <= growths; j++) {
        const f = (j + rng() * .4) / (growths + 1);
        const root = start.clone().lerp(reach, f).add(v(0, -.32 * f * (1 - f), 0));
        const sign = j % 2 ? -1 : 1;
        const sideAngle = angle + sign * (.7 + rng() * .72);
        const extension = (.19 + radius * .32) * Math.pow(1 - f, .69) * (.65 + rng() * .48);
        const distal = root.clone().add(anglePoint(sideAngle, extension, .12 + rng() * .16 - .12 * f));
        shoot(root, distal, .018 - rng() * .07, Math.ceil(7 + extension * 24), shade * (.68 + .39 * f), j % 5 === 2 && rng() > .4);
        if (row < 12 || j % 2 === 1) {
          const twigRoot = root.clone().lerp(distal, .27 + rng() * .22);
          const twigEnd = twigRoot.clone().add(anglePoint(sideAngle - sign * .60, extension * (.40 + rng() * .37), .09 + rng() * .13));
          shoot(twigRoot, twigEnd, .018, Math.ceil(4 + extension * 11), shade * (.6 + .4 * f));
        }
      }
      shoot(start.clone().lerp(reach, .63), reach.clone().add(v(0, .19 + rng() * .12, 0)), .01, 11, shade * 1.03, true);
    }
  }
  for (let i = 0; i < 15; i++) {
    const u = i / 15;
    const h = 5.05 + u * .43;
    shoot(v(0, h-.19, 0), anglePoint(i * 2.4, .34 * (1 - u), h + .10), .021, 9, 1, true);
  }
  shoot(v(0, 5.05, 0), v(0, 5.69, 0), 0, 25, 1.25);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const amount={value:0};
  const leaves=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{amount},vertexColors:true,side:T.DoubleSide,
    vertexShader:`uniform float amount;varying vec3 ink,needle;
      void main(){ink=color;needle=position;vec3 p=position;
        float y=clamp(p.y*.181,0.,1.);
        float drift=smoothstep(0.,.56,amount)*(1.-smoothstep(.55,.82,amount));
        p.xz*=1.+drift*(.061+y*.115); p.y+=drift*.074;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:`uniform float amount;varying vec3 ink,needle;
      void main(){
        float noise=fract(sin(dot(floor(needle*25.),vec3(17.17,79.37,53.57)))*27183.3);
        float threshold=.16+noise*.39+(1.-clamp(needle.y*.181,0.,1.))*.23;
        if(amount>threshold)discard;
        float edge=amount>.08?1.-smoothstep(0.,.065,threshold-amount):0.;
        gl_FragColor=vec4(mix(ink,vec3(.29,.47,.71),edge*.77),1.);
        #include <colorspace_fragment>
      }`,
  }));
  host.add(leaves);
  return {source:geometry.attributes.position.array,frame(bloom){
    amount.value=bloom;leaves.visible=bloom<.79;trunk.visible=bloom<.59;
    trunk.scale.x=trunk.scale.z=1-ramp(.04,.59,bloom);
    trunk.scale.y=1-ramp(.10,.61,bloom)*.85;
  }};
}

function makeRibbons(host) {
  const surfaces=[];
  for(let strand=0;strand<3;strand++) {
    const pos=[], uv=[], idx=[];
    const count=580;
    for(let i=0;i<=count;i++){
      const u=i/count, a=1.73+u*tau*3.55;
      const lift=[0,.115,-.105][strand];
      const y=.64+4.65*u+Math.sin(u*tau*4)*.077+lift;
      const r=treeRadius(y)+(.20+.13*(1-u))+Math.cos(a*1.2)*.115*(1-u)+lift*.12;
      const width=(strand===0?.21:.085)*(.46+.54*Math.sin(Math.PI*u)**.40);
      for(const k of [0,1]){
        pos.push(Math.cos(a)*r,y+(k-.5)*width,Math.sin(a)*r);
        uv.push(u,k);
      }
      const n=i*2;
      if(i<count)idx.push(n,n+1,n+2,n+2,n+1,n+3);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);
    const mat=new T.ShaderMaterial({
      uniforms:{clock:{value:0},strand:{value:strand},pulse:{value:0},bloom:{value:0}},
      transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
      vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 p;uniform float clock,strand,pulse,bloom;
        void main(){
          float d=abs(p.y-.5)*2.;
          float shimmer=.60+.40*pow(.5+.5*sin(p.x*74.-clock*2.9+strand),2.1);
          float flow=smoothstep(.62,1.,.5+.5*cos(p.x*17.-clock*2.1));
          float tint=.5+.5*sin(p.x*16.+1.6+sin(clock*.8)*.38+strand*.49);
          vec3 c=mix(vec3(.22,.95,.88),vec3(.72,.40,1.),tint);
          float tail=smoothstep(0.,.065,p.x)*(1.-smoothstep(.94,1.,p.x));
          float dashes=mix(.23,1.,smoothstep(.1,.89,sin(p.x*601.-clock*1.4)));
          float trail = (strand>1.5?dashes:1.)*(strand>.5?.41:1.);
          float core=exp(-d*d*54.);
          float vapor=pow(max(0.,1.-d),1.9);
          vec3 color=mix(c,vec3(.87,1.,.99),core*(.43+flow*.30));
          float veil=1.-smoothstep(.07,.67,bloom+p.x*.22);
          gl_FragColor=vec4(color,veil*tail*trail*(core*.61+vapor*.24)*(shimmer+flow*.28+pulse*.63));
        }`,
    });
    const mesh=new T.Mesh(geo,mat);mesh.renderOrder=2;host.add(mesh);surfaces.push(mat);
  }
  return surfaces;
}

function makeDecor(host, outside, rng) {
  const bulbs=[];
  for(let i=0;i<1100;i++) {
    const a=i*2.399963+(rng()-.5)*.63;
    const y=.43+Math.pow(rng(),1.32)*5.22;
    const r=treeRadius(y)*(.58+.54*rng());
    const free=i>=790;
    bulbs.push({pos:anglePoint(a,r+(free?.10+rng()*.46:0),y),size:.014+Math.pow(rng(),2.3)*.068,
      seed:rng()*tau,tone:rng(),free:Number(free)});
  }
  const geo=new T.BufferGeometry().setFromPoints(bulbs.map(b=>b.pos));
  for(const [attr,key] of [['dotSize','size'],['seed','seed'],['tone','tone'],['freePoint','free']]){
    geo.setAttribute(attr,new T.Float32BufferAttribute(bulbs.map(b=>b[key]),1));
  }
  const lightMaterial=new T.ShaderMaterial({
    uniforms:{clock:{value:0},px:{value:120},wish:{value:0},storm:{value:0},bloom:{value:0}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute float dotSize,seed,tone,freePoint;
      uniform float clock,px,wish,storm;varying float h,m,f;
      void main(){
        m=.48+.52*pow(.5+.5*sin(clock*1.62+seed+position.y),1.9)+wish*.7;
        h=tone;f=freePoint;
        vec3 p=position;float wave=sin(clock*.68+seed+position.y);
        p.x+=f*wave*(.075+storm*.16);p.z+=f*cos(clock*.54+seed)*(.09+wish*.13);
        p.y+=f*(sin(clock*.53+seed)*.12+wish*.37);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=max(1.5,dotSize*px*(2.3+m*.91));
      }`,
    fragmentShader:`varying float h,m,f;uniform float bloom;
      void main(){vec2 d=(gl_PointCoord-.5)*2.;float r=length(d);
        float core=1.-smoothstep(.04,.22,r);
        float aura=exp(-5.2*r)*(1.-smoothstep(.6,1.,r));
        float gleam=(exp(-abs(d.x)*24.)+exp(-abs(d.y)*24.))*pow(1.-min(1.,r),2.);
        vec3 c=mix(vec3(.28,.96,.91),vec3(.70,.43,1.),smoothstep(.3,.85,h));
        c=mix(c,vec3(1.,.74,.58),smoothstep(.88,.99,h)*.95);
        gl_FragColor=vec4(mix(c,vec3(.92,.98,1.),core*.74),min(1.,(core*.85+aura*.72+gleam*.26)*m)*(1.-f*.28)*(1.-smoothstep(.21,.7,bloom)));
      }`,
  });
  const points=new T.Points(geo,lightMaterial);points.renderOrder=3;host.add(points);

  const prism=new T.OctahedronGeometry(1,0);
  const wire=new T.EdgesGeometry(prism);
  const glass=['#72ffe6','#a3d9ff','#a79dff','#e7acff','#ffccde','#fbe1b3'].map(color=>
    new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.32,roughness:.18,metalness:.69,flatShading:true}));
  const line=glass.map(m=>new T.LineBasicMaterial({color:m.color,transparent:true,opacity:.64}));
  const hook=new T.LineBasicMaterial({color:'#a3bafa',transparent:true,opacity:.42});
  const crystal=[],snowflakes=[];
  for(let i=0;i<53;i++){
    const u=(i+rng()*.45)/53;
    const y=.78+Math.pow(u,1.42)*4.43;
    const a=.52+i*2.399963+(rng()-.5)*.72;
    const r=treeRadius(y)*(.91+rng()*.14);
    const size=(.046+.093*Math.pow(rng(),.75))*(1.13-.32*u);
    const id=Math.floor(rng()*glass.length);
    const gem=new T.Group();gem.position.copy(anglePoint(a,r,y));
    gem.scale.set(size,size*(1.38+rng()*.65),size);
    gem.rotation.set((rng()-.5)*.73,a,(rng()-.5)*.82);
    gem.add(new T.Mesh(prism,glass[id]),new T.LineSegments(wire,line[id]));
    outside.add(gem);
    const tip=gem.position.clone().add(v(-Math.cos(a)*.02,gem.scale.y+.18,-Math.sin(a)*.028));
    host.add(new T.Line(new T.BufferGeometry().setFromPoints([gem.position,tip]),hook));
    crystal.push([gem,gem.position.clone(),gem.rotation.clone(),gem.scale.clone(),a]);
  }
  const etch=new T.LineBasicMaterial({color:'#c7f9ff',transparent:true,opacity:.72,blending:T.AdditiveBlending});
  const snowPositions=[];
  for(let k=0;k<6;k++){
    const a=k*tau/6, c=Math.cos(a), s=Math.sin(a);
    snowPositions.push(c*.135,s*.135,0,-c*.135,-s*.135,0);
    for(const dir of [-1,1]){
      const b=a+dir*2.35;
      snowPositions.push(c*.093,s*.093,0,c*.093+Math.cos(b)*.051,s*.093+Math.sin(b)*.051,0);
    }
  }
  const flake=new T.BufferGeometry();flake.setAttribute('position',new T.Float32BufferAttribute(snowPositions,3));
  for(let i=0;i<17;i++){
    const y=.75+i*.252+rng()*.08,a=i*2.399963+.92;
    const small=new T.LineSegments(flake,etch);small.position.copy(anglePoint(a,treeRadius(y)+.04,y));
    small.rotation.y=Math.PI*.5-a;small.rotation.z=i*.9;small.scale.setScalar(.47+rng()*.43);
    host.add(small);snowflakes.push(small);
  }
  const move=v(),end=v();
  return {uniforms:lightMaterial.uniforms,frame(t,bloom,yaw,fit,float,wish){
    hook.opacity=.42*(1-ramp(.01,.29,bloom));
    etch.opacity=.72*(1-ramp(.15,.52,bloom));
    points.visible=bloom<.71;
    for(const flake of snowflakes)flake.visible=bloom<.52;
    for(let i=0;i<crystal.length;i++){
      const [gem,origin,rotation,scale,a]=crystal[i];
      const q=ramp(i%7*.038,1,bloom);
      move.copy(origin);move.y+=float;
      move.applyAxisAngle(T.Object3D.DEFAULT_UP,yaw);
      const r=1.28+(i%19)*.10;
      const theta=a+q*(1.43+i%4*.2)+t*.16+yaw*.85;
      const rx=Math.cos(theta)*r,rz=Math.sin(theta)*r, tilt=rz*.66+Math.sin(i*1.7)*.27;
      end.set((.83*rx-.557*tilt)*fit,3.17+(.557*rx+.83*tilt)*fit,rz*.75*fit);
      gem.position.copy(move.lerp(end,q));gem.position.y+=Math.sin(q*Math.PI)*(.75+(i%9)*.08);
      gem.rotation.set(rotation.x+q*t*.31,rotation.y+yaw+q*t*.17,rotation.z+q*(t*.32+i));
      gem.scale.copy(scale).multiplyScalar(mix(1,i%5===0?.95:.43,q)*(1+q*wish*.20));
    }
  }};
}

function foilMap() {
  const [canvas, g] = bitmap(192);
  g.fillStyle = '#b4bde7'; g.fillRect(0, 0, 192, 192);
  const r = random(840);
  for (let i = 0; i < 2300; i++) {
    g.fillStyle = i % 2 ? '#eeffff6d' : '#331e6533';
    g.fillRect(r()*192, r()*192, r()*3+.4, r()*2+.4);
  }
  return texture(canvas);
}

function makeGifts(host) {
  const ribbon = new T.MeshStandardMaterial({color:'#afdfdf',roughness:.36,metalness:.55,emissive:'#62e6ff',emissiveIntensity:.12});
  const creamRibbon = new T.MeshStandardMaterial({color:'#f5bad9',roughness:.39,metalness:.34,emissive:'#ff98db',emissiveIntensity:.19});
  const foil = foilMap();
  const paper = ['#4833a1','#164c8e','#755fa0','#b05598','#14536e','#5b569e'].map(color =>
    new T.MeshStandardMaterial({color,map:foil,emissive:color,emissiveIntensity:.15,roughness:.40,metalness:.42}));
  const gifts = [
    [-1.36,.71,.61,.39,.58,.24,0],[-1.65,-.03,.43,.31,.48,-.22,2],[-.67,1.13,.61,.30,.53,-.14,1],
    [1.30,.39,.76,.49,.59,-.31,0],[1.61,-.32,.53,.55,.52,.27,1],[.62,.98,.55,.34,.54,.42,5],
    [.12,.48,.54,.25,.43,.16,4],[-.33,-.6,.57,.50,.56,.32,1], [1.76,.65,.34,.24,.33,.12,4],
  ];
  const shadeMap = lightGradient([[0,'#000c'],[.36,'#0009'],[1,'#0000']]);
  const edgeInk=new T.LineBasicMaterial({color:'#93f3ff',transparent:true,opacity:.34});
  for (const [x,z,w,h,d,rotation,color] of gifts) {
    const group = new T.Group(); group.position.set(x, .039, z); group.rotation.y = rotation;
    host.add(group);
    function box(w,d,h,y,mat) {
      const mesh = new T.Mesh(new T.BoxGeometry(w,h,d),mat);
      mesh.position.y=y; group.add(mesh); return mesh;
    }
    const parcel=box(w,d,h,h/2,paper[color]); box(w+.031,d+.027,.064,h-.010,paper[color]);
    parcel.add(new T.LineSegments(new T.EdgesGeometry(parcel.geometry),edgeInk));
    const r = color % 2 === 0 ? creamRibbon : ribbon;
    const band = w * .167;
    box(band,d+.034,h+.019,h/2+.008,r); box(w+.036,band,h+.020,h/2+.009,r);
    for (const sign of [1,-1]) {
      const curve = new T.CatmullRomCurve3([
        v(0,h+.034,0),v(sign*w*.14,h+.12,-.055),v(sign*w*.39,h+.16,-.057),
        v(sign*w*.40,h+.09,.027),v(sign*w*.25,h+.045,.049),v(0,h+.035,0),
      ]);
      group.add(new T.Mesh(new T.TubeGeometry(curve, 20, .015, 5, false),r));
      const tail = new T.CatmullRomCurve3([v(0,h+.037,0),v(sign*w*.18,h+.056,.07),v(sign*w*.26,h+.025,.161)]);
      group.add(new T.Mesh(new T.TubeGeometry(tail, 9, .013, 5, false),r));
    }
    const knot = new T.Mesh(new T.SphereGeometry(.045,12,8),r);
    knot.scale.set(1,.68,.80); knot.position.y = h+.056; group.add(knot);
    const shadow = new T.Mesh(new T.PlaneGeometry(w*2.2,d*2.5),new T.MeshBasicMaterial({map:shadeMap,transparent:true,depthWrite:false,opacity:.70}));
    shadow.rotation.x=-Math.PI/2;shadow.position.y=-.018;group.add(shadow);
  }
}

function makeFloor(host) {
  const [canvas,g] = bitmap(768);
  const o=384;
  const glow = g.createRadialGradient(o,o,1,o,o,382);
  glow.addColorStop(0,'#93b6fb45');glow.addColorStop(.43,'#515cf268');
  glow.addColorStop(.62,'#677bf545');glow.addColorStop(.81,'#715bd129');glow.addColorStop(1,'#492ca600');
  g.fillStyle=glow;g.fillRect(0,0,768,768);
  const ring=g.createLinearGradient(86,250,660,520);
  ring.addColorStop(0,'#597ceb');ring.addColorStop(.23,'#a799ff');ring.addColorStop(.51,'#e2d3ff');
  ring.addColorStop(.71,'#78ffeb');ring.addColorStop(1,'#346797');
  g.strokeStyle=ring;
  for(const [r,alpha,line,dash] of [[68,.38,1.3,[2,4]],[131,.23,1,[]],[194,.39,1,[8,8]],[227,.56,1.5,[]],[251,.27,2,[5,4]],[265,.66,1.5,[]],[269,.38,1,[]],[291,.19,1,[7,12]]]){
    g.globalAlpha=alpha;g.lineWidth=line;g.setLineDash(dash);
    g.beginPath();g.arc(o,o,r,0,tau);g.stroke();
  }
  g.setLineDash([]);g.lineWidth=2.8;g.globalAlpha=.91;
  g.shadowColor='#a8dcff';g.shadowBlur=12;
  for(const [r,start,end] of [[265,2.01,2.83],[265,.30,1.02],[265,4.70,5.63],[235,-.12,.85],[235,2.2,3.20],[235,3.97,4.39]]){
    g.beginPath();g.arc(o,o,r,start,end);g.stroke();
  }
  g.shadowBlur=0;g.lineWidth=1;
  for(let i=0;i<96;i++){
    const a=i*tau/96,r=i%8===0?297:i%4===0?292:288;
    g.globalAlpha=i%4===0?.46:.21;
    g.beginPath();g.moveTo(o+282*Math.cos(a),o+282*Math.sin(a));
    g.lineTo(o+r*Math.cos(a),o+r*Math.sin(a));g.stroke();
  }
  g.globalAlpha=1;
  const rng=random(540);
  for(let i=0;i<1050;i++){
    const a=rng()*tau, r=Math.pow(rng(),.61)*285;
    g.fillStyle=`rgba(161,203,255,${rng()*.66*(1-r/286)})`;
    g.fillRect(o+Math.cos(a)*r,o+Math.sin(a)*r,.66+rng()*2.2,.66+rng()*2.2);
  }
  const platform=new T.Group();platform.position.y=-.025;host.add(platform);
  const floor = new T.Mesh(new T.PlaneGeometry(7.23,7.23),new T.MeshBasicMaterial({map:texture(canvas),transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  floor.renderOrder=-1;floor.rotation.x=-Math.PI/2;platform.add(floor);
  const under=new T.Mesh(new T.PlaneGeometry(7.95,7.95),new T.MeshBasicMaterial({map:lightGradient([[0,'#ac8cff7f'],[.26,'#8968ef63'],[.54,'#513be64a'],[.76,'#48349815'],[1,'#48349800']]),transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  under.renderOrder=-2;under.position.y=-.095;under.rotation.x=-Math.PI/2;host.add(under);
  const rim=new T.Mesh(new T.TorusGeometry(2.49,.007,5,132),new T.MeshBasicMaterial({color:'#adbaff',transparent:true,opacity:.42,depthWrite:false,blending:T.AdditiveBlending}));
  rim.rotation.x=-Math.PI/2;rim.position.y=-.088;host.add(rim);
  return platform;
}

function makeStar(scene) {
  const star = new T.Group(); star.position.y=top;
  const coords=[];
  for(let i=0;i<10;i++){
    const a = Math.PI/2 - i*Math.PI/5;
    const rad = i%2===0 ? .351 : .151;
    coords.push(v(Math.cos(a)*rad, Math.sin(a)*rad, 0));
  }
  const geo = new T.BufferGeometry(), positions=[], colors=[];
  const tones=['#ffe8f8','#bb99f6','#e7e1ff','#8165bc','#f4baf1','#aa84df','#fee0ef','#a484df','#e9fcff','#8d9add'].map(x=>new T.Color(x));
  const center=new T.Color('#fff4ec');
  for(const sign of [1,-1]) for(let i=0;i<10;i++){
    const a=coords[i],b=coords[(i+1)%10], c=tones[i];
    positions.push(0,0,sign*.143,a.x,a.y,a.z,b.x,b.y,b.z);
    colors.push(center.r,center.g,center.b,c.r,c.g,c.b,c.r,c.g,c.b);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const object=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  const edge=new T.LineLoop(new T.BufferGeometry().setFromPoints(coords),new T.LineBasicMaterial({color:'#f6e8ff'}));
  const [canvas,g]=bitmap(256);
  const rad=g.createRadialGradient(128,128,0,128,128,128);
  rad.addColorStop(0,'#fff1fdee');rad.addColorStop(.15,'#ebb4ff9b');rad.addColorStop(.35,'#9371ff53');rad.addColorStop(.68,'#7a55ff13');rad.addColorStop(1,'#5540ee00');
  g.fillStyle=rad;g.fillRect(0,0,256,256);
  g.globalCompositeOperation='lighter';
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    const len=i%2===0 ? (i%4===0?105:85) : 56;
    g.save();g.translate(128,128);g.rotate(a);
    const line=g.createLinearGradient(0,0,len,0);
    line.addColorStop(0,'#fff5ffcc');line.addColorStop(.24,'#c6eaff6e');line.addColorStop(1,'#bb8af800');
    g.fillStyle=line;g.beginPath();g.moveTo(0,-3.5);g.lineTo(len,0);g.lineTo(0,3.5);g.fill();g.restore();
  }
  const halo = new T.Sprite(new T.SpriteMaterial({map:texture(canvas),transparent:true,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,opacity:.89}));
  halo.renderOrder=4; halo.scale.setScalar(2.48);
  const diamonds=new T.Group();
  for(const [r,opacity] of [[.48,.47],[.56,.23]]){
    const corners=[v(0,r,0),v(r,0,0),v(0,-r,0),v(-r,0,0)];
    const diamond=new T.LineLoop(new T.BufferGeometry().setFromPoints(corners),new T.LineBasicMaterial({
      color:'#bdabff',transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,
    }));
    diamond.rotation.z=.12;diamonds.add(diamond);
  }
  star.add(object,edge,halo,diamonds);scene.add(star);
  return {star,object,edge,halo,diamonds};
}

export function makeTree(canvas, starHit, reduced) {
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false});
  renderer.setClearColor(0x000000,0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-3,3,3.7,-3.7,.1,45);
  camera.position.set(0,5.63,15); camera.lookAt(0,3.03,0);
  scene.environment=environment(renderer); scene.environmentIntensity=1.17;
  scene.add(new T.HemisphereLight('#d1feff','#5a479f',1.73));
  for(const [x,y,z,color,power] of [[-3,6,6,'#d7faff',2.42],[4,4,-3,'#d1b3ff',2.7],[2,.8,3,'#f9a2cc',.66]]){
    const light=new T.DirectionalLight(color,power);light.position.set(x,y,z);scene.add(light);
  }
  const platform=makeFloor(scene);
  const fir=new T.Group();scene.add(fir);
  const rng=random(91206);
  const compact=matchMedia('(max-width: 700px)').matches;
  const foliage=makeFir(fir,rng,compact);
  const ribbons=makeRibbons(fir);
  const lights=makeDecor(fir,scene,rng);
  const galaxy=makeGalaxy(scene,foliage.source,random(40226),compact);
  makeGifts(scene);
  const {star,object,edge,halo,diamonds}=makeStar(scene);
  let width=0,height=0,view=7.28,fit=1,starPercent=-1;
  const projected=v();
  function projectStar(force=false){
    projected.copy(star.position).project(camera);
    const y=(1-projected.y)*50;
    if(force||Math.abs(y-starPercent)>.13){starPercent=y;starHit.style.top=`${y}%`;}
  }
  function resize(){
    width=canvas.clientWidth; height=canvas.clientHeight;
    if(!width||!height)return;
    const aspect=width/height;
    view=Math.max(7.28,5.02/aspect);
    camera.left=-view*aspect/2;camera.right=view*aspect/2;camera.top=view/2;camera.bottom=-view/2;camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    lights.uniforms.px.value=height/view*renderer.getPixelRatio();
    galaxy.uniforms.px.value=lights.uniforms.px.value;
    fit=Math.min(1,view*aspect/7.02);galaxy.uniforms.fit.value=fit;
    projectStar(true);
  }
  new ResizeObserver(resize).observe(canvas);resize();
  const motion = (a,b,x)=>a+(b-a)*x;
  let yaw=.39;
  return {
    frame(t,dt,target,wish,storm,bloom,brush) {
      yaw=motion(yaw,target,1-Math.exp(-dt*8));
      fir.rotation.y=yaw;
      const seconds=reduced.matches?.75:t;
      const float=reduced.matches?0:Math.sin(t*.73)*.06;
      fir.position.y=float;
      star.position.y=mix(top+float,3.17,ramp(.04,.88,bloom));projectStar();
      foliage.frame(bloom);
      lights.uniforms.clock.value=seconds;
      lights.uniforms.wish.value=wish;
      lights.uniforms.storm.value=storm;
      lights.uniforms.bloom.value=bloom;
      lights.frame(seconds,bloom,yaw,fit,float,wish);
      const lens={x:brush.x*view*width/Math.max(1,height)/2,y:3.03+brush.y*view/2,power:brush.power};
      galaxy.frame(seconds,bloom,wish,lens,yaw);
      for(const ribbon of ribbons){
        ribbon.uniforms.clock.value=seconds;ribbon.uniforms.pulse.value=wish;ribbon.uniforms.bloom.value=bloom;
      }
      platform.rotation.y=seconds*.10+bloom*.65;
      object.rotation.y=edge.rotation.y=.14+(reduced.matches ? 0 : Math.sin(t*.52)*.17);
      object.scale.setScalar(1+wish*.115+bloom*.18);edge.scale.copy(object.scale);
      halo.material.opacity=.82+wish*.42+bloom*.21+(reduced.matches ? 0 : .06*Math.sin(t*1.22));
      halo.scale.setScalar(2.45+wish*1.7+bloom*.61);
      diamonds.rotation.z=-seconds*.22-bloom*1.1;diamonds.scale.setScalar(1+wish*.65+bloom*.43);
      if(width&&height)renderer.render(scene,camera);
    },
  };
}
