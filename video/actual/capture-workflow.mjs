// Explicitly authorized isolated Playwright capture. No existing browser profile.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=path.dirname(fileURLToPath(import.meta.url));
const ORIGIN='http://localhost:8082';
const DIR=path.join(ROOT,'captures');
const manifest=JSON.parse(await fs.readFile(path.join(DIR,'manifest.json'),'utf8'));
const reference=path.join(ROOT,'reference/skin-reference.jpg');
const browser=await chromium.launch({headless:true,channel:'chrome',args:[
  '--use-fake-device-for-media-stream',
  '--use-file-for-fake-video-capture='+path.join(ROOT,'reference/camera-reference.y4m'),
]});
const context=await browser.newContext({viewport:{width:540,height:1080},deviceScaleFactor:2,
  recordVideo:{dir:path.join(DIR,'recording'),size:{width:540,height:1080}}});
await context.grantPermissions(['camera'],{origin:ORIGIN}); // Chromium exposes only the prerecorded fake device above.
await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin===ORIGIN||['data:','blob:'].includes(url.protocol))return route.continue();
  if(url.hostname==='johnnysins123-ddermaai.hf.space'&&url.pathname.endsWith('/upload'))
    await new Promise(resolve=>setTimeout(resolve,4000)); // Capture the real busy UI, then block transmission.
  return route.abort('blockedbyclient');
});
const page=await context.newPage();
page.on('popup',popup=>popup.close());
page.on('dialog',dialog=>dialog.dismiss());
const errors=[];
page.on('pageerror',error=>errors.push(error.message));

async function go(route){
  const url=new URL(route,ORIGIN);assert.equal(url.origin,ORIGIN);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(3600);
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(new URL(page.url()).origin,ORIGIN);
}
async function shot(name,extra={}){
  assert.equal(new URL(page.url()).origin,ORIGIN);
  const file=path.join(DIR,name+'.png');
  await page.screenshot({path:file});
  const entry={name,url:page.url(),file,viewport:{width:540,height:1080},source:'Actual unmodified Expo app, captured in isolated local browser',...extra};
  const old=manifest.findIndex(x=>x.name===name);
  if(old<0)manifest.push(entry);else manifest[old]=entry;
  await fs.writeFile(path.join(DIR,'manifest.json'),JSON.stringify(manifest,null,2));
  console.log('Captured actual state:',name);
}
async function scrollTo(label){
  await page.getByText(label,{exact:true}).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
}

try{
  await go('/FarmManagement');
  await page.getByText('Register Farm',{exact:true}).click();
  await page.getByPlaceholder('e.g. Davao Swine Farm').fill('Davao Demo Farm');
  await page.getByPlaceholder('Farm ID / code').fill('DEMO-FARM-001');
  await page.getByPlaceholder('Barangay, city, province').fill('Davao Region');
  await shot('farm-form',{data:'Fictional farm details entered through the actual form'});
  await page.getByText('Save',{exact:true}).last().click();
  await page.waitForTimeout(650);
  await page.getByText('+ Add pig',{exact:true}).click();
  await page.getByPlaceholder('e.g. PIG-001').fill('PIG-001');
  await page.getByPlaceholder('Breed',{exact:true}).fill('Large White');
  await page.getByPlaceholder('e.g. 3 months').fill('3 months');
  await page.getByPlaceholder('Male / Female').fill('Female');
  await page.getByPlaceholder('e.g. 45 kg').fill('45 kg');
  await page.getByPlaceholder('Healthy / Suspected condition').fill('Unknown');
  await shot('pig-form',{data:'Fictional pig details entered through the actual form'});
  await page.getByText('Save',{exact:true}).last().click();
  await page.waitForTimeout(650);
  await shot('farms');

  await go('/detect');
  await page.getByText(/I understand and consent to image capture/).click();
  await shot('consent-checked');
  await page.getByText('I Agree & Continue',{exact:true}).click();
  await page.getByText('Davao Demo Farm',{exact:true}).click();
  await page.getByText('PIG-001',{exact:true}).click();
  await shot('detection-linked');
  const picker=page.waitForEvent('filechooser');
  await page.getByText('Upload a Photo',{exact:true}).click();
  await (await picker).setFiles(reference);
  await page.getByText('Running YOLOv8 detection...',{exact:true}).waitFor();
  await shot('upload-processing',{note:'Actual busy UI; external transmission blocked. No successful remote inference is claimed.'});
  await page.waitForTimeout(4500);

  const now=Date.now();
  const sample={predictedDisease:'sarcoptic_mange',diseaseTitle:'Sarcoptic Mange',confidence:.87,
    alternatives:[{label:'exudative_epidermitis',confidence:.56},{label:'swine_pox',confidence:.52}],
    annotatedImageUrl:'',uploadedImageUrl:ORIGIN+'/__demo/skin-reference.jpg',imageUri:ORIGIN+'/__demo/skin-reference.jpg',
    screeningStatus:'Completed',screeningId:'SCR-DEMO-001',id:'sample-screening-001',screeningDate:now,
    createdAt:now,updatedAt:now,imageSource:'uploaded',backend:'local',ownerId:'anonymous'};
  const state=await page.evaluate(()=>({
    farms:JSON.parse(localStorage.getItem('@dermaswine/farms/anonymous')||'[]'),
    pigs:JSON.parse(localStorage.getItem('@dermaswine/pigs/anonymous')||'[]'),
  }));
  assert.equal(state.farms.length,1);assert.equal(state.pigs.length,1);
  Object.assign(sample,{farmId:state.farms[0].id,farmName:state.farms[0].name,farmIdentification:'DEMO-FARM-001',pigDocId:state.pigs[0].id,pigId:'PIG-001'});
  const pigs=[{...state.pigs[0],healthStatus:'Suspected condition',lastScreeningId:sample.screeningId,lastScreeningDisease:sample.predictedDisease,lastScreeningAt:now}];
  const healthy={...sample,id:'sample-screening-002',screeningId:'SCR-DEMO-002',predictedDisease:'healthy',diseaseTitle:'Healthy Skin',confidence:.93,alternatives:[],createdAt:now-3600000,screeningDate:now-3600000};
  const other={...sample,id:'sample-screening-003',screeningId:'SCR-DEMO-003',predictedDisease:'swine_pox',diseaseTitle:'Swine Pox',confidence:.79,alternatives:[],createdAt:now-7200000,screeningDate:now-7200000};
  await page.evaluate(({pigs,records})=>{
    localStorage.setItem('@dermaswine/pigs/anonymous',JSON.stringify(pigs));
    localStorage.setItem('@dermaswine/screenings/anonymous',JSON.stringify(records));
  },{pigs,records:[sample,healthy,other]});
  await fs.writeFile(path.join(DIR,'demo-data.json'),JSON.stringify({disclosure:'Staged local demonstration records. Not measured model predictions.',records:[sample,healthy,other],pigs},null,2));
  const query=new URLSearchParams({disease:sample.predictedDisease,confidence:String(sample.confidence),alternatives:JSON.stringify(sample.alternatives),imageUri:sample.imageUri});
  await go('/Results?'+query);
  await shot('results',{data:'Staged local sample result; actual Results component'});
  await scrollTo('RECOMMENDATIONS');
  await shot('result-guidance',{data:'Actual guidance sections for the selected sample class'});
  await go('/FarmManagement');
  await shot('farm-updated',{data:'Staged local record shown by actual Farm Management component'});
  await go('/History');
  await shot('history',{data:'Actual History component with staged local records'});
  await scrollTo('Screening ID');
  await shot('history-details',{data:'Actual saved-record metadata with staged local records'});
  await go('/Analytics');
  await shot('analytics',{data:'Actual app calculations over three staged local records'});
  await scrollTo('Monthly screening trends');
  await shot('analytics-detail',{data:'Actual app charts over three staged local records'});

  await go('/Camera');
  await page.getByText('I Agree - Open Camera',{exact:true}).click();
  await page.getByText('Pause',{exact:true}).waitFor();
  await page.waitForTimeout(600);
  await shot('camera-ready',{note:'Actual Camera component with a prerecorded public-domain reference feed. No physical camera or live inference claimed.'});
  await page.getByText('Pause',{exact:true}).click();
  await shot('camera-paused',{note:'Actual pause control and prerecorded reference camera feed'});
  await go('/');
  await shot('home-populated');
  await fs.writeFile(path.join(DIR,'workflow-errors.json'),JSON.stringify(errors,null,2));
  console.log('Completed actual workflow-state capture.');
}catch(error){
  if(new URL(page.url()).origin===ORIGIN){
    await shot('workflow-diagnostic',{error:error.message});
    await fs.writeFile(path.join(DIR,'workflow-state.txt'),await page.locator('body').innerText());
  }
  throw error;
}finally{await context.close();await browser.close();}
