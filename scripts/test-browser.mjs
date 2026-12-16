import {chromium,firefox,webkit} from 'playwright';

export async function launchBrowser(){
 const name=process.env.PETIGREE_BROWSER??'chromium';
 const engines={chromium,firefox,webkit};
 if(!Object.hasOwn(engines,name))throw Error('Unknown browser engine');
 const browser=await engines[name].launch({
  headless:true,executablePath:name==='chromium'?process.env.CHROMIUM_PATH:undefined
 });
 console.log('Browser engine',name,browser.version());
 return browser;
}
