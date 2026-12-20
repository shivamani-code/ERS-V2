'use strict';
const {chromium}=require(require.resolve('playwright',{paths:[__dirname+'/../../EmergencyBackend']}));
const {create}=require('../../EmergencyLogMonitor_Web/operations');
const assert=require('node:assert/strict');
const path=require('node:path');
const key=require('node:crypto').randomBytes(32).toString('hex');
const port=24319;
const url='http://127.0.0.1:'+(port+1);
async function manage(action){
  const response=await fetch('http://127.0.0.1:'+port+'/manage',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(action)});
  assert.equal(response.status,200);
  return response.json();
}
(async()=>{
 const close=create({test:true,port,key,source:()=>({records:[]})});
 let browser;
 try{
  browser=await chromium.launch();
  const page=await browser.newPage({viewport:{width:360,height:780},geolocation:{latitude:17.39,longitude:78.48},permissions:['geolocation']});
  const errors=[],sent=[];
  page.setDefaultTimeout(8500);
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==url)return route.abort();
    if(req.method()==='POST'||/^\/(streets\/|leaflet[.]|streetmap[.])/.test(u.pathname)){if(req.method()==='POST')sent.push(req.postDataJSON().action);return route.continue()}
    const file={'/':'index.html','/driver.js':'driver.js','/driver.css':'driver.css'}[u.pathname];
    return file?route.fulfill({path:path.resolve(__dirname,'..',file)}):route.abort();
  });
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const wait=text=>page.getByText(text,{exact:true}).first().waitFor();
  await page.goto(url);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.fill('#code','000000000000');await click('Connect unit');await wait('Code expired or already used. Ask for a new code.');
  const {code}=await manage({action:'pair',unit:'EAC-27'});
  await page.fill('#code',code);await click('Connect unit');await wait('Go online');
  assert(!sent.includes('online'));
  await page.reload();await wait('Go online');
  await click('Go online');await wait('Ready for calls');
  await manage({action:'demo'});await wait('New pickup request');
  assert.equal(await page.locator('#navigate').getAttribute('href'),null);
  assert(!(await page.innerText('body')).includes('17.38500'));
  await click('Decline');await wait('Ready for calls');
  await manage({action:'demo'});await wait('Accept request');await click('Accept request');
  await wait('Head to pickup');
  assert.match(await page.getAttribute('#navigate','href'),/destination=17\.385,78\.4867/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await click('Mark arrived');await wait('At pickup');await click('Complete trip');await click('Confirm completion');
  await wait('Ready for calls');await click('Go offline');await wait('Go online');
  await click('Disconnect this device');await wait('Connect unit');
  assert.deepEqual(errors,[]);
  console.log('PASS pairing, refresh, availability, foreground GPS, polling, private offers, decline, accept, navigation, arrival, completion, offline and disconnect');
 }finally{if(browser)await browser.close();close()}
})().catch(e=>{console.error(e);process.exitCode=1});
