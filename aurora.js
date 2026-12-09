// A low-resolution procedural sky. The glasswork and stars render on separate layers.
const vertex = `#version 300 es
out vec2 uv;
void main(){
  vec2 corner=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  uv=corner;
  gl_Position=vec4(corner*2.-1.,0.,1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 pixel;
uniform float uTime,uAspect,uWish,uStorm,uBloom;

float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
  float a=.53,s=0.;
  mat2 r=mat2(.8,.6,-.6,.8);
  for(int i=0;i<4;i++){s+=a*noise(p);p=r*p*2.07+8.1;a*=.51;}
  return s;
}

vec3 curtain(vec2 p,float t,float echo){
  float x=p.x, y=p.y;
  float ridge=.56 + .09*sin(x*6.55+t*.35+echo) + .105*sin(x*10.9+t*.16-1.+echo*1.8);
  ridge+=.087*sin(x*3.8+1.+echo)-echo*.192+(noise(vec2(x*7.,t*.18))-.5)*.046;
  x+= (y-ridge)*(.14+.09*sin(7.*x)) + .01*sin(26.*y+t*.32);
  float strands=fbm(vec2(x*78.+echo*7.,(y-ridge)*3.8+t*.12));
  float threads=noise(vec2(x*221.+echo*18.,t*.09));
  float y0 = ridge+.027*(strands-.5);
  float above=y-y0;
  float edge=exp(-abs(above)/(above>0.?.030:.010));
  float fan=exp(-max(0.,above)*10.)*smoothstep(-.012,.025,above);
  float breadth=exp(-pow((x-.724)/.39,4.))*(.43+.57*smoothstep(.28,.88,x));
  float strandlight=(.18+pow(clamp(strands*1.45,0.,1.),2.7)*.93)*(.57+threads*.63);
  vec3 mint=vec3(.086,.62,.55), lav=vec3(.50,.19,.73);
  float hue=smoothstep(.27,.89,.08+smoothstep(.56,1.,x)*.49+x*.14+above*1.59+echo*.42+strands*.14);
  vec3 color=mix(mint,lav,hue);
  return breadth*(edge*color*(.53+.51*strandlight)+fan*strandlight*color*.75);
}

void main(){
  vec2 p=uv;
  float t=uTime*.43;
  vec2 q=vec2((p.x-.54)*min(uAspect,1.52),p.y-.49);
  vec2 clouduv=vec2(p.x*4.1,p.y*4.9);
  float fog=fbm(clouduv+vec2(fbm(clouduv*1.2+3.),fbm(clouduv*1.13-7.))*1.7+vec2(t*.026,0.));
  float fine=fbm(clouduv*2.5+vec2(9.,3.)+fog*1.8);
  float space=exp(-dot(q*vec2(1.26,1.09),q*vec2(1.26,1.09))*5.7);
  vec3 col=vec3(.019,.024,.066) + vec3(.021,.018,.071)*space;
  float diag=.61+(p.x-.58)*.65+.10*sin(9.*p.x)+.024*sin(t*.8);
  float milky=exp(-pow((p.y-diag)/.146,2.));
  milky*=smoothstep(.1,.69,p.x)*(1.-smoothstep(.81,1.08,p.x));
  float knots=pow(fog*1.17,2.8)*(.5+fine*.94);
  col+=vec3(.23,.14,.47)*knots*(milky*.94+space*.44);
  col+=vec3(.071,.135,.21)*knots*exp(-pow((p.y-.18)/.23,2.))*space;
  col+=curtain(p,t,0.)*.55 + curtain(p+vec2(.085,-.047),t*.82,1.)*.36;
  vec2 atTree=vec2((p.x-.565)*1.65,(p.y-.42)*1.23);
  if(uAspect<.9){ atTree.x=(p.x-.5)*1.2; atTree.y=(p.y-.45)*1.4; }
  float pulse=exp(-dot(atTree,atTree)*7.1);
  col+=pulse*(vec3(.054,.071,.14)*(.46+.64*knots)+vec3(.10,.093,.23)*uWish+vec3(.018,.07,.105)*uStorm);
  col+=uBloom*vec3(.057,.040,.146)*pulse*knots + sin(uBloom*3.14159265)*vec3(.037,.089,.137)*pulse;
  float vignette=smoothstep(.17,.80,length((uv-.5)*vec2(1.14,.70)));
  col*=1.-.39*vignette;
  col+= (hash(gl_FragCoord.xy)-.5)*.014;
  pixel=vec4(max(col,0.),1.);
}`;

export function makeAurora(canvas, reduced){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'low-power',depth:false,stencil:false});
  if(!gl)return null;
  function shader(type,source){
    const object=gl.createShader(type);
    gl.shaderSource(object,source);gl.compileShader(object);
    if(!gl.getShaderParameter(object,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(object));
    return object;
  }
  const program=gl.createProgram();
  const vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,fragment);
  gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
  gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const time=gl.getUniformLocation(program,'uTime');
  const aspect=gl.getUniformLocation(program,'uAspect');
  const flash=gl.getUniformLocation(program,'uWish');
  const snow=gl.getUniformLocation(program,'uStorm');
  const expansion=gl.getUniformLocation(program,'uBloom');
  let last=-1,dirty=true,lost=false,staleFlash=0,staleSnow=0,previousBloom=0;
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const factor=Math.min(w<730?.69:.65,1024/Math.max(w,1),860/Math.max(h,1));
    canvas.width=Math.max(1,Math.round(w*factor));canvas.height=Math.max(1,Math.round(h*factor));
    gl.viewport(0,0,canvas.width,canvas.height);gl.uniform1f(aspect,w/Math.max(h,1));dirty=true;
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
  canvas.addEventListener('webglcontextlost',()=>{lost=true;observer.disconnect();canvas.hidden=true;},{once:true});
  return function paint(now,wish,storm,bloom){
    if(lost||(!dirty&&now-last<1/24))return;
    if(!dirty&&reduced.matches&&wish===0&&storm===0&&staleFlash===0&&staleSnow===0&&bloom===previousBloom)return;
    last=now;dirty=false;staleFlash=wish;staleSnow=storm;previousBloom=bloom;
    gl.uniform1f(time,reduced.matches?1.9:now);gl.uniform1f(flash,wish);gl.uniform1f(snow,storm);gl.uniform1f(expansion,bloom);
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
}
