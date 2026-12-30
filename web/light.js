'use strict';
// A nearest-curve lookup texture encodes influence, arc length, color and a soft halo.
// Only the lightning and the light it casts move. The illustrated character is stable.
function field(net) {
  const w=net.w>>1,h=net.h>>1, bytes=new Float32Array(w*h*4);
  for (const {p,width,gold} of net.paths) {
    const r=width*2;
    for(let i=1;i<p.length;i++) {
      const [x,y,d]=p[i-1], [u,v,e]=p[i], dx=u-x, dy=v-y, len2=dx*dx+dy*dy;
      const right=Math.min(w,Math.ceil((Math.max(x,u)+r)*.5)),bottom=Math.min(h,Math.ceil((Math.max(y,v)+r)*.5));
      const left=Math.max(0,Math.floor((Math.min(x,u)-r)*.5)), top=Math.max(0,Math.floor((Math.min(y,v)-r)*.5));
      for(let j=top;j<bottom;j++)for(let k=left;k<right;k++){
        const a=2*k+1-x,b=2*j+1-y,l=Math.min(1,Math.max(0,(a*dx+b*dy)/len2));
        const a2=a-l*dx,b2=b-l*dy, z=(a2*a2+b2*b2)/(width*width);
        const f=(j*w+k)*4, halo=Math.exp(-1.38*z);
        if(halo>bytes[f+3]){
          bytes[f]=Math.exp(-3.8*z);
          bytes[f+1]=(d+(e-d)*l)/3000;
          bytes[f+2]=gold;
          bytes[f+3]=halo;
        }
      }
    }
  }
  return [w,h,bytes];
}
const baseVert=`#version 300 es
out vec2 uv;
uniform vec4 crop;
void main() {
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
  uv=crop.xy+p*crop.zw;
}`;
const baseFrag=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 rgb;
uniform sampler2D img, path;
uniform vec4 energy;
uniform vec4 geo;
uniform vec4 burst;
uniform vec4 shock[4];
uniform int waveCount;
float peak(float x){return max(0.,1.-abs(x));}
void main(){
  vec4 m=texture(path,uv);
  vec2 p=uv*geo.xy;
  float tm=energy.x, strength=energy.y, scale=energy.z, wave=m.g*3000.;
  float spin=tm*6.2831853/9.;
  float a=wave*.034-spin*14.;
  float b=wave*.061-spin*19.;
  float hot=sin(a + sin(.024*p.y+spin*7.))*.5+.5;
  float packet=hot*hot*(.6+.4*cos(b));
  // A narrow leading edge, followed by a weaker return along the same ink.
  float travel=burst.y-wave*.00038/scale;
  float hit=burst.x*(1.37*smoothstep(-.074,.0,travel)*(1.-smoothstep(.0,.205,travel))
                    +.64*peak((travel-.39)/.21)+.31*peak((travel-.93)/.36));
  float power=(.11+.56*packet)*burst.z+hit;
  vec2 drift=vec2(sin(p.y*.051+p.x*.018-spin*9.),cos(p.x*.039-p.y*.024-spin*8.));
  drift+=.53*vec2(sin(p.x*.11+p.y*.078-spin*23.),sin(p.y*.093+p.x*.075-spin*21.));
  drift+=.21*vec2(cos(p.y*.24-p.x*.12+spin*34.),sin(p.x*.2+p.y*.19-spin*44.));
  vec3 paint=texture(img,uv).rgb;
  // Separate blue and gold at crossings before moving either stroke.
  float warm=smoothstep(.46,.89,paint.r)*(1.-smoothstep(.04,.29,paint.b-paint.r));
  float cold=(1.-warm)*(1.-m.b);
  vec2 local=(p-geo.zw)/scale;
  float outside=smoothstep(48.,134.,length(local*vec2(.76,1.38)));
  float gain=m.r*strength*cold;
  float yellow=m.b*strength*outside;
  // The gold packet follows a continuous length coordinate across the four
  // exposed parts of the stroke. Keep in sync with goldCurrent in storm.js.
  float goldScale=geo.y>geo.x ? 2.08 : 1.;
  float runner=fract(tm*(8./9.)-wave/(432.*goldScale));
  float sweep=smoothstep(.0,.085,runner)*(1.-smoothstep(.085,.42,runner));
  float train=smoothstep(.41,1.60,burst.z);
  float flow=clamp((.16+.80*sweep)*burst.z+.94*hit,0.,1.);
  float warmDrift=yellow*m.a*(.32+flow*1.45+min(hit,1.)*.86)*scale;
  vec2 at=uv+drift*(gain*outside*(1.85+power*2.45)+warmDrift)/geo.xy;
  // Wind skims the rocks along the foreground bolt after the blade moves.
  // Its narrow leading edge passes below the figure, with a softer wake.
  float wind=0.;
  if(burst.w>0.001){
    float ground=smoothstep(.70,.86,uv.y);
    if(geo.y>geo.x)ground=max(ground,smoothstep(165.,315.,abs(local.x))*smoothstep(-210.,0.,local.y));
    float along=local.x+.1*geo.x/scale+.53*(local.y-350.);
    float edge=(abs(along)-(burst.y-.14)*1780.)/84.;
    wind=ground*cold*burst.w*(exp2(-edge*edge)+.36*exp2(-.56*(edge+2.)*(edge+2.)));
    at+=vec2(-sign(along)*6.,1.6)*wind*(1.-.6*m.r)/geo.xy;
  }
  for(int i=0;i<waveCount;i++){
    vec2 v=p-shock[i].xy;
    // A low, oblique gust behind the two drawn streamers. No circular light ring.
    vec2 a=vec2(v.x*.904-v.y*.427,v.x*.427+v.y*.904);
    float d=length(a*vec2(.83,1.36));
    float k=(d-shock[i].z)/6.;
    float band=exp2(-k*k)*shock[i].w*smoothstep(.15,.91,abs(a.x)/max(3.,d));
    at+=v/max(2.,d)*band*(2.3+2.*k)/geo.xy;
  }
  vec3 c=texture(img,at).rgb;
  float blue=smoothstep(.32,1.,c.b)*smoothstep(.0,.25,c.b-c.r+.06);
  // Blue has a cool shadow. White-hot gold has no grey exposure pass.
  float quiet=clamp(1.-burst.z,0.,1.);
  float coolExposure=(power*.46-.24-quiet*.29)*gain*blue*outside;
  c*=1.+max(coolExposure,0.)+vec3(1.22,.72,.14)*min(coolExposure,0.);
  float light=m.a*(.034+.18*power)*(.42+blue)+m.r*packet*.22*blue;
  c+=vec3(.16,.59,1.)*strength*cold*(.055+.945*outside)*(light+.22*hit*m.a);
  c+=vec3(.10,.33,.66)*wind*(.12+.35*blue);
  if(yellow>.001){
    // At rest a hairline of honey colour rides the drawn core. The broad
    // surrounding white paint is kept luminous even in the quiet interval.
    float core=m.r*m.r;
    core*=core;
    core*=core;
    float white=smoothstep(.80,.99,paint.r)*smoothstep(.73,.98,paint.g);
    float idle=clamp(yellow*(1.-flow)*white,0.,1.);
    c.gb*=1.-vec2(.082,.35)*idle*m.a;
    c=mix(c,vec3(1.,.76,.28),min(1.,idle*core*.76));
    // The painted white center is already near clipping. The advancing
    // light falls on the amber flanks before the brief white return.
    float travelLight=sweep*(.60+.40*burst.z)*smoothstep(.14,.53,burst.z);
    float glow=yellow*(.11*packet*burst.z+.64*travelLight+.67*hit+.19*train+.07*energy.w);
    float flank=smoothstep(.004,.48,m.a);
    c+=vec3(1.,.48,.045)*glow*flank*(.79+.21*warm);
    c+=vec3(.49,.79,.91)*glow*m.r*(.38+.62*white);
  }
  rgb=vec4(c,1.);
}`;

// Additive strips share an analytic hot core and two scales of scattered light.
const sparkVert=`#version 300 es
layout(location=0) in vec2 point;
layout(location=1) in vec4 data;
uniform vec4 bounds;
out vec4 attr;
void main(){
  vec2 t=(point-bounds.xy)/bounds.zw;
  gl_Position=vec4(t*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
  attr=data;
}`;
const sparkFrag=`#version 300 es
precision highp float;
in vec4 attr;
out vec4 color;
uniform sampler2D silhouettes;
float edge(float d){return 1.-smoothstep(-.035,.035,d);}
void main(){
  if(attr.w<-.5){
    // Half-width and opacity vary along each inked leader. A narrow unlit edge
    // separates the cel-painted cyan from highlights already in the background.
    float brush=-attr.w;
    float f=clamp(attr.z,0.,1.);
    if(brush>6.5){
      // A tapered pale core, a saturated amber edge and bounced light.
      // Partial coverage keeps the amber visible over a cyan or white bolt.
      float d=abs(attr.x),aa=clamp(fwidth(attr.x)*.5,.002,.25);
      float band=1.-smoothstep(.19-aa,.19+aa,d);
      float hot=1.-smoothstep(.107-aa,.107+aa,d);
      float cover=band*f*.70;
      vec3 ink=mix(vec3(1.,.64,.03),vec3(1.,1.,.82),hot);
      vec3 light=vec3(1.,.48,.016)*(.59*exp2(-13.*d*d)+.16*exp2(-4.8*d*d));
      color=vec4(ink*cover+(light*attr.z+vec3(.29,.24,.12)*f*hot)*(1.-.38*cover),cover);
      return;
    }
    if(brush>4.5){
      float z=dot(attr.xy,attr.xy);
      vec3 bounce=brush<5.5 ? vec3(.045,.29,1.) : vec3(1.,.45,.045);
      color=vec4(bounce*f*exp2(-6.5*z)*max(0.,1.-z),0.);
      return;
    }
    float d=abs(attr.x);
    float aa=clamp(fwidth(attr.x)*.57,.035,.75);
    float outer=1.-smoothstep(.81-aa,.81+aa,d);
    float core=1.-smoothstep(.63-aa,.63+aa,d);
    float hot=1.-smoothstep(.36-aa,.36+aa,abs(attr.x+.055));
    bool gold=brush>1.5&&brush<2.5;
    vec3 ink=gold?vec3(.26,.095,.025):vec3(.012,.038,.116);
    vec3 base=gold?vec3(1.,.62,.13):vec3(.21,.68,1.);
    vec3 center=gold?vec3(1.,.98,.77):vec3(.80,1.,1.);
    vec3 rgb=mix(ink,mix(base,center,.64+.36*hot),core);
    if(brush>2.5&&brush<3.5)rgb=mix(ink,vec3(.072,.295,.83),core);
    if(brush>3.5)rgb=mix(ink,vec3(.32,.57,.97),.82*core);
    float opacity=outer*f*(.87+.13*core);
    color=vec4(rgb*opacity,opacity);
    return;
  }
  if(attr.w>1.5){
    // The shell removes its icon first. Retain only a short-lived electric silhouette.
    vec2 p=attr.xy;
    float age=attr.z, kind=floor(attr.w+.5);
    float mask=0.;
    vec3 base=vec3(.06,.58,1.);
    if(kind>=6.){
      vec2 st=clamp(p*.5+.5,vec2(.021),vec2(.979));
      mask=texture(silhouettes,vec2(st.x,(kind-6.+st.y)/12.)).r;
      mask*=edge(max(abs(p.x),abs(p.y))-.975);
    }else if(kind==3.){
      float folder=max(abs(p.x)-.92,max(p.y-.68,-p.y-.56-.19*edge(p.x+.16+p.y*.25)));
      mask=edge(folder);
      base=mix(vec3(.9,.34,.045),vec3(1.,.81,.24),edge(-p.y-.29)*(.68-.38*p.y));
    }else if(kind==4.){
      mask=edge(length(p)-.84);
      base=mix(vec3(.055,.57,.9),vec3(.42,.15,.9),p.y*.6+.5);
      base+=vec3(.85)*edge(max(-.25-p.x,abs(p.y)-(.46-p.x)*.6));
    }else{
      mask=edge(max(max(abs(p.x)-.69,abs(p.y)-.9),p.x-p.y-1.08));
      base=vec3(.44,.78,1.)-.22*p.y;
      base-=.32*edge(max(.18-p.x,p.y+.38));
      if(abs(p.x)<.42&&abs(p.y-.25)<.34&&abs(sin((p.y-.25)*13.))<.54)base*=.31;
    }
    if(age>=0.){
      // Break the silhouette along the same bent seam that the main bolt follows.
      float q=smoothstep(.148,.33,age);
      float up=clamp(-p.x,0.,1.);
      float seam=p.y+.51*p.x+.14*sin(4.2*p.x)-.095*sin(8.*p.x)-.11*up;
      float wedge=abs(seam)-q*(1.83+.15*cos(p.x*10.));
      float rim=1.-smoothstep(0.,.16,abs(wedge));
      mask*=mix(1.,smoothstep(-.015,.055,wedge),smoothstep(.105,.163,age));
      float load=smoothstep(.015,.19,age);
      float bands=step(.055,seam-.26*sin(p.x*2.))+.67*step(.39,p.y-.26*p.x);
      vec3 blue=mix(vec3(.07,.23,.58),vec3(.022,.06,.21),bands*.54);
      blue+=vec3(.015,.14,.34)*(1.-smoothstep(.42,.52,abs(seam)));
      base=mix(base,blue,kind>=5.?1.:load*.9);
      base=mix(base,vec3(.69,.96,1.),rim*load);
      float opacity=mask*(kind>=5.?.69:.98);
      color=vec4(base*opacity,opacity);
      return;
    }
    color=vec4(base*mask,0.);return;
  }
  float d=dot(attr.xy,attr.xy);
  vec3 tint=mix(vec3(.09,.43,1.),vec3(1.,.4,.045),attr.w);
  float glint=exp2(-d*119.);
  float halo=.37*exp2(-d*18.)+.115*exp2(-d*4.4);
  vec3 c=(.81*tint+vec3(.68,.75,.69))*glint+tint*halo;
  color=vec4(c*attr.z,0.);
}`;

function renderer(canvas,net,image,capture){
  const gl=canvas.getContext('webgl2',{alpha:false,depth:false,antialias:false,preserveDrawingBuffer:capture});
  if(!gl)throw Error('WebGL 2 required');
  function shader(kind,source){
    const sh=gl.createShader(kind);
    gl.shaderSource(sh,source);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh, gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    return sh;
  }
  function program(v,f,names){
    const id=gl.createProgram();
    gl.attachShader(id,shader(gl.VERTEX_SHADER,v));gl.attachShader(id,shader(gl.FRAGMENT_SHADER,f));
    gl.linkProgram(id);
    if(!gl.getProgramParameter(id,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(id));
    gl.useProgram(id);
    const result={id};
    for(const n of names.split(' ')) result[n]=gl.getUniformLocation(id,n);
    return result;
  }
  const scene=program(baseVert,baseFrag,'img path geo energy crop burst waveCount shock[0]');
  const textures=[];
  for(let n=0;n<2;n++){
    const t=gl.createTexture();textures.push(t);
    gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,t);
    gl.uniform1i(n?scene.path:scene.img,n);
    const [T,R,U]=[gl.TEXTURE_2D,gl.RGBA,gl.UNSIGNED_BYTE];
    if(n){
      const [w,h,pixels]=field(net);
      gl.texImage2D(T,0,gl.RGBA16F,w,h,0,R,gl.FLOAT,pixels);
    }else gl.texImage2D(T,0,R,R,U,image);
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(T,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(T,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }
  gl.uniform4f(scene.geo,net.w,net.h,net.x,net.y);
  const sparks=program(sparkVert,sparkFrag,'bounds silhouettes');
  const atlas=gl.createTexture();
  textures.push(atlas);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D,atlas);
  gl.uniform1i(sparks.silhouettes,2);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,24,24*12,0,gl.RED,gl.UNSIGNED_BYTE,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const slots=[];
  let used=0;
  const vao=gl.createVertexArray(), buf=gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,24,0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,4,gl.FLOAT,false,24,8);
  // Premultiplied ink shares the batch with additive light (alpha zero).
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const vertices=new Float32Array(6*6*24000);
  let cursor=0;
  function vertex(x,y,u,v,g,gold){
    vertices[cursor++]=x;vertices[cursor++]=y;vertices[cursor++]=u;vertices[cursor++]=v;
    vertices[cursor++]=g;vertices[cursor++]=gold;
  }
  function dot(x,y,w,h,glow,gold=0,theta=0){
    if(glow<.006||cursor>=vertices.length)return;
    const c=Math.cos(theta),s=Math.sin(theta),a=w*c,b=w*s,d=-h*s,e=h*c;
    vertex(x-a-d,y-b-e,-1,-1,glow,gold);vertex(x+a-d,y+b-e,1,-1,glow,gold);vertex(x-a+d,y-b+e,-1,1,glow,gold);
    vertex(x-a+d,y-b+e,-1,1,glow,gold);vertex(x+a-d,y+b-e,1,-1,glow,gold);vertex(x+a+d,y+b+e,1,1,glow,gold);
  }
  function echo(x,y,r,age,shape){
    if(age>.36||cursor>=vertices.length)return;
    let kind=typeof shape==='number'?shape:shape==='demo'?2:5;
    if(typeof shape==='string'&&shape.length===768&&used<12){
      const index=used++;
      if(slots[index]!==shape){
        const bytes=Uint8Array.from(atob(shape),s=>s.charCodeAt(0));
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,24*index,24,24,gl.RED,gl.UNSIGNED_BYTE,bytes);
        slots[index]=shape;
      }
      kind=6+index;
    }
    const a=x-r,b=x+r,c=y-r,d=y+r;
    vertex(a,c,-1,-1,age,kind);vertex(b,c,1,-1,age,kind);vertex(a,d,-1,1,age,kind);
    vertex(a,d,-1,1,age,kind);vertex(b,c,1,-1,age,kind);vertex(b,d,1,1,age,kind);
  }
  // Connected triangle pairs avoid double-bright beads at every joint.
  function ribbon(points,gold=0){
    let ax,ay,bx,by,pow;
    for(let i=0;i<points.length;i++){
      const [x,y,r,g]=points[i],u=points[i-1]||points[i],v=points[i+1]||points[i];
      const dx=v[0]-u[0],dy=v[1]-u[1],scale=r/Math.max(.01,Math.sqrt(dx*dx+dy*dy));
      const cx=x-dy*scale,cy=y+dx*scale,ex=x+dy*scale,ey=y-dx*scale;
      if(i&&cursor<vertices.length&&(pow>.005||g>.005)){
        vertex(ax,ay,-1,0,pow,gold);vertex(bx,by,1,0,pow,gold);vertex(cx,cy,-1,0,g,gold);
        vertex(cx,cy,-1,0,g,gold);vertex(bx,by,1,0,pow,gold);vertex(ex,ey,1,0,g,gold);
      }
      ax=cx;ay=cy;bx=ex;by=ey;pow=g;
    }
  }
  const waves=new Float32Array(16);
  let waveCount=0;
  function shock(x,y,r,a){
    if(waveCount<4&&a>.003)waves.set([x,y,r,a],4*waveCount++);
  }
  function finish(rect,t,power,scale,charge,burst){
    const [x,y,w,h]=rect;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.disable(gl.BLEND);
    gl.useProgram(scene.id);
    gl.bindVertexArray(null);
    gl.uniform4f(scene.crop,x/net.w,y/net.h,w/net.w,h/net.h);
    gl.uniform4f(scene.energy,t,power,scale,charge);
    gl.uniform4fv(scene.burst,burst);
    gl.uniform1i(scene.waveCount,waveCount);
    if(waveCount)gl.uniform4fv(scene['shock[0]'],waves);
    waveCount=0;
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.useProgram(sparks.id);
    gl.uniform4f(sparks.bounds,x,y,w,h);
    gl.enable(gl.BLEND);gl.bindVertexArray(vao);
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STREAM_DRAW,0,cursor);
    gl.drawArrays(gl.TRIANGLES,0,cursor/6);
    cursor=0;used=0;
  }
  function destroy(){
    gl.deleteBuffer(buf);gl.deleteVertexArray(vao);
    textures.forEach(t=>gl.deleteTexture(t));
    for(const p of [sparks,scene]){
      gl.getAttachedShaders(p.id).forEach(s=>gl.deleteShader(s));
      gl.deleteProgram(p.id);
    }
  }
  return {dot,ribbon,finish,destroy,shock,echo};
}
