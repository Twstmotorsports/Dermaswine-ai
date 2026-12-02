import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const dist=path.resolve(root,'../../dist');
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.ttf':'font/ttf','.woff2':'font/woff2','.json':'application/json','.ico':'image/x-icon'};
const server=http.createServer(async(req,res)=>{
  try{
    if(req.headers.host!=='localhost:8082'){res.writeHead(403).end();return;}
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost:8082').pathname);
    if(pathname==='/__demo/skin-reference.jpg'){
      const image=await fs.readFile(path.join(root,'reference/skin-reference.jpg'));
      res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store'}).end(image);return;
    }
    const target=path.resolve(dist,'.'+pathname);
    if(target!==dist&&!target.startsWith(dist+path.sep)){res.writeHead(403).end();return;}
    const candidates=[target,target+'.html',path.join(target,'index.html')];
    if(pathname.startsWith('/disease/'))candidates.push(path.join(dist,'disease/[id].html'));
    let file;
    for(const candidate of candidates){try{if((await fs.stat(candidate)).isFile()){file=candidate;break;}}catch{}}
    if(!file)file=path.join(dist,'index.html');
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
    res.end(await fs.readFile(file));
  }catch(error){res.writeHead(500,{'Content-Type':'text/plain'}).end(error.message);}
});
server.listen(8082,'localhost',()=>console.log('Serving actual Expo export at http://localhost:8082'));
