<script lang="ts">
 import {apiFetch} from '#lib/client/api-fetch';
 let password=$state(''),error=$state(''),busy=$state(false);
 async function login(){busy=true;error='';try{const bytes=new TextEncoder().encode('petigree:'+password);const authorization='Basic '+btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''));const r=await apiFetch('/api/session/login',{method:'POST',headers:{authorization}});if(!r.ok)throw Error('Sign-in failed');password='';location.replace('/');}catch{error='Sign-in failed. Check the password and connection.';}finally{busy=false;}}
</script>
<svelte:head><title>Sign in · Petigree</title></svelte:head>
<main><h1>Petigree</h1><form onsubmit={e=>{e.preventDefault();void login();}}><label>Household password<input type="password" autocomplete="current-password" required bind:value={password}/></label><button disabled={busy} type="submit">Sign in</button>{#if error}<p role="alert">{error}</p>{/if}</form></main>
<style>
 :global(body){background:#17222e;color:#f4e8d5;font:16px system-ui;margin:0}
 main{max-width:23rem;margin:12vh auto;padding:1.5rem;background:#263747;border-top:4px solid #81bbac;box-shadow:0 5px #101a24;border-radius:6px}
 h1{display:flex;align-items:center;gap:.75rem;margin:0 0 1.5rem;color:#ffd597;font:700 2rem monospace}
 h1::before{content:'';background:url('/icon.svg') center/contain;width:58px;height:58px}
 form,label{display:grid;gap:1rem;min-width:0}
 input,button{font:inherit;padding:.8rem;min-width:0;border:1px solid #8293a1;border-radius:5px}
 input{background:#172636;color:inherit}
 button{background:#a5d9c5;color:#142e33;cursor:pointer;font-weight:700;box-shadow:inset 0 -3px #0003}
 :focus-visible{outline:3px solid #ffe29f;outline-offset:2px}
 @media(max-width:450px){main{margin:10vh 14px;padding:1rem}}
</style>
