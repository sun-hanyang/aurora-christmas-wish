import {handPose,handLines,gestureLatch,openPalmHold} from './gestures.js';

const base = new URL('./vendor/mediapipe/',import.meta.url);
let model;
async function loadModel() {
  if(!model) model=(async()=>{
    const {HandLandmarker,FilesetResolver}=await import('./vendor/mediapipe/vision_bundle.mjs');
    const kit=await FilesetResolver.forVisionTasks(new URL('wasm',base).href);
    return HandLandmarker.createFromOptions(kit,{
      baseOptions:{modelAssetPath:new URL('hand_landmarker.task',base).href,delegate:'CPU'},
      runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.55,minHandPresenceConfidence:.53,minTrackingConfidence:.54,
    });
  })().catch(error=>{model=null;throw error;});
  return model;
}

function friendlyError(error){
  switch(error.name){
    case 'NotAllowedError': case 'PermissionDeniedError': case 'SecurityError':
      return '摄像头权限未开启。请在浏览器地址栏允许访问，或用鼠标和触屏继续。';
    case 'NotFoundError': case 'DevicesNotFoundError':
      return '没有检测到摄像头。仍可拖动圣诞树，点击星星许愿。';
    case 'NotReadableError': case 'TrackStartError':
      return '摄像头暂不可用。请关闭其他占用摄像头的应用后重试。';
    default:
      return '暂时无法启动手势识别。请重试，或用鼠标和触屏继续。';
  }
}

export function setupCamera({toggle,close,label,card,feed,video,overlay,message,status,canScatter,onPose,onAction}){
  let stream=null, active='off', version=0, frame=0;
  const ctx=overlay.getContext('2d');
  const latch=gestureLatch();
  const palm=openPalmHold();
  const setStatus=text=>{if(status.textContent!==text)status.textContent=text;};
  function renderState(next){
    active=next;
    toggle.setAttribute('aria-pressed',String(next!=='off'));
    toggle.setAttribute('aria-busy',String(next==='loading'));
    label.textContent=next==='off'?'开启手势控制':next==='loading'?'正在启动 · 点击取消':'关闭手势控制';
  }
  function stop(){
    version++;
    cancelAnimationFrame(frame);
    if(stream)stream.getTracks().forEach(track=>track.stop());
    stream=null;
    video.srcObject=null;card.hidden=true;card.classList.remove('tracking');
    ctx.clearRect(0,0,overlay.width,overlay.height);
    renderState('off');latch.reset();palm.reset();card.style.removeProperty('--charge');onPose(null);
  }
  function showError(text){message.textContent=text;message.hidden=false;}
  function draw(points){
    const w=overlay.width,h=overlay.height;
    ctx.clearRect(0,0,w,h);
    if(!points)return;
    ctx.lineWidth=Math.max(1.75,w*.0037);ctx.strokeStyle='#9dffe5e6';
    ctx.beginPath();
    for(const [a,b] of handLines){ctx.moveTo(points[a].x*w,points[a].y*h);ctx.lineTo(points[b].x*w,points[b].y*h);}
    ctx.stroke();
    points.forEach((p,i)=>{
      ctx.beginPath();ctx.arc(p.x*w,p.y*h,w*(i===4||i===8?.0061:.0033),0,2*Math.PI);
      ctx.fillStyle=i===4||i===8?'#f4e5ff':'#9eefff';ctx.fill();
    });
  }
  async function start(){
    message.hidden=true;
    if(!window.isSecureContext || !navigator.mediaDevices?.getUserMedia){
      showError('请用本地预览或 HTTPS 打开页面来使用摄像头。');return;
    }
    const run=++version;
    renderState('loading');
    try{
      const granted=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}}});
      if(run!==version){granted.getTracks().forEach(track=>track.stop());return;}
      stream=granted;
      stream.getVideoTracks()[0]?.addEventListener('ended',()=>{
        if(run!==version)return;
        stop();showError('摄像头已断开。可以重新开启，或拖动圣诞树继续。');
      });
      video.srcObject=stream;
      card.hidden=false;setStatus('正在加载手势识别…');
      await video.play();
      if(run!==version)return;
      const vw=video.videoWidth||640,vh=video.videoHeight||480;
      overlay.width=vw;overlay.height=vh;feed.style.aspectRatio=String(Math.max(1.2,vw/vh));
      const detector=await loadModel();
      if(run!==version)return;
      renderState('on');setStatus('请将一只手伸进画面');
      let previous='move',lastVideoTime=-1,lastInference=0,lastSeen=0;
      const tick=now=>{
        if(run!==version)return;
        if(video.readyState>=2 && video.currentTime!==lastVideoTime && now-lastInference>=43){
          lastInference=now;lastVideoTime=video.currentTime;
          try{
            const {landmarks}=detector.detectForVideo(video,now);
            const points=landmarks?.[0];
            draw(points);
            if(points){
              const pose=handPose(points,vw/vh,previous);
              if(pose){
                lastSeen=now;previous=pose.kind;
                card.classList.add('tracking');
                const hold=palm.update(pose,now);
                const opening=canScatter()&&pose.open&&hold.progress>0;
                const labels={move:'手掌已识别',pinch:'检测到捏合',fist:'检测到握拳'};
                setStatus(opening?'保持张掌…':labels[pose.kind]);
                card.style.setProperty('--charge',opening?hold.progress:0);
                onPose({...pose,kind:opening?'spread':pose.kind,charge:opening?hold.progress:0});
                if(hold.trigger&&opening)onAction('spread');
                const action=latch.update(pose.kind,now);
                if(action)onAction(action);
              }
            }else if(lastSeen===0||now-lastSeen>280){
              card.classList.remove('tracking');setStatus('请将一只手伸进画面');
              onPose(null);previous='move';latch.reset();palm.reset();card.style.removeProperty('--charge');
            }
          }catch(error){
            console.warn('Gesture detection stopped:',error);
            stop();showError('手势识别已中断。请重新开启摄像头，或拖动旋转。');return;
          }
        }
        frame=requestAnimationFrame(tick);
      };
      frame=requestAnimationFrame(tick);
    }catch(error){
      if(run!==version)return;
      stop();showError(friendlyError(error));
      if(!['NotAllowedError','NotFoundError','NotReadableError'].includes(error.name)) console.warn('Camera startup:',error);
    }
  }
  toggle.addEventListener('click',()=>active==='off'?start():stop());
  close.addEventListener('click',()=>{stop();toggle.focus({preventScroll:true});});
  window.addEventListener('pagehide',stop);
}
