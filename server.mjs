// The adapter starts the server and owns graceful shutdown. Framework-level
// rejections (including CSRF) can occur before the SvelteKit handle hook.
import {server} from './build/index.js';
const secure=process.env.ORIGIN?.startsWith('https://');
server.prependListener('request',(_request,response)=>{
 response.setHeader('Cache-Control','no-store');
 response.setHeader('X-Content-Type-Options','nosniff');
 response.setHeader('X-Frame-Options','DENY');
 response.setHeader('Referrer-Policy','no-referrer');
 response.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
 if(secure)response.setHeader('Strict-Transport-Security','max-age=31536000');
});
