import { Browser, sleep } from '../.agents/skills/taste-skill/scripts/lib/cdp.mjs';
import { writeFileSync } from 'node:fs';
const url='http://localhost:4335/evgeny-grigoriev-journey/';
const browser=await Browser.launch({extraArgs:['--no-sandbox']});
const results=[];
try {
  const p=await browser.newPage({width:390,height:844,dsf:2,mobile:true});
  await p.send('Network.enable');
  await p.send('Network.setCacheDisabled',{cacheDisabled:true});
  await p.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:350000,uploadThroughput:350000});
  await p.goto(url,{settleMs:1600});
  const initial=await p.eval(()=>performance.getEntriesByType('resource').filter(r=>/\/(start|curiosity)-/.test(r.name)).map(r=>({name:r.name,start:r.startTime,end:r.responseEnd})));
  // Exercise an overlap before the active chapter switches (timeline 0.35).
  await p.eval(()=>window.scrollTo(0,innerHeight*1.15*.55));
  await sleep(1500);
  const overlap=await p.eval(()=>[...document.querySelectorAll('.chapter')].slice(0,2).map(c=>({id:c.id,opacity:getComputedStyle(c).opacity,loaded:c.querySelector('.chapter-art img')?.naturalWidth>0})));
  await p.eval(()=>{ window.__selectionTime = performance.now(); document.querySelector('.chapter-dots a[href="#conversation"]').click(); });
  await sleep(50);
  const immediate=await p.eval(()=>({requested:!!document.querySelector('#conversation .chapter-art > img'),resources:performance.getEntriesByType('resource').filter(r=>/conversation-/.test(r.name)).map(r=>r.name)}));
  await sleep(4200);
  const end=await p.eval(()=>({hash:location.hash,current:document.querySelector('.chapter-dots [aria-current]')?.hash,loaded:document.querySelector('#conversation .chapter-art > img')?.naturalWidth>0,requestDelayMs:performance.getEntriesByType('resource').find(r=>/conversation-/.test(r.name))?.startTime-window.__selectionTime}));
  results.push({test:'slow-network-order-overlap-target',initial,sequential:initial[1]?.start>=initial[0]?.end,overlap,immediate,end,errors:p.consoleErrors});
  await p.close();
  // Check real no-JS parsing and every fallback image, including a direct fragment.
  const n=await browser.newPage({width:390,height:844,dsf:2,mobile:true});
  await n.send('Network.enable');
  await n.send('Network.setCacheDisabled',{cacheDisabled:true});
  await n.send('Emulation.setScriptExecutionDisabled',{value:true});
  await n.goto(url+'#momentum',{settleMs:800});
  const direct=await n.eval(()=>({hash:location.hash,top:document.getElementById('momentum').getBoundingClientRect().top,live:document.querySelector('.journey').classList.contains('is-live')}));
  const fallbacks=[];
  for(const id of ['start','curiosity','creation','ascent','momentum','conversation']) {
    await n.eval(id=>document.getElementById(id).scrollIntoView(),id);
    await sleep(500);
    fallbacks.push(await n.eval(id=>{const i=document.querySelector(`#${id} .chapter-art img`);return{id,loaded:!!i&&i.complete&&i.naturalWidth>0,src:i?.currentSrc};},id));
  }
  results.push({test:'no-js-fallbacks',direct,fallbacks,errors:n.consoleErrors});
  await n.close();
  writeFileSync('docs/research/image-loading-2026-12-03/sequence.json',JSON.stringify(results,null,2));
  console.log(JSON.stringify(results,null,2));
  const first = results[0];
  if (!first.sequential || !first.overlap.every(x=>x.loaded && +x.opacity>0) || first.end.current!=='#conversation' || !first.end.loaded || first.end.requestDelayMs>100 || !results[1].fallbacks.every(x=>x.loaded)) throw new Error('Image loading sequence regression');
} finally {await browser.close();}
