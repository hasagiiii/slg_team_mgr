'use strict';
(() => {
 const menu=document.createElement('button');menu.textContent='系统配置';menu.id='systemSettings';$('mineTab').after(menu);
 document.body.insertAdjacentHTML('beforeend',`<dialog id="systemBox" aria-labelledby="settingsTitle">
 <form id="settingsForm"><div class="top"><h3 id="settingsTitle">系统配置</h3><button type="button" id="settingsClose">关闭</button></div>
 <div class="settingsBody"><label>管理员邮箱<textarea required id="adminList" rows="3" placeholder="每行填写一个邮箱"></textarea></label>
 <small>每行一个。已验证的邮箱匹配后即为管理员，至少保留一个已注册的管理员。</small>
 <h4>邮件发送 · SMTP</h4><label>服务器<input id="mailHost" placeholder="smtp.qq.com"></label>
 <div class="line"><label>连接方式<select id="mailMode"><option value="SSL">SSL / TLS</option><option value="STARTTLS">STARTTLS</option></select></label><label>端口<input type="number" min="1" max="65535" required id="mailPort"></label></div>
 <label>发件邮箱<input type="email" id="senderAddress" autocomplete="off"></label>
 <label>SMTP 用户名<input id="mailLogin" autocomplete="off" placeholder="通常为完整邮箱地址"></label>
 <label>SMTP 密码或授权码<input type="password" id="mailPassword" autocomplete="new-password"></label>
 <small>清空服务器并保存将关闭发信，并清除已存授权码。测试邮件发到当前管理员邮箱。</small>
 <button type="button" id="testMail">测试已保存的邮件配置</button>
 <h4>AI 配将 · Responses</h4>
 <label class="aiToggle"><input type="checkbox" id="aiEnabled"> 允许登录用户调用 AI 配将</label>
 <label>服务地址（Base URL）<input id="aiEndpoint" type="url" required placeholder="https://api.openai.com/v1"></label>
 <small>Sub2API 通用接口请填写站点根地址或以 /v1 结尾的地址。也可填完整的 /responses 地址。</small>
  <div style="display:flex;align-items:end;gap:8px;margin:10px 0"><label style="flex:1;min-width:0;margin:0">API Key<input type="password" id="aiKey" autocomplete="new-password" spellcheck="false" autocapitalize="off"></label><button id="toggleAiKey" type="button" aria-pressed="false" aria-controls="aiKey" aria-label="查看完整 API Key" title="查看完整 API Key" style="display:grid;place-items:center;width:44px;height:42px;padding:0"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path id="eyeSlash" d="M3 3 21 21" visibility="hidden"/></svg></button></div>
  <small id="keyNote" role="status"></small>
  <p id="providerNote" hidden style="color:#924615">服务地址已更改。请填写新 API Key，或保存时确认清除旧密钥。旧密钥不会发给新地址。</p>
 <small id="aiPath" style="display:block;white-space:pre-line;overflow-wrap:anywhere"></small>
 <label class="aiToggle"><input type="checkbox" id="clearKey"> 清除原密钥</label>
 <div style="display:flex;align-items:end;gap:8px;margin:10px 0"><label style="flex:1;min-width:0;margin:0">模型名称<input id="aiModel" required maxlength="160" placeholder="手动输入或从列表选择"></label><button type="button" id="getModels">获取模型</button></div>
 <div id="modelChoices" hidden><select id="aiModels" aria-label="服务商模型列表"></select></div>
  <p id="modelStatus" role="status" style="font-size:13px;margin:6px 0"></p>
  <label>思考深度<select id="aiEffort">
   <option value="">模型默认</option><option value="none">不推理 · none</option>
   <option value="minimal">极低 · minimal</option><option value="low">低 · low</option>
   <option value="medium">中 · medium</option><option value="high">高 · high</option>
   <option value="xhigh">极高 · xhigh</option>
  </select></label>
  <small>深度越高，等待时间和费用可能增加。不同模型支持的档位不同，若不兼容请选择「模型默认」。</small>
 <small>获取模型和测试都使用当前输入。测试可能产生调用费用；保存后才用于配将。</small>
 <p role="status" id="settingsMsg"></p><div class="line"><button class="primary" id="saveSettings">保存配置</button><button type="button" id="testAI">测试当前 AI 配置</button></div></div></form></dialog>`);
 const box=$('systemBox'),msg=$('settingsMsg');
 async function api(route,body){
  const res=await fetch('/api/'+route,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,account:playerName})}:{});
  const data=await res.json();if(!res.ok)throw Error(data.message);return data;
 }
 let revision=0,savedRoute='',hasSavedKey=false;
 function route(value){
  const base=value.trim().replace(/\/+$/,'');
  if(!base)return '';
  try{if(new URL(base).pathname==='/')return base+'/v1/responses'}catch{return ''}
  return base.replace(/\/(models|responses)$/,'')+'/responses';
 }
 function needsNewKey(){
  const ai=draft();return hasSavedKey&&route(ai.endpoint)!==savedRoute&&!ai.key&&!ai.clear;
 }
 function updateProviderNote(){
  $('providerNote').hidden=!needsNewKey();
  $('aiKey').placeholder=needsNewKey()?'请输入新服务商的 API Key':$('aiKey').dataset.hint||'';
 }
 let revealId=0,hideTimer,showingSaved=false;
 function showKey(on){
  ++revealId;clearTimeout(hideTimer);
  const button=$('toggleAiKey');button.ariaPressed=String(on);
  button.title=on?'隐藏 API Key':'查看完整 API Key';button.setAttribute('aria-label',button.title);
  $('eyeSlash').setAttribute('visibility',on?'visible':'hidden');
  if(!on&&showingSaved){$('aiKey').value='';showingSaved=false}
  $('aiKey').type=on?'text':'password';
  $('keyNote').textContent='';
  if(on)hideTimer=setTimeout(()=>showKey(false),30000);
 }
 $('toggleAiKey').onclick=async()=>{
  if($('toggleAiKey').ariaPressed==='true'){showKey(false);return}
  showKey(true);
  if($('aiKey').value)return;
  const seq=revealId;$('keyNote').textContent='读取中…';
  try{
   const result=await api('reveal-ai-key',{});
   if(seq!==revealId||!box.open)return;
   if(!result.key){showKey(false);$('keyNote').textContent='尚未保存 API Key。';return}
    showingSaved=true;$('aiKey').value=result.key;$('aiKey').scrollLeft=0;
    $('keyNote').textContent='30 秒后自动隐藏';
  }catch(e){if(seq===revealId){showKey(false);$('keyNote').textContent=e.message}}
 };
 $('aiKey').addEventListener('input',()=>{
  showingSaved=false;++revealId;$('keyNote').textContent='';
  if(!$('aiKey').value)showKey(false);
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)showKey(false)});
 $('clearKey').addEventListener('change',()=>showKey(false));
 $('aiEndpoint').addEventListener('input',()=>showKey(false));
 function draft(){return {endpoint:$('aiEndpoint').value.trim(),model:$('aiModel').value.trim(),reasoningEffort:$('aiEffort').value,key:showingSaved?'':$('aiKey').value.trim(),clear:$('clearKey').checked}}
 $('aiEffort').onchange=()=>{revision++;msg.textContent='思考深度已更改，保存后用于配将。'};
 function paths(){
  const hint=$('aiPath');hint.textContent='';
  try{
   const u=new URL($('aiEndpoint').value.trim());if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)return;
   const path=u.pathname.replace(/\/+$/,'');const base=u.origin+(path?path.replace(/\/(models|responses)$/,''):'/v1');
   hint.textContent=`GET ${base}/models\nPOST ${base}/responses`;
  }catch{}
 }
 $('aiEndpoint').addEventListener('input',paths);
 function resetModels(){
  revision++;$('modelChoices').hidden=true;$('aiModels').replaceChildren();$('modelStatus').textContent='';
  $('getModels').disabled=false;$('getModels').textContent='获取模型';
 }
 for(const field of ['aiEndpoint','aiKey','clearKey'])$(field).addEventListener('input',resetModels);
 $('getModels').onclick=async()=>{
  if(!$('aiEndpoint').reportValidity())return;
  resetModels();const seq=revision,button=$('getModels'),status=$('modelStatus'),list=$('aiModels');
  button.disabled=true;button.textContent='获取中…';
  try{
   const {models}=await api('ai-models',draft());
   if(seq!==revision)return;
   list.add(new Option(`选择模型（${models.length} 个）`,''));
   for(const name of models)list.add(new Option(name,name));
   list.value=models.includes($('aiModel').value)?$('aiModel').value:'';
   $('modelChoices').hidden=false;status.textContent='选择后点击「保存配置」。请确认所选模型支持 Responses。';
  }catch(err){if(seq===revision)status.textContent=err.message}
  finally{if(seq===revision){button.disabled=false;button.textContent='获取模型'}}
 };
 $('aiModels').onchange=()=>{if($('aiModels').value)$('aiModel').value=$('aiModels').value};
 $('aiModel').oninput=()=>{$('aiModels').value=$('aiModel').value;if($('aiModels').selectedIndex<0)$('aiModels').selectedIndex=0};
 menu.onclick=async()=>{
  try{
   const s=await api('settings');$('adminList').value=s.admins.join('\n');$('mailHost').value=s.host;
   savedRoute=route(s.ai.endpoint);hasSavedKey=s.ai.hasKey;
   $('aiEffort').value=s.ai.reasoningEffort||'';
   $('aiEnabled').checked=s.ai.enabled;$('aiEndpoint').value=s.ai.endpoint;$('aiModel').value=s.ai.model;paths();showKey(false);
   $('aiKey').value='';$('clearKey').checked=false;keyHint(s.ai.keyPreview);
   $('mailMode').value=s.transport;$('mailPort').value=s.port;$('senderAddress').value=s.sender;
   $('mailLogin').value=s.smtpUser;$('mailPassword').value='';$('mailPassword').placeholder=s.hasSecret?'已设置，留空保留':'请输入邮箱服务商授权码';msg.textContent='';box.showModal();
  }catch(e){notice(e.message,true)}
 };
 function keyHint(preview){
  $('aiKey').dataset.hint=preview?`${preview}（留空保留）`:'填写服务商密钥（无鉴权的本地服务可留空）';
  updateProviderNote();
 }
 for(const id of ['aiEndpoint','aiKey','clearKey'])$(id).addEventListener('input',updateProviderNote);
 $('settingsClose').onclick=()=>box.close();box.onclose=()=>{resetModels();showKey(false);$('mailPassword').value='';$('aiKey').value='';keyHint('')};
 $('testAI').onclick=async()=>{
  if(!$('aiEndpoint').reportValidity()||!$('aiModel').reportValidity())return;
  const seq=revision;$('testAI').disabled=true;msg.textContent='正在测试当前 Responses 配置…';
  try{const result=await api('test-ai',draft());if(seq===revision)msg.textContent=result.message}catch(e){if(seq===revision)msg.textContent=e.message}finally{$('testAI').disabled=false;if(seq!==revision)msg.textContent='配置已更改，请重新测试。'}
 };
 $('mailMode').onchange=()=>$('mailPort').value=$('mailMode').value==='SSL'?465:587;
 $('settingsForm').onsubmit=async e=>{
  e.preventDefault();const admins=$('adminList').value.toLowerCase().split(/[\s,，;；]+/).filter(Boolean);
  if(!admins.includes(playerName)&&!confirm('保存后当前账号会失去管理员权限，确认继续？'))return;
  try{
   const ai={enabled:$('aiEnabled').checked,...draft()};
   if(needsNewKey()){
    if(!confirm('未填写新 API Key。是否保存新地址并清除原密钥？取消可返回填写新密钥。')){
     msg.textContent='尚未保存，请填写新密钥。';$('aiKey').focus();return;
    }
    ai.clear=true;
   }
   $('saveSettings').disabled=true;msg.textContent='保存中…';
   const data=await api('settings',{admins,ai,host:$('mailHost').value.trim(),port:+$('mailPort').value,transport:$('mailMode').value,sender:$('senderAddress').value,smtpUser:$('mailLogin').value,password:$('mailPassword').value});
   savedRoute=route(ai.endpoint);hasSavedKey=!!data.keyPreview;
   $('aiKey').value='';$('clearKey').checked=false;showKey(false);keyHint(data.keyPreview);
   if(!data.isAdmin){location.reload();return}
   $('mailPassword').value='';$('mailPassword').placeholder=$('mailHost').value?'已设置，留空保留':'请输入邮箱服务商授权码';msg.textContent=data.message+' Base URL：'+ai.endpoint;
  }catch(err){msg.textContent='保存失败：'+err.message}
  finally{$('saveSettings').disabled=false}
 };
 $('testMail').onclick=async()=>{
  $('testMail').disabled=true;msg.textContent='正在发送测试邮件…';
  try{msg.textContent=(await api('test-mail',{})).message}catch(e){msg.textContent=e.message}finally{$('testMail').disabled=false}
 };
})();
