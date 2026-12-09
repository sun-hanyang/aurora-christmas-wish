const fingers = [[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
export const handLines = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,9],[9,13],[13,17],[17,0],
  ...fingers.flatMap(chain=>chain.slice(0,-1).map((id,i)=>[id,chain[i+1]]))];

function distance(a,b,aspect){ return Math.hypot((a.x-b.x)*aspect,a.y-b.y,((a.z??0)-(b.z??0))*aspect*.64); }
function angle(a,b,c,aspect){
  const x=[(a.x-b.x)*aspect,a.y-b.y,((a.z??0)-(b.z??0))*aspect*.78];
  const y=[(c.x-b.x)*aspect,c.y-b.y,((c.z??0)-(b.z??0))*aspect*.78];
  return (x[0]*y[0]+x[1]*y[1]+x[2]*y[2])/Math.max(.000001,Math.hypot(...x)*Math.hypot(...y));
}

export function handPose(points, aspect = 4/3, previous = 'move'){
  if(!points || points.length !== 21)return null;
  const d = (a,b)=>distance(points[a],points[b],aspect);
  const scale = Math.max(.016,d(0,9)*.59+d(5,17)*.41);
  const bent = fingers.map(([root,pip,,tip])=>{
    return angle(points[root],points[pip],points[tip],aspect) > -.04 ||
      (d(0,tip)<d(0,pip)*.94 && d(root,tip)<scale*.61);
  });
  const fist = bent.every(Boolean) && fingers.every(([root,,,tip])=>d(root,tip)<scale*.80);
  const pinch = !fist && d(4,8)/scale < (previous==='pinch'?.40:.29);
  const open = !fist && !pinch && fingers.every(([root,pip,,tip])=>
    angle(points[root],points[pip],points[tip],aspect)<-.60 && d(root,tip)>scale*.68)
    && d(4,8)>scale*.62 && d(8,20)>d(5,17)*.97;
  const x=1-(points[0].x*.18+points[5].x*.26+points[9].x*.32+points[17].x*.24);
  const y=points[0].y*.18+points[5].y*.26+points[9].y*.32+points[17].y*.24;
  return {kind:fist?'fist':pinch?'pinch':'move',x,y,scale,open};
}

export const PALM_HOLD = 820;

// A moving palm rotates the scene. Only a still, fully splayed palm starts the bloom.
export function openPalmHold(){
  let anchor=null, fired=false;
  return {
    update(pose,now){
      if(!pose?.open){anchor=null;fired=false;return {progress:0,trigger:false};}
      if(fired)return {progress:1,trigger:false};
      if(!anchor || Math.abs(anchor.scale-pose.scale)>.044 ||
        Math.hypot((anchor.x-pose.x)*1.23,anchor.y-pose.y)>.040){
        anchor={...pose,since:now};
      }
      const progress=Math.min(1,(now-anchor.since)/PALM_HOLD);
      if(progress===1){fired=true;return {progress,trigger:true};}
      return {progress,trigger:false};
    },
    reset(){anchor=null;fired=false;},
  };
}

export function gestureLatch(){
  let candidate = 'move', since = 0, latched = 'move';
  return {
    update(kind, now){
      if(candidate!==kind){candidate=kind;since=now;}
      const hold = kind==='fist'?180:kind==='pinch'?65:90;
      if(candidate!==latched && now-since>=hold){
        latched=candidate;
        return latched==='move'?null:latched;
      }
      return null;
    },
    reset(){candidate=latched='move';since=0;},
  };
}
