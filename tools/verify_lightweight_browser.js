// Optional real-browser QA. Start a local server, then run with puppeteer installed.
// PUPPETEER_MODULE / CHROME_PATH / GAME_PREVIEW_URL / GAME_QA_OUTPUT override local paths.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const puppeteer = require(process.env.PUPPETEER_MODULE || 'puppeteer');
const out = process.env.GAME_QA_OUTPUT || path.join(require('os').tmpdir(), 'game-lite-qa');
const baseUrl = (process.env.GAME_PREVIEW_URL || 'http://127.0.0.1:8766').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });
(async () => {
 const browser = await puppeteer.launch({executablePath:process.env.CHROME_PATH || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined),headless:true,args:['--no-sandbox']});
 try {
  const page = await browser.newPage(); const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  await page.evaluateOnNewDocument(()=>{
   const get=HTMLCanvasElement.prototype.getContext;
   window.__contexts=[];
   HTMLCanvasElement.prototype.getContext=function(type,...args){window.__contexts.push(type); if(type!=='2d')throw Error('Unexpected context: '+type); return get.call(this,type,...args);};
   try { localStorage.setItem('geo3d_guide_seen_v1','true'); } catch (_) {}
  });
  async function open(url,width=390,height=844) {
   await page.setViewport({width,height,deviceScaleFactor:2,isMobile:true,hasTouch:true});
   await page.goto(baseUrl+'/'+url,{waitUntil:'networkidle0'});
   await page.evaluate(()=>{
    const R=Geo3D.renderer.GeoRenderer,render=R.prototype.render;
    R.prototype.render=function(ctx,state,time){window.__qaState=state;window.__qaRenderer=this;return render.call(this,ctx,state,time);};
   });
   await page.waitForFunction(()=>window.__qaState);
  }
  async function clickZone(id) {
   const z=await page.evaluate(id=>{const h=__qaRenderer.hitZones.find(h=>h.id===id);if(!h)throw Error('Missing HUD '+id);return {x:h.x+h.w/2,y:h.y+h.h/2};},id);
   await page.mouse.click(z.x,z.y);
   await new Promise(r=>setTimeout(r,250));
  }
  await open('play.html');assert.equal(await page.evaluate(()=>__qaState.screen),'home');await page.screenshot({path:out+'/home.png'});
  await clickZone('geo_home_continue');await page.waitForFunction(()=>!__qaState.stageIntro.active);assert.equal(await page.evaluate(()=>__qaState.world.level.id),1);
  const yaw=await page.evaluate(()=>__qaState.world.targetYaw);await clickZone('geo_rot_right');assert.notEqual(await page.evaluate(()=>__qaState.world.targetYaw),yaw);
  const zoom=await page.evaluate(()=>__qaState.camView.userZoom);await clickZone('geo_zoom_in');assert(await page.evaluate(()=>__qaState.camView.userZoom)>zoom);
  await clickZone('geo_zoom_reset');assert.equal(await page.evaluate(()=>__qaState.camView.userZoom),1);
  const puzzleSnapshot=await page.evaluate(()=>JSON.stringify({blocks:__qaState.world.blocks.map(b=>[b.id,b.x,b.y,b.z]),moves:__qaState.world.moves}));
  await clickZone('geo_toggle_overview');assert(await page.evaluate(()=>__qaRenderer.modelOpen));
  await page.screenshot({path:out+'/interior.png'});
  assert.equal(await page.evaluate(()=>JSON.stringify({blocks:__qaState.world.blocks.map(b=>[b.id,b.x,b.y,b.z]),moves:__qaState.world.moves})),puzzleSnapshot);
  await clickZone('geo_toggle_overview');assert(!await page.evaluate(()=>__qaRenderer.modelOpen));
  await clickZone('geo_go_home');assert.equal(await page.evaluate(()=>__qaState.screen),'home');
  const resources=await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>r.name));
  assert(!resources.some(x=>/\/vendor\/|\/geoThreeScene\.js$|\.glb$|\/subpackages\/models\/|\/miniGlbLoader\.js$/i.test(new URL(x).pathname)));
  assert(await page.evaluate(()=>__contexts.every(x=>x==='2d')));
  console.log('[PASS] Browser: home, play, rotate, zoom/reset, return; no Three/GLB/WebGL requests');
  const coverage=process.env.QA_SKIP_COVERAGE ? null : await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=390;canvas.height=844;const ctx=canvas.getContext('2d');
   let count=0;let maxMs=0;
   for(const diff of ['easy','normal','hard']) {
    const levels=Geo3D.levels.getLevelsForDifficulty(diff);
    for(const level of levels) {
     const w=Geo3D.engine.createWorld(level),r=new Geo3D.renderer.GeoRenderer();r.updateLayout(390,844,w);
     const codes=diff==='hard'?(w.cameraMode==='full360'?[0,1,2,3,4,5,6,7,8]:[0,1,2,3]):[-1];
     for(const code of codes) {
      if(code>=0){Geo3D.engine.setCameraOrthoCode(w,code);w.yaw=w.targetYaw;w.pitch=w.targetPitch;}
      const start=performance.now();r.render(ctx,{screen:'play',width:390,height:844,sceneId:'kids',world:w,levels,starsMap:{},camView:{zoom:1,pitchOffset:0,focusMix:0}},2000);maxMs=Math.max(maxMs,performance.now()-start);
      for(const b of w.blocks.filter(b=>b.visible)) {const p=r.project3D(b.vx,b.vy,b.vz,w.yaw,w.pitch);if(p.x<10||p.x>380||p.y<95||p.y>735)throw Error('Framing '+diff+'/'+level.id+'/'+code+' '+JSON.stringify(p));}
      count++;
     }
    }
   }
   return {count,maxMs:Math.round(maxMs*100)/100};
  });
  if(coverage)console.log('[PASS] Real Canvas coverage',JSON.stringify(coverage));
  for(const id of [1,3,6,31,66,100]) {await open('play.html?level='+id+'&diff=hard');await page.screenshot({path:out+'/level-'+id+'.png'});}
  await open('play.html?level=66&diff=hard',320,568);await page.screenshot({path:out+'/phone-small.png'});
  await page.setViewport({width:768,height:1024,deviceScaleFactor:1,isMobile:true,hasTouch:true});await new Promise(r=>setTimeout(r,150));assert.equal(await page.evaluate(()=>__qaState.width),768);await page.screenshot({path:out+'/tablet.png'});
  await open('geo3d.html?level=1&diff=normal');assert.equal(await page.evaluate(()=>__qaState.world.level.difficulty),'normal');
  assert.deepStrictEqual(errors,[]);fs.writeFileSync(out+'/browser-report.json',JSON.stringify({coverage,errors,resources:resources.map(x=>x.split('/').pop())},null,2));console.log('[PASS] Preview entries, URL difficulty, responsive resize and zero browser errors');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
