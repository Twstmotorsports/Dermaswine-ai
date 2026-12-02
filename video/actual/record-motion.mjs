// Real interaction recordings in the explicitly authorized isolated browser.
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const ROOT=path.dirname(fileURLToPath(import.meta.url));
const ORIGIN='http://localhost:8082';
const DIR=path.join(ROOT,'motion');
await fs.mkdir(DIR,{recursive:true});
const scenes=JSON.parse(await fs.readFile(path.join(ROOT,'voiceover.json'),'utf8'));
const browser=await chromium.launch({headless:true,channel:'chrome',args:[
  '--use-fake-device-for-media-stream',
  '--use-file-for-fake-video-capture='+path.join(ROOT,'reference/camera-motion.y4m'),
]});
const context=await browser.newContext({viewport:{width:480,height:900},deviceScaleFactor:2,
  recordVideo:{dir:DIR,size:{width:960,height:1800}}});
await context.grantPermissions(['camera'],{origin:ORIGIN});
await context.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin===ORIGIN||['data:','blob:'].includes(u.protocol))return route.continue();
  if(u.hostname==='johnnysins123-ddermaai.hf.space'&&u.pathname.endsWith('/upload'))
    await new Promise(resolve=>setTimeout(resolve,6500));
  return route.abort('blockedbyclient');
});
let page,begin,events=[];
const resuming=process.argv.includes('--resume');
const manifest=resuming?JSON.parse(await fs.readFile(path.join(DIR,'manifest.json'),'utf8')):[];
let resultRoute;
if(resuming){
  const demo=JSON.parse(await fs.readFile(path.join(DIR,'demo-data.json'),'utf8'));
  const first=demo.records[0];
  const farms=[{id:first.farmId,name:first.farmName,farmIdentification:first.farmIdentification,location:'Davao Region',ownerId:'anonymous',createdAt:first.createdAt}];
  await context.addInitScript(({farms,pigs,records})=>{
    if(location.origin==='http://localhost:8082'&&!localStorage.getItem('@dermaswine/farms/anonymous')){
      localStorage.setItem('@dermaswine/farms/anonymous',JSON.stringify(farms));
      localStorage.setItem('@dermaswine/pigs/anonymous',JSON.stringify(pigs));
      localStorage.setItem('@dermaswine/screenings/anonymous',JSON.stringify(records));
    }
  },{farms,pigs:demo.pigs,records:demo.records});
  resultRoute='/Results?'+new URLSearchParams({disease:first.predictedDisease,confidence:String(first.confidence),alternatives:JSON.stringify(first.alternatives),imageUri:first.imageUri});
}
const wait=ms=>page.waitForTimeout(ms);
const elapsed=()=> (Date.now()-begin)/1000;
async function at(seconds){await wait(Math.max(0,seconds*1000-(Date.now()-begin)));}
async function navigate(route,ready=true){
  const u=new URL(route,ORIGIN);assert.equal(u.origin,ORIGIN);
  await page.goto(u.href,{waitUntil:'domcontentloaded'});
  if(ready)await wait(3400);
  await page.evaluate(()=>document.fonts.ready);
}
async function click(locator){
  locator=locator.filter({visible:true}).first();
  await locator.scrollIntoViewIfNeeded();
  const box=await locator.boundingBox();
  if(box)events.push({kind:'tap',time:elapsed(),x:box.x+box.width/2,y:box.y+box.height/2});
  await locator.click();
}
async function type(placeholder,value,delay=65){
  const input=page.getByPlaceholder(placeholder,{exact:true});
  await click(input);await input.fill('');await input.pressSequentially(value,{delay});
}
async function scroll(pixels,milliseconds=2000){
  await page.mouse.move(250,470);
  const count=Math.max(1,Math.round(milliseconds/45));
  const before=await scrollState();
  for(let i=0;i<count;i++){await page.mouse.wheel(0,pixels/count);await wait(milliseconds/count);}
  events.push({kind:'scroll',time:elapsed(),pixels,before,after:await scrollState()});
}
async function scrollState(){return page.evaluate(()=>[...document.querySelectorAll('*')].filter(e=>e.scrollTop>0).map(e=>({top:Math.round(e.scrollTop),height:e.scrollHeight,client:e.clientHeight})).slice(0,8));}
async function consent(){
  const checkbox=page.getByText(/I understand and consent to image capture/);
  if(await checkbox.isVisible()){
    await checkbox.click();await page.getByText('I Agree & Continue',{exact:true}).click();
  }
}
async function seedDemo(){
  const state=await page.evaluate(()=>({farms:JSON.parse(localStorage.getItem('@dermaswine/farms/anonymous')||'[]'),pigs:JSON.parse(localStorage.getItem('@dermaswine/pigs/anonymous')||'[]')}));
  assert.equal(state.farms.length,1);assert.equal(state.pigs.length,1);
  const now=Date.now();
  const base={id:'motion-demo-001',screeningId:'SCR-DEMO-001',ownerId:'anonymous',farmId:state.farms[0].id,farmName:state.farms[0].name,farmIdentification:'DEMO-FARM-001',pigDocId:state.pigs[0].id,pigId:'PIG-001',predictedDisease:'sarcoptic_mange',diseaseTitle:'Sarcoptic Mange',confidence:.87,alternatives:[{label:'exudative_epidermitis',confidence:.56},{label:'swine_pox',confidence:.52}],imageUri:ORIGIN+'/__demo/skin-reference.jpg',uploadedImageUrl:ORIGIN+'/__demo/skin-reference.jpg',annotatedImageUrl:'',screeningStatus:'Completed',imageSource:'uploaded',screeningDate:now,createdAt:now,updatedAt:now,backend:'local'};
  const records=[base,{...base,id:'motion-demo-002',screeningId:'SCR-DEMO-002',predictedDisease:'healthy',diseaseTitle:'Healthy Skin',confidence:.93,alternatives:[],createdAt:now-3600000,screeningDate:now-3600000},{...base,id:'motion-demo-003',screeningId:'SCR-DEMO-003',predictedDisease:'swine_pox',diseaseTitle:'Swine Pox',confidence:.79,alternatives:[],createdAt:now-7200000,screeningDate:now-7200000}];
  const pigs=[{...state.pigs[0],healthStatus:'Suspected condition',lastScreeningDisease:'sarcoptic_mange',lastScreeningId:base.screeningId,lastScreeningAt:now}];
  await page.evaluate(({records,pigs})=>{localStorage.setItem('@dermaswine/screenings/anonymous',JSON.stringify(records));localStorage.setItem('@dermaswine/pigs/anonymous',JSON.stringify(pigs));},{records,pigs});
  resultRoute='/Results?'+new URLSearchParams({disease:base.predictedDisease,confidence:String(base.confidence),alternatives:JSON.stringify(base.alternatives),imageUri:base.imageUri});
  await fs.writeFile(path.join(DIR,'demo-data.json'),JSON.stringify({disclosure:'Staged local demo records, not measured predictions',records,pigs},null,2));
}
async function record(index,route,action,setup){
  if(resuming&&manifest.some(r=>r.scene===index))return;
  const started=Date.now();
  page=await context.newPage();
  page.on('popup',p=>p.close());page.on('dialog',d=>d.dismiss());
  await navigate(route,index!==0);
  if(setup)await setup();
  events=[];begin=Date.now();
  const offset=(begin-started)/1000;
  await action();
  const target=scenes[index].end-scenes[index].start;
  await at(target);
  const duration=elapsed();
  assert.equal(new URL(page.url()).origin,ORIGIN);
  const video=page.video();
  const file=path.join(DIR,`scene-${String(index).padStart(2,'0')}.webm`);
  await page.close();await video.saveAs(file);
  manifest.push({scene:index,file,offset,duration,targetDuration:target,viewport:{width:480,height:900},videoSize:{width:960,height:1800},events,source:'Recorded actual app interactions; no screenshot video generation',sampleRecords:index>=4&&index<=9,referenceCamera:index===10});
  await fs.writeFile(path.join(DIR,'manifest.json'),JSON.stringify(manifest,null,2));
  console.log(`Recorded moving scene ${index+1}/12: ${duration.toFixed(2)} seconds; ${events.length} interactions`);
}
try{
  await record(0,'/',async()=>{await at(3.4);await scroll(350,2500);await at(6.3);await scroll(-250,1300);});
  await record(1,'/',async()=>{await scroll(1250,3200);await at(4);await click(page.getByText('View all',{exact:true}).first());await at(5.2);await scroll(500,3000);await at(9);await scroll(-180,800);});
  await record(2,'/FarmManagement',async()=>{
    await click(page.getByText('Register Farm',{exact:true}));
    await type('e.g. Davao Swine Farm','Davao Demo Farm',60);await type('Farm ID / code','DEMO-FARM-001',55);await type('Barangay, city, province','Davao Region',45);
    await at(4.7);await click(page.getByText('Save',{exact:true}).last());await at(5.7);await click(page.getByText('+ Add pig',{exact:true}));
    await type('e.g. PIG-001','PIG-001',65);await type('Breed','Large White',50);await type('e.g. 3 months','3 months',45);await type('Healthy / Suspected condition','Unknown',50);
    await at(10.7);await click(page.getByText('Save',{exact:true}).last());await at(11.6);await scroll(240,1800);await at(13.6);await scroll(-170,1900);
  });
  await record(3,'/detect',async()=>{
    await scroll(260,1500);await at(2.2);await click(page.getByText(/I understand and consent to image capture/));
    await at(3.8);await click(page.getByText('I Agree & Continue',{exact:true}));await at(5.1);await scroll(450,3000);await at(9);await scroll(-360,2100);
  });
  await record(4,'/detect',async()=>{
    await click(page.getByText('Davao Demo Farm',{exact:true}));await at(1.2);await click(page.getByText('PIG-001',{exact:true}));await scroll(260,1300);
    await at(3.8);const picker=page.waitForEvent('filechooser');await click(page.getByText('Upload a Photo',{exact:true}));await (await picker).setFiles(path.join(ROOT,'reference/skin-reference.jpg'));
    await page.getByText('Running YOLOv8 detection...',{exact:true}).waitFor();await at(11.5);await seedDemo();
    await click(page.getByLabel('Open detection history'));await at(14);await click(page.getByText('Open full result',{exact:true}).first());await at(16);await scroll(250,3000);
  },consent);
  await record(5,resultRoute,async()=>{
    await at(.5);await scroll(210,3000);await at(4.5);await scroll(320,4000);await at(9.5);await scroll(260,3500);await at(14.5);await scroll(-670,5000);
  });
  await record(6,resultRoute,async()=>{
    await scroll(380,3500);await at(4.5);await scroll(400,4500);await at(10);await scroll(300,4000);await at(15);await scroll(-170,1300);
  },async()=>{await scroll(550,900);});
  await record(7,'/FarmManagement',async()=>{
    await scroll(180,1800);await at(2.5);await click(page.getByText('Edit',{exact:true}).first());await at(4.2);await type('Optional notes','Follow-up review',70);await at(7.8);await click(page.getByText('Save',{exact:true}).last());await at(9);await scroll(220,1800);await at(11.2);await scroll(-250,2000);
  });
  await record(8,'/History',async()=>{
    await scroll(450,3500);await at(4.5);await scroll(350,2400);await at(7.5);await click(page.getByText('Open full result',{exact:true}).first());await at(10);await scroll(430,3500);await at(15);await click(page.getByText('Back',{exact:true}));await at(17);await scroll(-260,2300);
  });
  await record(9,'/Analytics',async()=>{
    await at(.5);await scroll(280,3500);await at(5);await scroll(300,4000);await at(10.5);await scroll(-340,3800);await at(15);await scroll(-200,2000);
  });
  await record(10,'/Camera',async()=>{
    await at(2.5);await click(page.getByText('Pause',{exact:true}));await at(5.7);await click(page.getByText('Resume',{exact:true}));await at(8.8);await click(page.getByText('Pause',{exact:true}));await at(11);await click(page.getByText('History',{exact:true}));await at(12.2);await scroll(200,1300);
  },async()=>{await page.getByText('I Agree - Open Camera',{exact:true}).click();await page.getByText('Pause',{exact:true}).waitFor();});
  await record(11,'/',async()=>{await at(.5);await scroll(300,2500);await at(3.8);await scroll(-300,2400);});
  console.log('Completed all real interaction recordings.');
}finally{await context.close();await browser.close();}
