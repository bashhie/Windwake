import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']});
try{
  const page=await browser.newPage({viewport:{width:Number(process.argv[2])||1440,height:Number(process.argv[3])||810}});
  page.on('pageerror',console.error);
  page.on('console',msg=>console.log(msg.text().slice(0,2500)));
  await page.goto('http://localhost:5178/');
  await page.waitForFunction(()=>window.__worldTaste,null,{timeout:15000});
  await page.evaluate(()=>{__worldTaste.setTimeScale(0);__worldTaste.setCamera('hero')});
  for(const [i,step] of [0,1.8,2.4].entries()){
    await page.evaluate(dt=>__worldTaste.advance(dt),step);
    await page.screenshot({path:`studies/test${i}.jpg`,quality:95});
  }
}finally{await browser.close()}
