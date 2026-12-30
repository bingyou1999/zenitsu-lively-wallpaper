'use strict';
// Local model space uses a 64-unit-wide icon. (x,y,pressure) knots were
// drawn to follow the shape language of the blue and black forks in zenitsu.png.
// Coordinates remain local, including during the pressure wave.
const thunderInk = (() => {
  const left=[
    -4,33,0,-20,29,1.2,-30,17,2.3,-26,5,1.8,-35,-4,.55,-36,-14,1.6,
    -30,-20,3.3,-27,-30,2.8,-8,-27,1.1,2,-35,2.1,13,-35,.9,23,-29,0];
  const right=[
    16,-32,0,31,-26,1,29,-13,3.3,36,-3,1.7,32,5,.7,38,14,1.5,
    28,16,3.6,23,30,2.1,8,27,1,0,35,2.1,-12,32,.7,-22,35,0];
  const hookTop=[-35,-6,0,-40,-24,1.2,-30,-20,2.5,-16,-17,1.4,-6,-7,.15];
  const hookBottom=[6,30,0,11,18,1.9,26,16,3.4,34,22,1.1,49,17,0];
  const gold=[
    0,30,0,-7,16,1.55,-6,9,.7,-16,-6,2.5,-10,-11,1.6,-15,-26,.9,
    -4,-37,2.2,10,-31,1.1,16,-39,0];
  const seam=[
    -42,30,0,-25,15,2.4,-16,15,2.6,-4,2,4.6,5,-5,2.4,17,-10,2,
    27,-11,1,36,-25,.1];
  // Broad central return stroke, necked just before the fork. A second key
  // changes the shape as it leaves, rather than rotating a single sprite.
  const strike=[
    -88,32,0,-71,31,1.5,-62,23,3.2,-43,25,1.6,-27,12,6.1,-15,14,5.1,
    -6,1,9.1,10,-5,5.4,23,-13,3.2,34,-12,4.8,44,-27,1.5,61,-27,2.3,80,-44,0];
  const returnStroke=[
    -90,32,0,-68,34,1.5,-57,29,2.1,-43,30,1.1,-24,14,3.2,-13,16,1.6,
    0,0,4.5,22,-3,4.2,33,-14,1.2,47,-11,.8,50,-22,2.4,64,-33,1,83,-29,0];
  const upper=[
    -10,8,0,-14,-6,3.4,-23,-12,2.1,-20,-25,4.3,-24,-31,1.2,-38,-36,.8,
    -36,-49,2.5,-45,-62,0];
  const split=[-21,-22,0,-20,-28,1.9,-11,-30,.75,-6,-40,1.6,9,-45,0];
  const lower=[
    6,-3,0,11,6,3.3,9,18,1.8,18,27,4.1,33,24,1.7,28,37,1.1,41,50,2.6,39,62,0];
  const spur=[12,16,0,19,24,1.5,31,25,2.6,43,14,1,53,16,1.4,68,6,0];
  const spire=[25,-11,0,32,-12,2,36,-24,1.6,29,-36,.8,37,-47,1.4,33,-57,0];
  const crooked=[-67,25,0,-55,24,1.7,-42,24,2.6,-45,13,1.1,-37,2,1.3,-40,-10,0];
  const glint=[-35,28,0,-17,20,1.3,-2,4,.45,9,-4,1.9,14,-17,.9,25,-31,0];
  const gustA=[
    -56,43,0,-41,45,1.4,-25,43,3.5,-19,39,2.2,-3,38,1.2,14,28,3.6,32,12,1.4,43,9,0];
  const gustB=[
    53,-45,0,35,-42,1.8,23,-47,2.5,12,-43,.75,-6,-41,1.7,-28,-23,3,-45,-16,1,-57,-4,0];
  // Round the shoulders of a corner while preserving sharp hooked tips.
  function curve(data,round){
    const out=[];
    const mix=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t];
    const v=i=>data.slice(i,i+3);
    let length=0;
    function add(p){
      const last=out[out.length-1];
      if(last)length+=Math.hypot(p[0]-last[0],p[1]-last[1]);
      out.push([...p,length]);
    }
    add(v(0));
    for(let i=3;i<data.length-3;i+=3){
      const k=round*(.58+.42*Math.sin(i*2.57)**2),m=v(i);
      const a=mix(m,v(i-3),k),b=mix(m,v(i+3),k);
      const last=out[out.length-1],n=Math.ceil(Math.hypot(a[0]-last[0],a[1]-last[1])/3.0);
      for(let j=1;j<n;j++)add(mix(last,a,j/n));
      for(let j=0;j<=4;j++){
        const t=j/4;
        add(mix(mix(a,m,t),mix(m,b,t),t));
      }
    }
    const end=v(data.length-3),last=out[out.length-1];
    for(let j=1;j<=4;j++)add(mix(last,end,j/4));
    for(const p of out)p[3]/=length;
    return out;
  }
  const strokes=new Map();
  for(const knots of [left,right,hookTop,hookBottom,gold,seam,strike,returnStroke,upper,split,
    lower,spur,spire,crooked,glint,gustA,gustB]){
    const rounding=(knots===gustA || knots===gustB) ? .47 : (knots===gold ? .18 : .33);
    strokes.set(knots,curve(knots,rounding));
  }
  function draw(x,y,r,age,strength,seed){
    const z=r/32, s=Math.min(1.32,strength/.85);
    const rise=(a,b)=>smooth((age-a)/(b-a));
    const pulse=(a,b,c,d)=>rise(a,b)*(1-rise(c,d));
    const load=pulse(-.035,.152,.185,.265);
    const flash=pulse(.157,.216,.258,.374);
    const recoil=rise(.22,.66);
    const cel=floor(age*24);
    // The underpainting is separate from the dark contours. Overdraw brightens
    // nearby rock, but the main stroke still has an opaque, inky outline.
    const plate=[],light=[];
    function line(knots,style,start,end,weight,gain,dx=0,dy=0,twitch=.55){
      if(end<start+.026||gain<.009||weight<.035)return;
      const points=[], illumination=[], source=strokes.get(knots);
      const blue=style===1,amber=style===2;
      const alpha=unit(gain*s);
      for(let j=0;j<source.length;j++){
        const [a,b,pressure,t]=source[j];
        if(t<start||t>end)continue;
        const taper=Math.min(1,(t-start)*16,(end-t)*16);
        const h=t*42+seed*.67;
        const jitter=(sin(h*.58+cel*.96)*.68+sin(h*1.39-cel*1.47)*.32)*twitch;
        const px=x+z*(a+dx+jitter),py=y+z*(b+dy+jitter*.47+twitch*.57*cos(h+cel*1.67));
        const width=z*pressure*weight*(.04+.96*taper)*(.96+.14*sin(21*t-cel*.93));
        const g=alpha*min(1,taper*2.7);
        points.push([px,py,width,g]);
        if((blue||amber)&&j%2===0){
          const a=source[Math.max(0,j-2)],b=source[Math.min(source.length-1,j+2)];
          const length=z*Math.hypot(b[0]-a[0],b[1]-a[1]);
          const halo=width*2.2+5.8*z;
          illumination.push([px,py,halo+length*.58,halo,g*Math.min(.46,.56*length/halo)*(amber?1.3:1),
            amber?-6:-5,Math.atan2(b[1]-a[1],b[0]-a[0])]);
        }
      }
      if(points.length>1){
        if(illumination.length>1)light.push(illumination);
        plate.push([points,-style]);
      }
    }

    const close=rise(.085,.25);
    // Inhale. The two short forks follow opposite edges, lean into the icon
    // and meet at a crooked seam. Their end points are deliberately unequal.
    line(left,1,rise(.146,.256),.47+.53*rise(0,.12),.7+.78*load,1-rise(.16,.28),8*close,4*close);
    line(right,1,rise(.126,.246),.42+.58*rise(.015,.145),.65+.93*load,.98*(1-rise(.17,.26)),-9*close,-4*close);
    line(hookTop,1,rise(.137,.236),rise(.02,.12),1.23,.94);
    line(hookBottom,1,rise(.16,.24),rise(.04,.135),.95,.97);
    line(gold,2,rise(.146,.252),rise(.02,.155),1.17,load*.98,0,0,.35);
    line(seam,1,rise(.225,.32),rise(.068,.183),.75+flash,.96);
    // Held anticipation, a two-beat calligraphic discharge and bent secondary forks.
    const head=rise(.153,.273),tail=rise(.303,.535);
    line(upper,1,rise(.272,.51),rise(.138,.259),1.43,1-rise(.36,.53),-8*recoil,-7*recoil);
    line(split,1,rise(.26,.46),rise(.19,.27),1.23,.9,-7*recoil,-7*recoil);
    line(lower,1,rise(.297,.532),rise(.161,.293),1.56,1-rise(.36,.56),12*recoil,8*recoil);
    line(spur,1,rise(.286,.519),rise(.191,.285),1.28,.87,12*recoil,8*recoil);
    line(spire,1,rise(.278,.53),rise(.207,.313),1,.94,7*recoil,-10*recoil);
    line(crooked,1,rise(.272,.49),rise(.184,.274),1,.92,-8*recoil,2*recoil);
    const sw=.87+.37*flash;
    if(head>.008&&tail<.98){
      const retreat=.49*tail,reach=.49+.51*head;
      line(strike,3,.49*(1-head)+retreat,reach-.26*tail,sw*1.24,.55*(1-rise(.243,.364)),-.4,1.7,.35);
      line(strike,1,.49*(1-head)+retreat,reach-.26*tail,sw*(1-.46*tail),1-rise(.285,.396),0,0,.4);
    }
    line(returnStroke,1,rise(.333,.57),rise(.276,.352),1.37,.95*(1-rise(.35,.55)),0,0,.78);
    line(glint,2,rise(.18,.274),rise(.113,.202),1.25,flash*.98,-.5,-2,.34);
    // A pair of torn gusts, never a full shock circle. The last thin blue hooks
    // run toward the tips as the channel goes dark. No debris is emitted.
    if(options.air){
      const wind=pulse(.205,.308,.38,.63);
      const m=rise(.22,.67);
      line(gustA,4,.40*m,.54+.46*rise(.21,.38),1.27,wind*.64,14*m,22*m,.48);
      line(gustB,4,.52*m,.51+.49*rise(.227,.39),.95,wind*.63,-13*m,-18*m,.45);
      line(gustA,1,.63*m+.12,.80+.16*m,.65,wind*.79,12*m,18*m,.36);
      line(gustB,1,.42*m+.09,.74+.21*m,.61,wind*.83,-10*m,-14*m,.39);
      if(wind>.005)graphics.shock(x,y,r*(.65+1.43*m),wind*s*.83);
    }
    const trail=pulse(.342,.416,.54,.773);
    line(returnStroke,1,.645+.29*rise(.435,.747),.84+.16*rise(.33,.5),.84,trail,6*recoil,-12*recoil,.39);
    line(upper,1,.50+.41*rise(.39,.628),.99,.67,trail*.54,-13*recoil,0,.5);
    line(lower,1,.4+.56*rise(.34,.653),.95,.71,trail,8*recoil,6*recoil,.31);
    line(strike,1,.017+.29*rise(.4,.678),.26+.054*rise(.34,.51),.76,trail,-5*recoil,8*recoil,.36);
    const bounce=s*(.44*load+.72*flash+.36*pulse(.225,.28,.36,.63));
    if(bounce>.004){
      graphics.dot(x,y,2.56*r,2.15*r,bounce,-5,-.43);
      graphics.dot(x-.3*r,y-.64*r,1.17*r,1.21*r,s*(.27*load+.28*flash),-6,-.36);
    }
    for(const pts of light)for(const halo of pts)graphics.dot(...halo);
    for(const [pts,kind] of plate)graphics.ribbon(pts,kind);
  }
  return draw;
})();
