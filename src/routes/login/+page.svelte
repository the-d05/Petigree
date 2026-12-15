<script lang="ts">
 let password=$state(''),error=$state(''),busy=$state(false);
 async function login(){busy=true;error='';try{const bytes=new TextEncoder().encode('petigree:'+password);const authorization='Basic '+btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''));const r=await fetch('/api/session/login',{method:'POST',headers:{authorization}});if(!r.ok)throw Error('Sign-in failed');password='';location.replace('/');}catch{error='Sign-in failed. Check the password and connection.';}finally{busy=false;}}
</script>
<svelte:head><title>Sign in · Petigree</title></svelte:head>
<main><h1>Petigree</h1><form onsubmit={e=>{e.preventDefault();void login();}}><label>Household password<input type="password" autocomplete="current-password" required bind:value={password}/></label><button disabled={busy} type="submit">Sign in</button>{#if error}<p role="alert">{error}</p>{/if}</form></main>
<style>main{max-width:28rem;margin:12vh auto;padding:2rem;font-family:system-ui}form,label{display:grid;gap:1rem}input,button{font:inherit;padding:.8rem}</style>
