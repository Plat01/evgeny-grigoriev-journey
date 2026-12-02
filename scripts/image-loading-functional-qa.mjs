import { Browser, sleep } from '../.agents/skills/taste-skill/scripts/lib/cdp.mjs';
import { writeFileSync } from 'node:fs';
const url = process.argv[2] || 'http://localhost:4335/evgeny-grigoriev-journey/';
const browser = await Browser.launch({ extraArgs: ['--no-sandbox'] });
const results=[];
const ids=['start','curiosity','creation','ascent','momentum','conversation'];
const state = () => ({hash:location.hash,live:document.querySelector('.journey').classList.contains('is-live'),current:document.querySelector('.chapter-dots [aria-current]')?.hash,scroll:scrollY,overflow:document.documentElement.scrollWidth>innerWidth,images:[...document.querySelectorAll('.chapter')].map(c=>{const i=c.querySelector('.chapter-art img');return{id:c.id,inert:c.inert,opacity:getComputedStyle(c).opacity,loaded:!!i&&i.complete&&i.naturalWidth>0,src:i?.currentSrc};})});
async function open({width=390,height=844,dsf=2,reducedMotion=false,nojs=false,hash=''}={}) {
  const p=await browser.newPage({width,height,dsf,mobile:width===390,reducedMotion});
  await p.send('Network.enable');
  await p.send('Network.setCacheDisabled',{cacheDisabled:true});
  await p.send('Network.clearBrowserCache');
  if(nojs)await p.send('Emulation.setScriptExecutionDisabled',{value:true});
  const errors=[];
  browser.on(p.sessionId,'Network.loadingFailed',r=>errors.push(r.errorText));
  browser.on(p.sessionId,'Network.responseReceived',r=>{if(r.response.status>=400)errors.push(`${r.response.status} ${r.response.url}`);});
  p.networkErrors=errors;
  await p.goto(url+hash,{settleMs:1300});
  return p;
}
try {
  for(const [width,height] of [[390,844],[1366,768]]) {
    const p=await open({width,height});
    const before=await p.eval(state);
    // Click through the actual chapter controls, including far jumps and reverse navigation.
    const steps=[];
    for(const id of ['ascent','conversation','curiosity','start']) {
      const point=await p.eval(id=>{const r=document.querySelector(`.chapter-dots a[href="#${id}"]`).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};},id);
      await p.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
      await p.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
      await sleep(1800);
      steps.push({ inspected: id, ...await p.eval(state) });
    }
    await p.eval(()=>document.activeElement?.blur());
    await p.send('Input.dispatchKeyEvent',{type:'keyDown',key:'End',code:'End',windowsVirtualKeyCode:35});
    await p.send('Input.dispatchKeyEvent',{type:'keyUp',key:'End',code:'End',windowsVirtualKeyCode:35});
    await sleep(1800);
    results.push({test:'navigation',width,before,steps,keyboard:await p.eval(state),errors:[...p.consoleErrors,...p.networkErrors]});
    await p.close();
  }
  for(const id of ids.slice(1)) {
    const p=await open({hash:'#'+id});
    results.push({test:'direct-hash',id,state:await p.eval(state),errors:[...p.consoleErrors,...p.networkErrors]});
    await p.close();
  }
  for(const mode of ['reduced','no-js','short-window']) {
    const p=await open({reducedMotion:mode==='reduced',nojs:mode==='no-js',height:mode==='short-window'?540:844,hash:'#ascent'});
    const steps=[];
    for(const id of ids) {
      await p.eval(id=>document.getElementById(id).scrollIntoView(),id);
      await sleep(350);
      steps.push({ inspected: id, ...await p.eval(state) });
    }
    if(mode==='reduced') {
      await p.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
      await sleep(1300);
      steps.push(await p.eval(state));
      await p.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await sleep(350);
      steps.push(await p.eval(state));
    }
    results.push({test:mode,steps,errors:[...p.consoleErrors,...p.networkErrors]});
    await p.close();
  }
  const report={browser:await browser.send('Browser.getVersion'),url,results};
  writeFileSync('docs/research/image-loading-2026-12-03/functional.json',JSON.stringify(report,null,2));
  for (const result of results) {
    if (result.errors.length) throw new Error(JSON.stringify(result.errors));
    if (result.test === 'direct-hash' && (result.state.current !== '#' + result.id || !result.state.images.find(i=>i.id===result.id).loaded)) throw new Error('Direct chapter regression');
    for (const step of result.steps || []) if (step.inspected && !step.images.find(i=>i.id===step.inspected).loaded) throw new Error('Missing chapter image');
    if (result.test === 'navigation' && result.keyboard.current !== '#conversation') throw new Error('Keyboard regression');
  }
  console.log(JSON.stringify(results.map(r=>({test:r.test,id:r.id,width:r.width,current:r.state?.current,active:r.state?.images.filter(i=>!i.inert).map(i=>i.id),steps:r.steps?.map(s=>({current:s.current,hash:s.hash,inspected:s.inspected,loaded:s.inspected?s.images.find(i=>i.id===s.inspected)?.loaded:s.images.filter(i=>!i.inert&&+i.opacity>0).every(i=>i.loaded)})),errors:r.errors})),null,2));
} finally { await browser.close(); }
