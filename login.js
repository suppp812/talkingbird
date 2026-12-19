(function login(base,apikey,panel){
 if(window.top!==window.self){document.body.textContent='Open the owner page in a separate tab.';return}
 const form=document.getElementById('auth'),feedback=document.getElementById('feedback');
 async function send(path,body,token){
   const headers={'Content-Type':'application/json',apikey};
   if(token)headers.Authorization='Bearer '+token;
   return fetch(base+path,{method:'POST',credentials:'omit',cache:'no-store',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(13000)});
 }
 form.onsubmit=async event=>{
   event.preventDefault();if(form.querySelector('button').disabled)return;
   form.querySelector('button').disabled=true;
   feedback.textContent='Checking owner access…';
   let access='';
   try{
     const response=await send('/auth/v1/token?grant_type=password',{email:form.elements.email.value.trim(),password:form.elements.password.value});
     form.elements.password.value='';
     if(!response.ok)throw Error('Sign in failed. Check your Talking Bird email and password.');
     const result=await response.json();access=result.access_token;
     if(!access)throw Error('Sign in again with your owner account.');
     const auth=await send('/rest/v1/rpc/bird_call',{p:{op:'dashboard'}},access);
     if(!auth.ok)throw Error('Owner controls are temporarily unavailable.');
     const state=await auth.json();
     if(!Array.isArray(state?.flags))throw Error('Only the Talking Bird owner can open this dashboard.');
     document.querySelector('main').innerHTML=panel;
     window.talkingBirdSession=access;
     const script=document.createElement('script');script.src='./bird.js';document.head.appendChild(script);
     document.getElementById('logout').onclick=async()=>{
       delete window.talkingBirdSession;
       document.querySelector('main').textContent='Signing out…';
       try{await send('/auth/v1/logout?scope=local',{},access)}catch{}finally{location.replace('./admin.html')}
     };
     window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
     setTimeout(()=>location.reload(),Math.max(5000,((result.expires_in||3600)-15)*1000));
   }catch(e){
     if(access)send('/auth/v1/logout?scope=local',{},access).catch(()=>{});
     form.elements.password.value='';form.querySelector('button').disabled=false;
     feedback.textContent=['TimeoutError','TypeError'].includes(e.name)?'Could not reach the server. Please try again.':e.message;
   }
 };
})("https://yyvyvbadeskayofgyeui.supabase.co","sb_publishable_gJAbzKJBbRcIG4s6gIMu1g_6_Ifa3s3","<section class=\"box admin\"><div class=\"group\"><span class=\"chip\"><svg class=\"ico\" aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M7 10V7a5 5 0 1 1 10 0v3m-5 5v2\"/><rect x=\"4\" y=\"10\" width=\"16\" height=\"12\" rx=\"3\"/></svg> Owner only</span><a href=\"./\" class=\"text\">Back to calls</a></div>\n <h1>Bird control</h1><p>Only you can change these settings. Call audio never appears here.</p>\n <div class=\"stats\"><div><strong id=\"waiting\">…</strong>Waiting</div><div><strong id=\"calls\">…</strong>Live calls</div><div><strong id=\"openCount\">…</strong>New reports</div></div>\n <div class=\"group\"><h2>Call settings</h2><button id=\"reload\" class=\"gentle\">Refresh</button></div>\n <fieldset id=\"controls\" disabled>\n <label class=\"consent\"><input type=\"checkbox\" id=\"paused\"> Pause new matches</label>\n <label class=\"consent\"><input type=\"checkbox\" id=\"clips\"> Allow clips when both people agree</label>\n <h3>Available voices</h3>\n <div class=\"toggles\"><label><input type=\"checkbox\" id=\"enablebird\">Chatter Bird</label><label><input type=\"checkbox\" id=\"enabledemon\">Demon</label><label><input type=\"checkbox\" id=\"enablegorilla\">Gorilla</label><label><input type=\"checkbox\" id=\"enablerobot\">Robot</label><label><input type=\"checkbox\" id=\"enablealien\">Alien</label><label><input type=\"checkbox\" id=\"enablesquirrel\">Squirrel</label></div>\n <label for=\"message\">Homepage notice</label><input type=\"text\" id=\"message\" placeholder=\"Optional message for visitors\" maxlength=\"120\">\n <button class=\"main\" id=\"save\">Save changes</button></fieldset>\n <p id=\"feedback\" role=\"status\"></p>\n <h2>Reports</h2><div id=\"flags\"></div>\n <h2>Sound check</h2><p>Send test tones between two private callers to check both directions. This never opens your mic or joins a real call.</p><button class=\"gentle\" id=\"test\">Run call test</button><p id=\"result\" role=\"status\"></p>\n <button id=\"logout\" class=\"text\">Sign out</button></section>");