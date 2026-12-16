import {describe,expect,it} from 'vitest';
import {validPublicFile} from './public-file';

function file(mime:string,extra:HeadersInit={},status=200){
 return new Response('synthetic',{status,headers:{'content-type':mime,...extra}});
}
const valid=(path:string,response?:Response)=>validPublicFile(path,response,'current');

describe('offline public files',()=>{
 it('requires a successful response of the expected type for every current asset',()=>{
  for(const [path,mime] of [
   ['/chunk.js','application/javascript'],['/other.js','text/javascript; charset=UTF-8'],
   ['/main.css','text/css'],['/icon.svg','image/svg+xml'],
   ['/manifest.webmanifest','application/manifest+json'],['/manifest.webmanifest','application/json'],
   ['/offline.html','text/html'],['/version.json','application/json']
  ]){
   expect(valid(path,file(mime)),path).toBe(true);
   expect(valid(path,file(mime,{},503)),path).toBe(false);
   expect(valid(path,undefined),path).toBe(false);
   if(!path.endsWith('.html'))expect(valid(path,file('text/html')),path).toBe(false);
  }
  expect(valid('/chunk.js',file('text/plain'))).toBe(false);
  expect(valid('/main.css',file('application/javascript'))).toBe(false);
  expect(valid('/chunk.js',new Response(new Uint8Array([1])))).toBe(false);
 });
 it('recognizes only the matching public shell',()=>{
  expect(valid('/offline-shell',file('text/html',{'X-Petigree-Shell':'current'}))).toBe(true);
  expect(valid('/offline-shell',file('text/html',{'X-Petigree-Shell':'older'}))).toBe(false);
  expect(valid('/offline-shell',file('text/html'))).toBe(false);
  expect(valid('/offline-shell',file('application/json',{'X-Petigree-Shell':'current'}))).toBe(false);
 });
});
