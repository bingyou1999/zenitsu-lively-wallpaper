'use strict';
const canvas=document.getElementById('scene');
const capture=location.hash.startsWith('#capture');
const preview=location.hash==='#preview'||window.standalone;
const options={strength:85,tempo:100,framerate:1,picture:0,surge:true,iconfx:true,air:true,burst:100,rings:85};
const TAU=2*Math.PI,{sin,cos,exp,min,max,abs,floor,hypot}=Math;
const unit=n=>min(1,max(0,n)),fract=n=>n-floor(n);
const smooth=x=>{const k=unit(x);return k*k*(3-2*k)};
const hash=n=>fract(43758.5453*sin(n*78.233+6.657));
const spike=(v,w)=>max(0,1-abs(v)/w);
let graphics,network,rect,version=0,playingTime=0,anim=0,previous=0,nextTime=0,paused=false;
let pointer=[-100,-100],icons=[],hits=[],newest=0,activity=0;
function resize(){
  const scale=min(devicePixelRatio||1,Math.sqrt(3250000/(innerWidth*innerHeight)));
  canvas.width=Math.round(innerWidth*scale);canvas.height=Math.round(innerHeight*scale);
  if(!network)return;
  const {w,h}=network, k=min(w/canvas.width,h/canvas.height),width=k*canvas.width,height=k*canvas.height;
  const center=k=>Math.min(h-height,Math.max(0,k-height*.5));
  rect=[(w-width)*.5,center(options.picture?max(1075,1470-height*.5):h*.54),width,height];
}
function populate(){
  const id=++version, original=Number(options.picture)===1;
  const img=new Image();
  img.onload=()=>{
    if(version!==id)return;
    const net=traces(original);
    if(graphics)graphics.destroy();
    graphics=renderer(canvas,net,img,capture);
    network=net;
    resize();
    window.frameAt=paint;
    paint(playingTime);
    resume();
  };
  img.src=(window.embedded||[])[original?1:0]||(original?'source.jpg':'zenitsu.png');
}
function resume(){
  cancelAnimationFrame(anim);previous=nextTime=0;
  if(!paused&&!document.hidden&&!capture&&graphics)anim=requestAnimationFrame(frame);
}
function frame(now){
  const step=1000/([24,30,60][options.framerate]||30),dt=now-previous;
  if(now+.6>=nextTime){
    playingTime+=previous?min(.1,dt*.001)*options.tempo*.01:0;
    previous=now;
    nextTime=(now-nextTime>step?now:nextTime)+step;
    paint(playingTime);
  }
  anim=requestAnimationFrame(frame);
}
function branch(x,y,x2,y2,rough,gain,radius,gold,seed,travel=1,taper=true){
  const dx=x2-x,dy=y2-y,len=max(.01,hypot(dx,dy)),count=min(155,max(6,Math.ceil(len/7)));
  const pts=[];
  for(let i=0;i<=count;i++){
    const u=i/count;
    if(u>travel)break;
    const q=(1-abs(2*u-1)**4)*rough*(.45*sin(u*15+seed)+.35*sin(u*37+seed*7)+(hash(seed+i)-.5));
    const fade=taper?1-u*.9:1;
    pts.push([x+dx*u+q*dy/len,y+dy*u-q*dx/len,radius*(.55+hash(i-seed)*.64)*fade,gain*fade]);
  }
  graphics.ribbon(pts,gold);
}
// Main discharge and two progressively softer returns, shared by the
// landscape and the live desktop. Keep the delays aligned with baseFrag.
function discharge(dt){
  return smooth((dt+.074)/.074)*smooth(1-dt/.205)
        +.64*spike(dt-.39,.21)+.31*spike(dt-.93,.36);
}
// Follow the ink from the sleeve to the crown. A leading filament peels
// outward into negative space, then rejoins the illuminated contour.
function goldCurrent(path,t,s,b){
  const {zone,p,offset,end,id}=path;
  const k=options.picture ? 2.08 : 1;
  const turn=TAU*t/9,span=end-offset,step=path.tip ? 3.5 : 5;
  const main=[],lifted=[];
  const quiet=smooth((b.level-.14)/.39);
  for(let j=1;j<p.length;j++){
    const [x,y,d]=p[j-1],[x2,y2,to]=p[j],len=to-d;
    const n=Math.ceil(len/(step*k));
    for(let i=j===1?0:1;i<=n;i++){
      const f=i/n,dist=d+f*len,u=(dist-offset)/span;
      const trail=fract(t*8/9-dist/(432*k));
      const sweep=smooth(trail/.085)*smooth((.42-trail)/.335)*quiet;
      const dt=b.dt-dist*.00038/(options.picture?1.55:1);
      const hit=b.intensity*discharge(dt);
      const wake=b.intensity*smooth((dt+.025)/.083)*smooth((.48-dt)/.32);
      const force=min(1.32,hit+.46*wake);
      const side=min(14*k,span*.32);
      const fade=smooth((dist-offset)/side)*smooth((end-dist)/side);
      const kink=sin(dist*.089/k-turn*15+id)+.57*sin(dist*.229/k-turn*27)
                +.41*sin(dist*.411/k+turn*33+id);
      const jitter=(.70+.96*sweep+1.52*hit)*k*fade*kink;
      const a=x+f*(x2-x)+jitter*(y2-y)/len,c=y+f*(y2-y)-jitter*(x2-x)/len;
      const light=fade*s*(.07*b.level+1.08*sweep+1.36*force);
      main.push([a,c,k*(3.4+6*sweep+8*force),light]);
      if(!zone)continue;

      // The hair is on the inside of each bend. Lift to the outside, with a
      // shorter throw where the warm stroke passes in front of the fringe.
      const arch=sin(Math.PI*u)**.65;
      const crown=zone==='crown',fringe=zone==='fringe',rim=zone==='rim';
      const left=zone==='shoulder';
      const nx=crown ? (u-.5)*.86 : rim ? .90 : -.94;
      const ny=crown ? -1 : rim ? -.65*(1-u) : left ? -.42 : -.16;
      const size=fringe ? .43 : crown ? 1-.78*smooth((c-(options.picture?735:267))/(30*k)) : 1;
      const travel=sin(dist*.042/k-turn*11+id);
      const lift=k*arch*size*((8+15*sweep+19*force)*(1+.18*travel)+3.6*kink);
      const strength=s*fade*min(1.32,(.10+.92*sweep)*quiet+1.02*force);
      const radius=k*(3.5+6.9*sweep+9.3*force)*(.81+.25*travel)*(.25+.75*arch);
      lifted.push([a+nx*lift,c+ny*lift,radius,strength]);
    }
  }
  graphics.ribbon(main,1);
  if(lifted.length)graphics.ribbon(lifted,-7);
}

// New leaders leave the existing gold at bends and follow the gaps in the
// rock behind the figure. Each knot is x, y and local stroke pressure.
const goldLeaders=[
  [.065, 801,419,1, 783,401,.69, 751,401,1.2, 745,375,.64, 721,367,1, 715,354,.36, 674,334,0],
  [.130, 752,400,.6, 728,391,.78, 703,399,.25, 680,392,0],
  [.137, 900,272,1, 883,249,.76, 861,249,1.1, 855,227,.62, 830,218,.82, 820,203,.25, 791,185,0],
  [.208, 1078,241,.8, 1111,236,1.2, 1120,215,.44, 1145,209,1, 1152,185,.75, 1170,181,.43, 1196,145,0],
  [.288, 1145,209,.6, 1160,202,.73, 1178,209,.36, 1206,199,0],
  [.315, 1057,295,1, 1080,310,.7, 1100,300,1.18, 1120,306,.32, 1141,283,.55, 1174,275,0],
  [.396, 814,378,1, 786,358,.65, 787,334,1.06, 760,320,.56, 747,301,.45, 716,286,0],
  [.537, 1004,248,1, 1013,222,.87, 1007,204,1.2, 978,191,.5, 977,171,.81, 961,148,0]
];
function goldFlare(t,s,b){
  if(b.dt<0||!b.intensity||b.dt>1.85)return;
  const k=options.picture ? 2.08 : 1;
  const {x,y}=network;
  const roots=[];
  for(const [i,stroke] of goldLeaders.entries()){
    const age=b.dt-stroke[0];
    if(age<=0||age>1.2)continue;
    const n=(stroke.length-1)/3-1;
    const second=age>.64;
    const phase=second ? age-.64 : age;
    const parent=i===1 ? roots[0] : i===4 ? roots[3] : null;
    if((i===1||i===4)&&!parent)continue;
    const power=s*b.intensity*(second ? .60 : 1)*smooth((.55-phase)/.32)*(parent?parent[2]:1);
    if(power<.02)continue;
    const head=smooth(phase/(second ? .18 : .14))*1.14*smooth((.56-phase)/.25);
    const shape=[],halo=[];
    const reach=(second ? .68 : 1)-.19*smooth((phase-.16)/.34);
    const ox=parent ? parent[0] : x+k*(stroke[1]-959);
    const oy=parent ? parent[1] : y+k*(stroke[2]-592);
    for(let j=0;j<=n*4;j++){
      const u=j/(n*4),index=min(n-1,floor(j/4))*3+1;
      const f=j/4-(index-1)/3;
      const val=c=>stroke[index+c]+(stroke[index+c+3]-stroke[index+c])*f;
      const fade=smooth((head-u)/.14);
      const bend=sin(Math.PI*u)*(.90*sin(u*19+t*34+i)+.47*sin(u*39-t*49+i*3));
      const dx=(val(0)-stroke[1])*reach;
      const dy=(val(1)-stroke[2])*reach;
      const xx=ox+k*(dx+3.4*bend+u*6.5*sin(i+phase*17));
      const yy=oy+k*(dy-2.7*bend-u*phase*27);
      if((i===0&&j===8)||(i===3&&j===12))roots[i]=[xx,yy,fade*smooth((.50-phase)/.18)];
      const r=k*val(2)*(14+4.6*sin(u*17-t*35)+6*spike(head-u-.08,.26));
      shape.push([xx,yy,r*fade,power*fade]);
      halo.push([xx,yy,r*1.9,power*fade*.18]);
    }
    graphics.ribbon(halo,1);
    graphics.ribbon(shape,-7);
  }
}

// Advance light along true arc length, carrying phase across shared junctions.
function current(path,t,s,scale,b){
  const {id,p,width,gold}=path,turn=TAU*t/9;
  if(gold)return goldCurrent(path,t,s,b);
  const points=[];
  const tick=floor(t*12);

  const sign=id%2===0?1:-1;
  const sparkSeed=hash(42+id*3)*TAU;
  const u=fract(t*4/9+sparkSeed);
  const along=path.offset+(path.end-path.offset)*u;
  const amp=(.6+.4*sin(id*67+turn*3));
  const w=min(3.4,width/12);
  for(let j=1;j<p.length;j++){
    const [x,y,d]=p[j-1],[x2,y2,end]=p[j];
    const dx=x2-x,dy=y2-y,len=end-d,segments=Math.ceil(len/(6.5*scale));
    for(let i=j===1?0:1;i<=segments;i++){
      const f=i/segments,dist=d+f*len;
      const delta=b.dt-dist*.00038/scale;
      const full=b.intensity*discharge(delta);
      const leader=.5+.5*sin(dist*.022-turn*12+sparkSeed+sin(dist*.009-turn*4));
      const wave=leader**4*(.74+.26*cos(dist*.071-turn*34));
      // Several paths share the guard. Let them separate before they brighten.
      const free=smooth((dist/scale-20)/102);
      const fractal=sin(dist*.04-turn*13+id)+.55*sin(dist*.112-turn*22+id)+.41*(hash(tick+dist*6)-.5);
      const join=path.tip ? smooth((dist-path.offset)/(18*scale)) : 1;
      const off=sign*(1.35+1.16*w+full*2.4)*free*fractal*join;
      const xx=x+dx*f+dy/len*off,yy=y+dy*f-dx/len*off;
      const taper=path.tip ? (.24+.76*smooth((path.end-dist)/min(34*scale,(path.end-path.offset)*.64))) :
        .55+.45*unit((path.end-dist)/45);
      const energy=(.052+wave*(.34+.55*amp))*b.level+full*1.32;
      const g=energy*s*taper*free*(path.tip ? .74 : 1);
      points.push([xx,yy,(3.7+2.1*w+6*full+2*wave)*(.73+.54*hash(dist))*taper,g]);
      // Keep free forks on open ground and off the haori.
      if(!path.tip&&dist>156*scale&&(wave>.61||full>.48)&&
         hypot((xx-network.x)*.78,yy-network.y+114*scale)>219*scale){
        const seed=hash(dist*19+tick*.07);
        if(seed>.963-.039*full){
          const q=sign*(10+seed*23+42*full)*scale;
          branch(xx,yy,xx+(dx*.73+dy)*q/len,yy+(dy*.73-dx)*q/len,7*scale,g*.78,5*scale,gold,dist+tick);
        }
      }
      if(!path.tip&&abs(dist-along)<3.15*scale&&amp>.62){
        graphics.dot(xx,yy,38*scale,16*scale,free*amp*(.5+.28*cos(turn*17))*s,gold,Math.atan2(dy,dx));
      }
    }
  }
  graphics.ribbon(points,gold);
}
// A reflection travels along the exposed top edge, occluded by hands and cloth.
function glint(x,y,u,v,phase,power,scale,gold){
  if(phase<=0||phase>=1||power<=0)return;
  const pts=[],head=phase*1.42-.04;
  for(let i=0;i<=30;i++){
    const f=i/30,d=head-f,fade=sin(Math.PI*f);
    const light=smooth((d+.13)/.13)*smooth(1-d/.46)*fade;
    pts.push([x+f*(u-x),y+f*(v-y),scale*(3.5+4*light),power*light]);
  }
  graphics.ribbon(pts,gold);
}
function blade(t,s,scale,b){
  const {dot}=graphics,dt=b.dt;
  if(b.intensity){
    const start=(dt+.39)/.39,glow=s*b.intensity;
    if(options.picture){
      glint(408,1454,532,1414,start,glow,scale,.84);
    }else{
      glint(837,614,899,595,start,glow,scale,.84);
      glint(1220,487,1311,455,(dt-.018)/.17,glow*.95,scale,.06);
    }
  }
  // A few embers break free of the rock face. They never move the drawing itself.
  for(let i=1;i<92;i++){
    const life=fract(t*(i%3+1)/9+hash(i)),k=hash(i+76);
    const a=hash(i+71)*network.w-44*life+9*sin(TAU*life);
    const b=network.h*(.12+hash(i+321)*.93)-life*(62+110*k);
    const size=(3+k*5)*scale;
    dot(a,b,size*1.6,size,.46*s*sin(life*Math.PI)**2*(.35+.65*k),i%7===0?.88:0,1.04);
  }
}

// Hold briefly at the bottom of the breath, then send the pulse down the ink.
function thunder(t){
  const dt=t-3.42, intensity=options.surge?options.burst*.01:0;
  const rise=smooth((dt+1.52)/1.16),drop=smooth(-dt/.21);
  const charge=rise*drop*intensity;
  const roll=smooth((dt+.08)/.16)*smooth((2.60-dt)/1.66);
  const flicker=spike(t-.79,.14)*.29+spike(t-1.87,.23)*.40+spike(t-7.23,.33)*.28;
  const still=rise*smooth(-dt/.09);
  const level=1+(.48+flicker-.28*still+roll*1.17-1)*min(1,intensity);
  const pressure=options.air?intensity*smooth((dt-.09)/.12)*smooth((.82-dt)/.32):0;
  return {dt,charge,level,pressure,intensity,roll,flicker};
}

// Secondary forks start on the outer blue tracks, facing away from the figure.
function release(s,k,b){
  const {x,y}=network,{dt,intensity}=b;
  if(dt<0||!intensity||dt>1.94)return;
  for(const path of network.paths){
    if(path.gold||path.tip)continue;
    const i=path.id,p=path.p;
    const j=1+floor(hash(i+17)*(p.length-1)),[xx,yy,dist]=p[j];
    if(hypot(xx-x,yy-y+114*k)<238*k)continue;
    const life=dt-dist*.00038/k-(i%3===0?.39:0);
    const strength=smooth((life+.022)/.07)*smooth((.34-life)/.26);
    if(strength<=0)continue;
    const dir=Math.atan2(yy-y+114*k,xx-x),a=dir+(i%2?1:-1)*(.48+hash(57+i)*.75);
    const len=(66+110*hash(75+i))*k,seed=i+floor(life*9)*.24;
    const tx=xx+cos(a)*len,ty=yy+sin(a)*len;
    const g=strength*intensity*s,travel=unit((life+.03)*9);
    branch(xx,yy,tx,ty,len*.132,g*1.18,11*k,0,seed,travel);
    branch(xx,yy,tx,ty,len*.132,g*.21,35*k,0,seed,travel);
  }
}

// A continuous cold filament wraps the icon. Two brighter, tapered return currents
// circulate in opposite directions, with different phase and speed for every icon.
function orbit(x,y,r,time,g,seed,hover,overload=0,surge=0){
  const speed=2.43+hash(seed+6)*1.61;
  const start=seed+time*speed;
  const angleNoise=time*13.8+seed;
  const scale=r/29,boost=hover+overload;
  const strand=(head,span,radius,segments,w,gain,gold,closed)=>{
    const pts=[];
    for(let j=0;j<=segments;j++){
      const u=j/segments,a=head+(u-1)*span;
      const c=cos(a),d=sin(a),profile=1/Math.pow(c**4+d**4,.165);
      const noise=.041*sin(6*a+angleNoise)+.031*sin(11*a-angleNoise*.83+seed)+.026*cos(18*a+angleNoise*1.27);
      const rr=radius*(profile+noise*(1+.45*boost));
      const f=closed?.7+.22*sin(3*a-angleNoise*.34):sin(Math.PI*u)**.61*(.46+u*.82);
      pts.push([x+c*rr,y+d*rr,scale*w*(1+.29*surge)*(.85+.23*sin(17*a+seed)),gain*f]);
    }
    graphics.ribbon(pts,gold);
    if(!closed){
      const [px,py]=pts[floor(segments*.76)];
      graphics.dot(px,py,14*scale,7*scale,gain*.72,gold,head-.24*span+1.57);
    }
  };
  strand(start,TAU,r,42,4.85,g*(.25+.20*boost+.18*surge),0,true);
  strand(start,3.57,r*1.045,27,6.6,g*(.85+.62*boost),.01,false);
  strand(seed*3.1-time*speed*.73,-2.65,r*.95,22,5.4,g*(.69+.50*boost),hover?.43:.06,false);
  // A short outside return runs around the contour without lighting the
  // icon face or reaching across to its neighbour or label.
  if(surge>.035){
    strand(seed*2.1-time*8.4,-2.25,r*1.105,21,5.85,g*.76*surge,.054,false);
  }
  if(boost>.015){
    strand(start*1.46,4.28,r*1.16,33,6.8,g*.62*boost,.72,false);
    graphics.dot(x,y,r*2.72,r*2.72,g*boost*.39,.05);
    for(let j=0;j<3;j++){
      const a=start+j*2.14,rr=r*(1.25+.19*sin(angleNoise+j));
      branch(x+r*cos(a),y+r*sin(a),x+rr*cos(a+.36),y+rr*sin(a+.36),.14*r,g*boost,6*scale,j%2,seed+j+floor(time*9));
    }
  }
}
const demoIcons=[[.098,.306,.048,3],[.098,.443,.048,2],[.098,.58,.048,4]];
function onIcons(t,s,b,items,scale){
  const [left,top,w,h]=rect;
  const drive=options.strength*.01*b.intensity;
  for(let i=0;i<items.length;i++){
    const [u,v,size,kind]=items[i];
    if(u<0||v<0||u>1||v>1)continue;
    const x=left+u*w,y=top+v*h,r=size*w*.565;
    const seed=TAU*hash(17+floor(u*4951)+floor(v*717));
    const hover=smooth((2.1-hypot((pointer[0]-u)*w,(pointer[1]-v)*h)/r)*.88);
    const pulse=spike(fract(t/3.62+seed)-.5,.19);
    // A common rise plus a slight travel delay, so the outer columns pick up
    // the same wave a few frames after the blade. No independent timer.
    const travel=min(.26,hypot(x-network.x,y-network.y)*.00029/scale);
    const surge=min(1.24,drive*(.38*b.roll+.88*discharge(b.dt-travel)+.44*b.flicker));
    const g=s*(.68+.40*pulse+.36*hover+.60*surge);
    if(kind)graphics.echo(x,y,size*w/2,-1,kind);
    orbit(x,y,r,t,g,seed,hover,0,surge);
  }
}
function vanish(u,v,size,age,s,shape){
  if(age<0||age>.80)return;
  const [left,top,w,h]=rect;
  const x=left+u*w,y=top+v*h,r=max(12,size*w*.565);
  const seed=TAU*hash(17+floor(u*4951)+floor(v*717));
  // Continue the moving edge into the drawing for the first three frames.
  if(age<.12)orbit(x,y,r,playingTime+age*1.4,s*(1-smooth(age/.12)),seed,0,.34);
  if(age<.329&&shape)graphics.echo(x,y,size*w*.5,age,shape);
  thunderInk(x,y,r,age,s,seed);
}
function paint(time){
  const t=time%9,base=options.strength*.01,scale=options.picture?1.55:1;
  const b=thunder(t);
  if(base>0){
    for(const path of network.paths)current(path,t,base,scale,b);
    goldFlare(t,base,b);
    blade(t,base,scale,b);
    release(base,scale,b);
  }
  hits=hits.filter(p=>time-p[3]<1.08);
  if(options.iconfx&&options.rings>0){
    const g=options.rings*.01,isDemo=capture&&location.hash.includes('demo');
    let items=icons;
    if((isDemo||preview)&&!items.length){
      items=demoIcons.filter(([x,y],i)=>!(isDemo&&i===1&&time>=6.46)&&
        !hits.some(a=>hypot(a[0]-x,a[1]-y)<.035));
    }
    onIcons(time,g,b,items,scale);
    for(const [x,y,r,when,shape] of hits)vanish(x,y,r,time-when,g,shape);
    if(isDemo)vanish(...demoIcons[1].slice(0,3),time-6.46,g,2);
  }
  graphics.finish(rect,t,base,scale,b.charge,[b.intensity,b.dt,b.level,b.pressure*base]);
}
function demo(x=.098,y=.443){
  const item=demoIcons.find(a=>hypot((x-a[0])*innerWidth,(y-a[1])*innerHeight)<a[2]*innerWidth*.74);
  if(item&&preview) hits.push([item[0],item[1],item[2],playingTime,item[3]]);
  else hits.push([x,y,.038,playingTime,'demo']);
}
window.receiveCharge=data=>{
  const {time,width,height,icons:items,events}=data;
  if(!(width>0&&height>0&&abs(Date.now()-time)<45000)) {
    icons=[];activity=0;return;
  }
  if(time===activity)return;
  activity=time;
  icons=items.map(([x,y,z])=>[x/width,y/height,z/width]);
  for(const [id,x,y,z,shape] of events){
    if(id<=newest||Date.now()-id>1750)continue;
    newest=id;
    if(options.iconfx&&hits.length<12)hits.push([x/width,y/height,z/width,playingTime,
      typeof shape==='string'&&/^(demo|[0-9a-zA-Z+/]{768})$/.test(shape)?shape:null]);
  }
};
async function poll(){
  if(!paused&&!document.hidden&&options.iconfx){
    if(abs(Date.now()-activity)>45000){icons=[];activity=0}
    try{
      if(location.protocol==='file:'){
        const s=document.createElement('script');
        s.src='state.js';
        s.onload=s.onerror=()=>s.remove();
        document.head.append(s);
      } else {
        const r=await fetch('state.json',{cache:'no-store'});
        if(r.ok)window.receiveCharge(await r.json());
      }
    }catch{}
  }
  setTimeout(poll,!options.iconfx||paused||document.hidden?950:activity?82:825);
}
window.livelyPropertyListener=(name,value)=>{
  if(name==='test'){demo();return}
  if(!Object.hasOwn(options,name))return;
  if(options[name]===value)return;
  options[name]=value;
  if(name==='picture')populate();
};
window.livelyWallpaperPlaybackChanged=data=>{
  try{
    paused=!!(typeof data==='string'?JSON.parse(data):data).IsPaused;
    if(paused)pointer=[-100,-100];
    resume();
  }catch{}
};
window.addEventListener('mousemove',e=>{pointer=[e.clientX/innerWidth,e.clientY/innerHeight]});
window.addEventListener('mouseout',()=>{pointer=[-100,-100]});
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',resume);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(anim)});
canvas.addEventListener('webglcontextrestored',populate);
if(preview){
  window.addEventListener('click',e=>demo(e.clientX/innerWidth,e.clientY/innerHeight));
  window.addEventListener('keydown',e=>{
    if(e.code==='Space')demo();
    if(e.code==='KeyB')playingTime=1.89;
    if(e.code==='KeyV')window.livelyPropertyListener('picture',1-Number(options.picture));
  });
}else if(!capture)poll();
populate();
