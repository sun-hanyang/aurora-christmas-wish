import {setupCamera} from './camera.js';
import {makeAurora} from './aurora.js';

const $=selector=>document.querySelector(selector);
const treeCanvas=$('#tree'), art=$('#art'), star=$('#wish'), snowCanvas=$('#snow');
const galaxyButton=$('#galaxy-toggle'), galaxyLabel=$('#galaxy-label'), stage=$('.stage');
const quietMotion=matchMedia('(prefers-reduced-motion: reduce)');
let sky=null;
try{sky=makeAurora($('#aurora'),quietMotion);}catch{$('#aurora').hidden=true;}
if(!sky)$('#aurora').hidden=true;
let tree=null, target=.39, gesture=null, dragging=null, pointerTime=-10000, handAngle=.39, handAnchor=.5;
let wishStart=-10000, stormStart=-10000, wishTimer;
let scattered=false, bloom=0, bloomTime=0, bloomFrom=0, bloomDuration=1800;
let pointerLens=null;
const brush={x:0,y:0,power:0};
const comets=[];
let soundOn=false, soundBusy=false, song=null;
const limits=(x,a,b)=>Math.max(a,Math.min(b,x));
const rows=Object.fromEntries([...document.querySelectorAll('[data-gesture]')].map(el=>[el.dataset.gesture,el]));

function feedback(text){
  const message=$('#wish-message');
  clearTimeout(wishTimer);
  message.textContent=text;message.classList.add('visible');
  wishTimer=setTimeout(()=>{message.classList.remove('visible');message.textContent='';},3050);
}
function wish(){
  wishStart=performance.now();
  feedback('许愿星已经出发。');
  releaseComet();
  if(soundOn)song?.twinkle();
}
function snowfall(){
  stormStart=performance.now();
  if(scattered){setGalaxy(false,'星尘归来，落成一场雪。');}
  else feedback('星雪落下了。');
  if(soundOn)song?.twinkle(true);
}
star.addEventListener('click',wish);

function releaseComet(x,y){
  const bounds=snowCanvas.getBoundingClientRect();
  if(!bounds.width||!bounds.height)return;
  if(x===undefined){
    const r=star.getBoundingClientRect();x=r.left+r.width/2;y=r.top+r.height/2;
  }
  const p={x:limits((x-bounds.left)/bounds.width,0,1),y:limits((y-bounds.top)/bounds.height,0,1)};
  const dir=p.x>.71?-1:p.x<.30?1:Math.random()<.48?-1:1;
  comets.push({...p,dir,start:performance.now()/1000,hue:Math.floor(Math.random()*3),phase:Math.random()});
  if(comets.length>8)comets.shift();
}

function setGalaxy(next,note){
  if(!tree||scattered===next)return;
  scattered=next;
  bloomFrom=bloom;bloomTime=performance.now();
  bloomDuration=Math.max(420,Math.abs(Number(next)-bloomFrom)*(next?2010:1580));
  galaxyLabel.textContent=next?'聚回圣诞树':'散成星河';
  galaxyButton.classList.toggle('is-active',next);stage.classList.toggle('is-scattered',next);
  $('#scene-caption').textContent=next?'THE WISH GALAXY · 星河':'BOREALIS · THE WISH TREE';
  $('#pointer-tip-text').textContent=next?'拖动星河 · 轻点星尘放出流星':'拖动旋转 · 点击树顶星星许愿';
  star.setAttribute('aria-label',next?'轻点星河中心，放飞许愿星':'点亮星星，许个愿');
  star.title=next?'放飞许愿星':'点亮星星，许个愿';
  feedback(note??(next?'星河散开了。试试拨动星尘。':'星光又聚成了圣诞树。'));
  if(soundOn)song?.bloom(next);
}
galaxyButton.addEventListener('click',()=>setGalaxy(!scattered));

function usePoster(){
  if(tree&&scattered)setGalaxy(false);
  art.classList.add('no-webgl');
  art.setAttribute('aria-label','圣诞树静态预览。按空格许愿，按 S 下雪');
  $('#scene-caption').textContent='THE WISH TREE · 静态预览';
  $('#pointer-tip-text').textContent='点击树顶星星许愿';
  galaxyButton.disabled=true;galaxyButton.title='当前设备仅支持静态预览';
  star.style.top='';
  tree=null;
}
import('./scene.js').then(({makeTree})=>{
  try{tree=makeTree(treeCanvas,star,quietMotion);galaxyButton.disabled=false;}catch{usePoster();}
}).catch(usePoster);
treeCanvas.addEventListener('webglcontextlost',event=>{event.preventDefault();usePoster();});

const snow=makeSnow(snowCanvas);
let last=performance.now();
function paint(now){
  const dt=Math.max(0,Math.min(.04,(now-last)/1000));last=now;
  const wishing=Math.max(0,1-(now-wishStart)/2750)**2;
  const flurries=Math.max(0,1-(now-stormStart)/5700);
  const blend=tree?(quietMotion.matches?1:smoothstep(0,bloomDuration,now-bloomTime)):0;
  bloom=tree?bloomFrom+(Number(scattered)-bloomFrom)*blend:0;
  if(gesture && !dragging && now-pointerTime>1500){
    target=handAngle+limits((gesture.x-handAnchor)*7.8,-2.9,2.9);
  }else if(!gesture&&!dragging&&!quietMotion.matches&&now-pointerTime>3100){
    target+=dt*(scattered?.026:.083);
  }
  const handLens=gesture&&now-pointerTime>1500?{x:(gesture.x-.5)*1.64,y:(.5-gesture.y)*1.3,power:.29}:null;
  const lens=pointerLens??handLens;
  const glide=1-Math.exp(-dt*(quietMotion.matches?26:10));
  if(lens){brush.x+=(lens.x-brush.x)*glide;brush.y+=(lens.y-brush.y)*glide;}
  brush.power+=((lens?.power??0)-brush.power)*glide;
  sky?.(now/1000,wishing,flurries,bloom);
  tree?.frame(now/1000,dt,target,wishing,flurries,bloom,brush);
  snow.frame(dt,now/1000,wishing,flurries);
  requestAnimationFrame(paint);
}
requestAnimationFrame(paint);

function pointLens(event,power){
  const rect=art.getBoundingClientRect();
  pointerLens={x:limits((event.clientX-rect.left)/rect.width*2-1,-1.3,1.3),
    y:limits(1-(event.clientY-rect.top)/rect.height*2,-1.2,1.2),power};
}
art.addEventListener('pointerdown',event=>{
  if(event.button!==0 || !event.isPrimary || !tree)return;
  dragging={id:event.pointerId,start:event.clientX,startY:event.clientY,angle:target,time:performance.now(),moved:false};
  pointLens(event,.92);
  pointerTime=performance.now();art.setPointerCapture(event.pointerId);art.classList.add('dragging');
});
art.addEventListener('pointermove',event=>{
  if(scattered||dragging)pointLens(event,dragging?.id===event.pointerId ? .92 : .49);
  if(dragging?.id!==event.pointerId)return;
  if(Math.hypot(event.clientX-dragging.start,event.clientY-dragging.startY)>7)dragging.moved=true;
  target=dragging.angle+(event.clientX-dragging.start)*.0115;
  pointerTime=performance.now();
});
art.addEventListener('pointerleave',()=>{if(!dragging)pointerLens=null;});
for(const event of ['pointerup','pointercancel','lostpointercapture']){
  art.addEventListener(event,e=>{
    if(dragging?.id!==e.pointerId)return;
    if(event==='pointerup'&&scattered&&bloom>.58&&!dragging.moved&&performance.now()-dragging.time<480){
      releaseComet(e.clientX,e.clientY);
      if(soundOn)song?.stardrop(comets.at(-1)?.hue??0);
    }
    dragging=null;pointerTime=performance.now();art.classList.remove('dragging');pointerLens=null;
  });
}
art.addEventListener('keydown',event=>{
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
    target+=event.key==='ArrowLeft'?-.30:.30;pointerTime=performance.now();event.preventDefault();
  }else if(event.key===' '||event.key==='Enter'){
    if(!event.repeat) wish();event.preventDefault();
  }else if(event.key.toLowerCase()==='g'){
    if(!event.repeat)setGalaxy(!scattered);event.preventDefault();
  }else if(event.key.toLowerCase()==='s'){
    if(!event.repeat)snowfall();event.preventDefault();
  }
});

setupCamera({toggle:$('#camera-toggle'),close:$('#camera-stop'),label:$('#camera-label'),card:$('#camera-card'),feed:$('#camera-feed'),
  video:$('#camera-video'),overlay:$('#hand-overlay'),message:$('#camera-error'),status:$('#tracking-status'),
  canScatter:()=>Boolean(tree)&&!scattered,
  onPose(pose){
    if(pose && (!gesture || dragging || performance.now()-pointerTime<1500)){
      handAngle=target;
      handAnchor=pose.x;
    }
    gesture=pose;
    for(const [name,row] of Object.entries(rows))row.classList.toggle('active',name===pose?.kind);
    rows.spread.style.setProperty('--charge',pose?.charge??0);
  },
  onAction(kind){if(kind==='pinch')wish();else if(kind==='fist')snowfall();else if(kind==='spread')setGalaxy(true);},
});

const sound=$('#sound');
sound.addEventListener('click',async()=>{
  if(soundBusy)return;
  soundBusy=true;
  try{
    if(!soundOn){song??=makeSong();await song.start();soundOn=true;}
    else {song.stop();soundOn=false;}
    sound.setAttribute('aria-pressed',String(soundOn));
  }catch{feedback('此浏览器暂时无法播放音乐。');}
  finally{soundBusy=false;}
});
window.addEventListener('pagehide',()=>{if(soundOn){song.stop();soundOn=false;sound.setAttribute('aria-pressed','false');}});
const full=$('#fullscreen');
const currentFull=()=>document.fullscreenElement||document.webkitFullscreenElement;
const enter=document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen;
const exit=document.exitFullscreen||document.webkitExitFullscreen;
if(!enter)full.hidden=true;
full.addEventListener('click',async()=>{
  try{if(currentFull())await exit.call(document);else await enter.call(document.documentElement);}catch{feedback('当前预览不支持全屏，请在浏览器中打开。');}
});
for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,()=>{
  const state=Boolean(currentFull());
  full.setAttribute('aria-pressed',String(state));full.setAttribute('aria-label',state?'退出全屏':'全屏');
  full.querySelector('use').setAttribute('href',state?'#i-contract':'#i-expand');
});

function makeSnow(canvas){
  const g=canvas.getContext('2d');
  if(!g)return {frame(){}};
  const pr=Math.min(devicePixelRatio,1.65);
  let w=0,h=0,stamp=0;
  let seed=31527;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const stars=Array.from({length:410},()=>({x:random(),y:random(),a:.15+random()*.66,r:.3+random()**3*.92,color:random()}));
  const particles=Array.from({length:225},(_,i)=>({x:random(),y:random(),r:.46+random()**1.8*2.36,
    depth:random(),wiggle:random()*Math.PI*2,shade:random(),extra:i>=68}));
  const sky=document.createElement('canvas');const skyG=sky.getContext('2d');
  function sprite(colors){
    const sprite=document.createElement('canvas');sprite.width=sprite.height=64;
    const c=sprite.getContext('2d');const g=c.createRadialGradient(32,32,0,32,32,32);
    colors.forEach((value,i)=>g.addColorStop([0,.18,.49,1][i],value));
    c.fillStyle=g;c.fillRect(0,0,64,64);return sprite;
  }
  const glows=[sprite(['#ebffff','#95f5ffd9','#4de8ff57','#50a9ff00']),sprite(['#ffedff','#bca9ffc9','#a779f759','#8358ff00']),
    sprite(['#fff5e6','#ffc9e0bb','#ff97d13d','#e484ff00'])];
  const accents=[[.370,.12,4],[.733,.126,5],[.844,.205,3],[.911,.096,3],[.895,.318,4],[.780,.083,2],[.881,.41,3],
    [.059,.19,3],[.266,.76,3],[.352,.66,2.6],[.423,.82,4],[.734,.792,3],[.925,.81,4],[.647,.222,3],[.095,.791,3]];
  const bokeh=[[.409,.24,7],[.431,.69,11],[.313,.72,8],[.697,.73,17],[.78,.68,19],[.733,.40,8],[.81,.29,13],
    [.906,.287,12],[.925,.43,8],[.366,.13,11],[.514,.89,7],[.305,.51,8],[.065,.61,12],[.173,.23,7], [.862,.075,12]];
  const palette=['#b5edff','#dcc6ff','#f6deff'];
  function glitter(x,y,r,color,widen=1){
    g.fillStyle=color;
    g.beginPath();g.moveTo(x-r*widen,y);g.quadraticCurveTo(x-.43,y-.43,x,y-r);
    g.quadraticCurveTo(x+.43,y-.43,x+r*widen,y);g.quadraticCurveTo(x+.43,y+.43,x,y+r);
    g.quadraticCurveTo(x-.43,y+.43,x-r*widen,y);g.fill();
  }
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight;
    canvas.width=Math.floor(w*pr);canvas.height=Math.floor(h*pr);g.setTransform(pr,0,0,pr,0,0);stamp=0;
    sky.width=canvas.width;sky.height=canvas.height;
    skyG.setTransform(pr,0,0,pr,0,0);
    for(const p of stars){
      const clear=p.x<.29&&p.y>.16&&p.y<.67 ? .60:1;
      skyG.globalAlpha=p.a*clear;
      skyG.fillStyle=p.color<.56?'#e1ebff':p.color<.82?'#aa9cff':'#97e9f8';
      skyG.beginPath();skyG.arc(p.x*w,p.y*h,p.r,0,Math.PI*2);skyG.fill();
    }
    if(w>=800){
      for(const group of [[[.815,.092],[.855,.116],[.876,.069],[.925,.112],[.913,.177]],[[.263,.741],[.295,.78],[.349,.80],[.373,.744]]]){
        skyG.globalAlpha=.21;skyG.strokeStyle='#9dbeff';skyG.lineWidth=.65;skyG.beginPath();
        group.forEach(([x,y],i)=>{if(i===0)skyG.moveTo(x*w,y*h);else skyG.lineTo(x*w,y*h);});skyG.stroke();
        for(const [x,y] of group){skyG.globalAlpha=.56;skyG.fillStyle='#d0e1fd';skyG.beginPath();skyG.arc(x*w,y*h,1.12,0,Math.PI*2);skyG.fill();}
      }
    }
    skyG.globalAlpha=1;
  }
  new ResizeObserver(resize).observe(canvas);resize();
  function meteor(t,phase,x,y){
    const p=(t+phase)%13.5;
    if(p>1.35)return;
    const u=p/1.35;
    const x1=w*(x-u*.20),y1=h*(y+u*.145),dx=w*.072,dy=-h*.054;
    const grad=g.createLinearGradient(x1,y1,x1+dx,y1+dy);
    grad.addColorStop(0,'#e6f8ff');grad.addColorStop(.23,'#b7e3ff78');grad.addColorStop(1,'#a99aff00');
    g.globalAlpha=Math.sin(Math.PI*u)*.85;g.strokeStyle=grad;g.lineWidth=1.25;
    g.beginPath();g.moveTo(x1,y1);g.lineTo(x1+dx,y1+dy);g.stroke();
    g.drawImage(glows[0],x1-7,y1-7,14,14);
  }
  function fly(t,reduced){
    for(let i=comets.length-1;i>=0;i--){
      const c=comets[i], p=(t-c.start)/1.9;
      if(p>=1){comets.splice(i,1);continue;}
      if(p<0)continue;
      const span=Math.min(w*.38,h*.79)*(c.y<.21?.88:1.08);
      const lift=c.y<.19?-.38:.88;
      const sample=u=>[c.x*w+c.dir*(u*span),c.y*h-span*(u*lift-.42*u*u+Math.sin(u*Math.PI)*.11)];
      g.save();g.globalCompositeOperation='screen';
      const alpha=Math.min(1,p*11)*((1-p)**.63);
      if(!reduced){
        const step=(p+p*p*.75)/1.34;
        for(let j=23;j>=0;j--){
          const u=Math.max(0,step-j*.012),next=Math.max(0,step-(j-1)*.012);
          const [x,y]=sample(u),[nx,ny]=sample(next);
          const fade=(1-j/24)**1.7;
          const glow=(2.4+fade*4.8+Math.sin(j*2.5+c.phase)*.7)*3;
          g.globalAlpha=alpha*fade*.61;g.drawImage(glows[c.hue],x-glow,y-glow,glow*2,glow*2);
          g.lineWidth=.63+fade*1.22;g.strokeStyle=palette[c.hue];
          g.beginPath();g.moveTo(x,y);g.lineTo(nx,ny);g.stroke();
          if(j%4===0){
            const side=j%3===0?-1:1,spread=side*(j*1.65+3)*(p+.44);
            g.globalAlpha=alpha*fade*.7;
            glitter(x+Math.sin(j*52.18)*spread,y+spread,1+j%5*.75,palette[c.hue]);
          }
        }
        const [x,y]=sample(step);
        g.globalAlpha=alpha;g.drawImage(glows[c.hue],x-24,y-24,48,48);glitter(x,y,5.3,'#f8ffff',1.38);
      }else{
        const [x,y]=sample(.04);
        g.globalAlpha=alpha;g.drawImage(glows[c.hue],x-22,y-22,44,44);glitter(x,y,5,'#f4efff');
      }
      g.restore();
    }
  }
  return {frame(dt,t,wish,storm){
    if(t-stamp<1/35 || !w||!h)return;
    stamp=t;const reduced=quietMotion.matches;
    g.clearRect(0,0,w,h);
    g.globalAlpha=1;g.drawImage(sky,0,0,w,h);
    bokeh.forEach(([x,y,r],i)=>{
      g.globalAlpha=.22*(reduced?1:(.60+.40*Math.sin(t*.78+x*36)));
      g.drawImage(glows[i%3],x*w-r,y*h-r,r*2,r*2);
    });
    accents.forEach(([x,y,r],i)=>{
      g.globalAlpha=.34+(reduced?.24:.23+.23*Math.sin(t*.89+x*81));
      g.drawImage(glows[i%3],x*w-r*2.43,y*h-r*2.43,r*4.86,r*4.86);
      glitter(x*w,y*h,r,palette[i%3],1.19);
    });
    if(!reduced){meteor(t,5.8,.94,.085);meteor(t,11.8,.44,.12);}
    for(const p of particles){
      if(p.extra&&storm<=.01)continue;
      if(!reduced){
        p.y+=(.007+p.depth*.038+storm*.10)*dt*1.6;
        p.x+=(Math.sin(t*.60+p.wiggle)*(.007+p.depth*.011)-storm*.025)*dt*1.6;
        if(p.y>1.012){p.y=-.012;p.x=random();}
        if(p.x>1.012)p.x=0;if(p.x<-.012)p.x=1;
      }
      g.globalAlpha=(.20+p.depth*.51)*(p.extra?storm:.65)*(reduced?.71:1);
      const id=p.shade>.81?2:p.shade>.44?1:0;
      const r=p.r*(.63+p.depth*.58), x=p.x*w,y=p.y*h;
      if(p.extra||p.r>1.35){
        const q=(r+storm)*3.3;g.drawImage(glows[id],x-q,y-q,q*2,q*2);
      }
      if(p.extra&&p.r>1.23)glitter(x,y,r,palette[id]);
      else {g.fillStyle=palette[id];g.beginPath();g.arc(x,y,r*.67,0,Math.PI*2);g.fill();}
    }
    if(wish>.001){
      const starRect=star.getBoundingClientRect(),box=canvas.getBoundingClientRect();
      const x=starRect.x+starRect.width/2-box.x,y=starRect.y+starRect.height/2-box.y;
      const progress=1-Math.sqrt(wish), radius=Math.min(w*.55,h*.86);
      g.save();g.globalCompositeOperation='screen';
      if(!reduced){
        for(let j=0;j<2;j++){
          const phase=Math.max(0,(progress-.094*j)/(1-.094*j));
          const r=(8+(1-(1-phase)**2.1)*radius*.69);
          g.globalAlpha=(j?.50:.8)*(1-phase)**2.1*smoothstep(0,.038,phase);
          g.lineWidth=j?1:2;g.setLineDash(j?[2,7]:[]);
          const rim=g.createLinearGradient(x-r,y,x+r,y);
          rim.addColorStop(0,'#87fff1');rim.addColorStop(.46,'#c5b8ff');rim.addColorStop(1,'#f8a4e8');
          g.strokeStyle=rim;g.shadowColor='#aa9bff';g.shadowBlur=18;
          g.beginPath();g.ellipse(x,y,r,r*.53,-.34,0,Math.PI*2);g.stroke();
        }
        g.setLineDash([]);g.shadowBlur=0;
      }
      const count=reduced?20:99;
      for(let i=0;i<count;i++){
        const a=i*2.399963, d=(.13+(i%21)*.034)*(reduced?.29:(1-(1-progress)**2.24))*radius;
        const px=x+Math.cos(a)*d,py=y+Math.sin(a)*d*.79+(reduced?0:progress**2*101);
        const r=(1.7+(i%7)*.61)*(1-progress*.31);
        g.globalAlpha=Math.sqrt(wish)*(.32+(i%6)*.128);
        g.drawImage(glows[i%3],px-r*2,py-r*2,r*4,r*4);
        if(i%5===0)glitter(px,py,r,palette[i%3]);
      }
      g.restore();
    }
    fly(t,reduced);
    g.globalAlpha=1;
  }};
}

function smoothstep(a,b,x){
  const p=limits((x-a)/(b-a),0,1);return p*p*(3-2*p);
}

function makeSong(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  const context=new Audio();
  const master=context.createGain();master.gain.value=0;master.connect(context.destination);
  const delay=context.createDelay(1);delay.delayTime.value=.31;
  const echo=context.createGain();echo.gain.value=.21;delay.connect(echo).connect(master);echo.connect(delay);
  let playing=false,scheduler,when=0,idx=0,lastNote=-4;
  const beat=.55;
  const tune=[[67,1.5],[69,.5],[67,1],[64,3],[67,1.5],[69,.5],[67,1],[64,3],
    [74,2],[74,1],[71,3],[72,2],[72,1],[67,3],[69,2],[69,1],[72,1.5],[71,.5],[69,1],
    [67,1.5],[69,.5],[67,1],[64,3],[69,2],[69,1],[72,1.5],[71,.5],[69,1],[67,1.5],[69,.5],[67,1],[64,3],
    [74,2],[74,1],[77,1.5],[74,.5],[71,1],[72,3],[76,3],[72,1],[67,1],[64,1],[67,1.5],[65,.5],[62,1],[60,4],[0,3]];
  function bell(midi,time,vol=.17,length=1.42){
    const hz=440*2**((midi-69)/12);
    for(const [ratio,a,decay] of [[1,1,length],[2.006,.24,length*.51],[3.01,.065,length*.28]]){
      const osc=context.createOscillator(),g=context.createGain();osc.frequency.value=hz*ratio;
      g.gain.setValueAtTime(.0001,time);g.gain.exponentialRampToValueAtTime(vol*a,time+.027);
      g.gain.exponentialRampToValueAtTime(.0001,time+decay);
      osc.connect(g);g.connect(master);g.connect(delay);osc.start(time);osc.stop(time+decay+.03);
    }
  }
  function schedule(){
    if(!playing)return;
    if(when<context.currentTime)when=context.currentTime+.04;
    while(when<context.currentTime+.24){
      const [note,duration]=tune[idx];
      if(note)bell(note,when,.143,1.53);
      if([0,4,8,11,14,20,24,29,33,37,39,44].includes(idx))bell([48,55,53][idx%3],when,.059,2.24);
      idx=(idx+1)%tune.length;lastNote=when;when+=duration*beat;
    }
  }
  return {
    async start(){await context.resume();if(playing)return;playing=true;
      const now=context.currentTime;master.gain.setTargetAtTime(.47,now,.10);when=Math.max(now+.06,lastNote+1.35);schedule();scheduler=setInterval(schedule,90);},
    stop(){playing=false;clearInterval(scheduler);master.gain.setTargetAtTime(0,context.currentTime,.14);},
    twinkle(low=false){const now=context.currentTime;[72,76,79,84].forEach((n,i)=>bell(n-(low?12:0),now+i*.075,.112,.96));},
    bloom(expand){
      const now=context.currentTime;
      (expand?[59,66,71,74,78,81,86]:[86,81,78,74,71,66,59]).forEach((n,i)=>bell(n,now+i*.108,.07+i%3*.008,1.55));
    },
    stardrop(tone){const now=context.currentTime;bell([83,86,90][tone%3],now,.075,1.32);},
  };
}
