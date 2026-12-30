const {chromium}=require('playwright');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--enable-unsafe-swiftshader']});
  try{
    for(const f of ['build/Lively/index.html','dist/Zenitsu-Preview.html']){
      const p=await browser.newPage({viewport:{width:900,height:600}});
      const errs=[];
      p.on('pageerror',e=>{errs.push(e.message);console.error(e)});
      p.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,160))});
      await p.goto(pathToFileURL(resolve(__dirname,'..',f)).href);
      await p.waitForFunction(()=>typeof window.frameAt==='function',{},{timeout:12000});
      await p.waitForFunction(()=>playingTime>.24);
      const before=await p.evaluate(()=>{
        livelyWallpaperPlaybackChanged({IsPaused:true});
        return {time:playingTime,width:network.w};
      });
      const actual=await p.evaluate(()=>{
        const gl=canvas.getContext('webgl2');
        const pixels=new Uint8Array(canvas.width*canvas.height*4);
        // Compare actual rendered pixels at equal times with one property changed.
        const sample=t=>{
          frameAt(t);
          gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          let h=0;
          for(let i=0;i<pixels.length;i+=68)
            h=Math.imul(31,h)^(pixels[i]+256*pixels[i+1]+65536*pixels[i+2]);
          return h;
        };
        const set=(key,value)=>{
          livelyPropertyListener(key,value);
          if(options[key]!==value)throw Error(key+' did not change to '+value);
        };
        set('strength',100);
        set('surge',true);
        const bright=sample(3.47);
        const breeze=sample(3.86);
        set('air',false);
        const air=breeze!==sample(3.86);
        set('air',true);
        set('surge',false);
        const surge=bright!==sample(3.47);
        set('surge',true);
        set('strength',0);
        const strength=bright!==sample(3.47);
        set('strength',100);
        set('iconfx',false);
        const disabled=Date.now()-10;
        receiveCharge({time:disabled,width:2160,height:1440,icons:[],events:[[disabled,520,840,71]]});
        const ignored=hits.length===0;
        set('iconfx',true);
        const now=Date.now();
        const data={time:now,width:2160,height:1440,icons:[[56,43,71],[168,43,71]],events:[[now,520,840,71]]};
        receiveCharge(data);receiveCharge(data);
        const shown=sample(playingTime+.22);
        const count=hits.length,items=icons.length;
        set('iconfx',false);
        const iconfx=shown!==sample(playingTime+.22);
        set('iconfx',true);
        return {items,count,ignored,surge,air,strength,iconfx,error:gl.getError(),time:playingTime};
      });
      assert.deepEqual(actual,{items:2,count:1,ignored:true,surge:true,air:true,strength:true,iconfx:true,error:0,time:before.time});
      const diff=await p.evaluate(()=>{
        const gl=canvas.getContext('webgl2'),w=canvas.width,h=canvas.height;
        function render(age,mask){
          hits=age==null?[]:[[.2,.55,.045,1.42-age,mask]];
          frameAt(1.42);
          const bytes=new Uint8Array(w*h*4);
          gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
          return bytes;
        }
        const base=render(null);
        const mask=btoa(String.fromCharCode(...new Uint8Array(576).fill(225)));
        let far=0,near=0;
        for(const age of [.10,.26,.33,.5]){
          const shot=render(age,mask);
          for(let i=0;i<shot.length;i+=4){
            if(shot[i]===base[i]&&shot[i+1]===base[i+1]&&shot[i+2]===base[i+2])continue;
            const x=(i/4)%w,y=Math.floor(i/4/w);
            if(Math.hypot(x-.2*w,y-.45*h)>110)far++;
            else near++;
          }
        }
        hits=[];
        return {far,near,gl:gl.getError()};
      });
      console.log('Removal locality',diff);
      assert.equal(diff.gl,0);
      assert.equal(diff.far,0);
      assert.ok(diff.near>100);
      await p.evaluate(()=>livelyWallpaperPlaybackChanged({IsPaused:false}));
      await p.waitForFunction(t=>playingTime>t,before.time);
      if(f.includes('Preview'))await p.keyboard.press('v');
      else await p.evaluate(()=>livelyPropertyListener('picture',1));
      await p.waitForFunction(()=>options.picture===1 && network.w===1280);
      await p.evaluate(()=>livelyPropertyListener('picture',0));
      await p.waitForFunction(w=>options.picture===0 && network.w===w,before.width);
      assert.equal(await p.evaluate(()=>canvas.getContext('webgl2').getError()),0);
      assert.deepEqual(errs,[]);
      console.log(f,'animation, surge, air, strength, iconfx, dedup, pause/resume, picture round-trip OK');
      await p.close();
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
