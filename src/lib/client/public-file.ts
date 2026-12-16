// These checks detect error pages and mismatched shell builds, not arbitrary
// byte corruption. Public files are served under the app's trusted origin.
export function validPublicFile(path:string,response:Response|undefined,version:string){
 if(!response||response.status!==200||response.redirected)return false;
 const mime=response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
 if(!mime)return false;
 if(path==='/offline-shell')return mime==='text/html'&&response.headers.get('X-Petigree-Shell')===version;
 if(path.endsWith('.js'))return ['application/javascript','text/javascript'].includes(mime);
 if(path.endsWith('.css'))return mime==='text/css';
 if(path.endsWith('.svg'))return mime==='image/svg+xml';
 if(path.endsWith('.webmanifest'))return ['application/manifest+json','application/json'].includes(mime);
 if(path.endsWith('.json'))return mime==='application/json';
 if(path.endsWith('.html'))return mime==='text/html';
 // Future manifest entries still cannot be replaced by a login page.
 return mime!=='text/html';
}
