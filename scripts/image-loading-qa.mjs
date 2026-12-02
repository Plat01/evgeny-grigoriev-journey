import { Browser } from '../.agents/skills/taste-skill/scripts/lib/cdp.mjs';
import { writeFileSync } from 'node:fs';
const [phase = 'before', url = 'http://localhost:4323/'] = process.argv.slice(2);
const browser = await Browser.launch({ extraArgs: ['--no-sandbox'] });
const results = [];
try {
  for (const [width, height, dsf] of [[390,844,1],[390,844,2],[390,844,3],[1366,768,1],[1920,1080,1],[1920,1080,2]]) {
    const p = await browser.newPage({width,height,dsf,mobile:width===390});
    await p.send('Network.enable');
    await p.send('Network.setCacheDisabled',{cacheDisabled:true});
    await p.send('Network.clearBrowserCache');
    const requests=[];
    browser.on(p.sessionId,'Network.requestWillBeSent',r=>{if(r.type==='Image')requests.push({url:r.request.url,priority:r.request.initialPriority,time:r.timestamp});});
    await p.goto(url,{settleMs:1800});
    results.push({width,height,dsf,requests,state:await p.eval(()=>({viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,documentBytes:performance.getEntriesByType('navigation')[0].encodedBodySize,images:[...document.querySelectorAll('.chapter-art > img')].map(i=>({src:i.currentSrc,width:i.getBoundingClientRect().width,layoutWidth:i.clientWidth,naturalWidth:i.naturalWidth,loaded:i.complete&&i.naturalWidth>0})),resources:performance.getEntriesByType('resource').map(r=>({name:r.name,bytes:r.encodedBodySize,start:r.startTime,end:r.responseEnd})),overflow:document.documentElement.scrollWidth>innerWidth})),errors:p.consoleErrors});
    await p.close();
  }
  const report={browser:await browser.send('Browser.getVersion'),phase,url,results};
  writeFileSync(`docs/research/image-loading-2026-12-03/${phase}.json`,JSON.stringify(report,null,2));
  console.log(JSON.stringify(results.map(r=>({width:r.width,dpr:r.dsf,sceneBytes:r.state.resources.filter(x=>/\/(start|curiosity|creation|ascent|momentum|conversation)[._-]/.test(x.name)).reduce((s,x)=>s+x.bytes,0),images:r.state.images,errors:r.errors})),null,2));
} finally { await browser.close(); }
