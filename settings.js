'use strict';
(() => {
 function keyField(label,id,button,note){
  return `<div class="settingsKey"><label>${label}<input type="password" id="${id}" autocomplete="new-password" spellcheck="false" autocapitalize="off"></label>
   <button id="${button}" type="button" aria-pressed="false" aria-controls="${id}" aria-label="查看完整 ${label}" title="查看完整 ${label}">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="eyeSlash" d="M3 3 21 21" visibility="hidden"/></svg>
   </button></div><small id="${note}" role="status"></small>`;
 }
 const menu=document.createElement('button');menu.textContent='系统设置';menu.id='systemSettings';menu.ariaPressed='false';$('mineTab').after(menu);
 $('mine').insertAdjacentHTML('afterend',`<section id="systemBox" class="wrap" aria-labelledby="settingsTitle" hidden>
 <div class="title"><h2 id="settingsTitle">系统设置</h2><div class="line" id="settingsLinks" hidden><button id="jumpUsers">用户管理 ↓</button><button id="jumpUsage">AI 使用流水 ↓</button></div></div>
 <p id="settingsLoad" role="status"></p><form id="mailTestForm"></form>
 <form id="settingsForm" hidden><div class="settingsBody">
 <div class="settingsCard"><h3>管理员与邮件</h3><label>管理员邮箱<textarea required id="adminList" rows="3" placeholder="每行填写一个邮箱"></textarea></label>
 <small>每行一个。已验证的邮箱匹配后即为管理员，至少保留一个已注册的管理员。</small>
 <h4 class="line">邮件发送 · SMTP <small id="mailState" role="status"></small></h4>
 <div id="resendFields">
 <div id="smtpConnection">
  <label>SMTP 服务器<input id="mailHost" autocomplete="off" spellcheck="false" placeholder="smtp.resend.com" maxlength="253"></label>
  <label>SMTP 端口<input type="number" id="mailPort" min="1" max="65535" step="1" placeholder="465"></label>
  <label>加密方式<select id="mailMode"><option value="SSL">SSL/TLS</option><option value="STARTTLS">STARTTLS</option></select></label>
  <label>SMTP 登录用户名<input id="mailLogin" autocomplete="off" placeholder="resend 或邮箱账号" spellcheck="false" maxlength="256"></label>
 </div>
 ${keyField('SMTP 密码、授权码或 API Key','resendKey','toggleResendKey','resendKeyNote')}
 <small id="smtpChangeHint" role="status" hidden>连接设置已更改，请重新输入密码或 API Key。旧密钥不会发送到新地址。</small>
 <label>发件邮箱<input type="email" id="resendSender" placeholder="noreply@example.com" autocomplete="off"></label>
 <small>Resend 使用 smtp.resend.com、465、SSL/TLS，登录用户名为 resend，密码填 API Key。发件邮箱须使用已验证域名。未配置不启用。</small>
 <div id="clearMailRow" hidden><button type="button" id="clearMail">清空邮件配置</button> <small>保存后停用并删除已存密钥。</small></div>
 </div>
 <div id="mailTestFields">
 <label>测试收件邮箱<input type="email" id="testRecipient" autocomplete="off" placeholder="仅用于本次测试" form="mailTestForm"></label>
 <small>使用当前输入试发，不会保存。点击底部「保存配置」后，注册验证码才会使用此配置。</small>
 <div style="margin-top:10px"><button type="button" id="testMail">发送测试邮件</button></div>
 <p id="mailStatus" role="status" aria-live="polite" style="font-size:14px;overflow-wrap:anywhere;margin:6px 0"></p>
 </div>
 </div><div class="settingsCard"><h3>AI 配将 <small>Responses</small></h3>
 <label class="aiToggle"><input type="checkbox" id="aiEnabled"> 允许登录用户调用 AI 配将</label>
 <label>服务地址（Base URL）<input id="aiEndpoint" type="url" required placeholder="https://api.openai.com/v1"></label>
 <small>Sub2API 通用接口请填写站点根地址或以 /v1 结尾的地址。也可填完整的 /responses 地址。</small>
 ${keyField('API Key','aiKey','toggleAiKey','keyNote')}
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
 <div class="settingsTest"><button type="button" id="testAI">测试当前 AI 配置</button></div></div></div>
 <div class="line settingsActions"><p role="status" id="settingsMsg"></p><button class="primary" id="saveSettings">保存配置</button></div></form>
 <section class="settingsCard" id="usersPanel" aria-labelledby="usersTitle" hidden>
  <div class="line"><h3 id="usersTitle">用户管理 <small id="usersCount"></small></h3>
   <form id="usersSearch" role="search"><input type="search" id="usersQuery" aria-label="按邮箱、用户名或用户 ID 搜索" placeholder="邮箱、用户名或用户 ID" maxlength="254" autocomplete="off"><button class="primary">搜索</button><button type="button" id="usersRefresh">刷新</button></form>
  </div>
  <div class="usageScroll"><table id="usersTable" hidden><thead><tr><th>用户 ID</th><th>用户名</th><th>注册邮箱</th><th>角色</th><th>注册时间</th><th>最近登录</th></tr></thead><tbody id="usersRows"></tbody></table></div>
  <p id="usersStatus" role="status"></p>
  <div class="line usageFoot"><small>按用户 ID 倒序排列。升级前未保存的时间显示为「未记录」。</small>
   <div id="usersPager" hidden><button id="usersPrev">上一页</button><span id="usersPage"></span><button id="usersNext">下一页</button></div>
  </div>
 </section>
 <section class="settingsCard" id="usagePanel" aria-labelledby="usageTitle" hidden>
  <div class="line"><h3 id="usageTitle">AI 使用流水</h3><button id="usageRefresh">刷新流水</button></div>
  <div id="usageTotals"></div>
  <div class="usageScroll"><table id="usageTable" hidden><thead><tr><th>调用时间</th><th>使用账号</th><th>功能</th><th>模型</th><th>结果</th><th>耗时</th><th>输入</th><th>输出</th><th>总 Token</th></tr></thead><tbody id="usageRows"></tbody></table></div>
  <p id="usageStatus" role="status"></p>
  <div class="line usageFoot"><small>最近完成的调用在前。用量由服务商提供，未返回的数值显示为「—」。<span id="usageCoverage"></span></small>
   <div id="usagePager" hidden><button id="usagePrev">上一页</button><span id="usagePage"></span><button id="usageNext">下一页</button></div>
  </div>
 </section></section>`);
 const box=$('systemBox'),msg=$('settingsMsg');
 let viewId=0,usageId=0,cursors=[null],nextCursor=null;
 const features={'/api/team-ai':'AI 配将','/api/team-consult':'单队咨询','/api/drill-analysis':'战报解析','/api/real-analysis':'实战复盘','/api/test-ai':'配置测试','/api/kit-scan':'装备识别'};
 const number=value=>value==null?'—':value.toLocaleString('zh-CN');
 const formatTime=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
 let usersId=0,usersPage=1,usersQuery='';
 async function loadUsers(page=1,query=$('usersQuery').value.trim()){
  const seq=++usersId,rows=$('usersRows'),status=$('usersStatus');
  $('usersPager').hidden=$('usersTable').hidden=true;
  $('usersRefresh').disabled=true;rows.replaceChildren();$('usersCount').textContent='';status.textContent='正在读取注册用户…';
  try{
   const data=await api('users',{page,query});if(seq!==usersId)return;
   usersPage=data.page;usersQuery=query;
   $('usersCount').textContent=query?`匹配 ${number(data.total)} 人`:`已注册 ${number(data.total)} 人`;
   const time=value=>value?formatTime.format(new Date(value)):'未记录';
   for(const user of data.items){
    const row=rows.insertRow();
    for(const value of [user.id,user.username,user.email||'未绑定',user.isAdmin?'管理员':'普通用户',time(user.registeredAt),time(user.lastLoginAt)])row.insertCell().textContent=value;
    if(user.isAdmin)row.cells[3].className='usersAdmin';
   }
   $('usersTable').hidden=!data.items.length;status.textContent=data.items.length?'':query?'未找到匹配的用户。':'暂无注册用户。';
   $('usersPager').hidden=data.pages<=1;$('usersPage').textContent=`第 ${data.page} / ${data.pages} 页`;
   $('usersPrev').disabled=data.page===1;$('usersNext').disabled=data.page===data.pages;
  }catch(e){if(seq===usersId)status.textContent='用户读取失败：'+e.message}
  finally{if(seq===usersId)$('usersRefresh').disabled=false}
 }
 $('jumpUsers').onclick=()=>$('usersPanel').scrollIntoView({block:'start'});
 $('usersSearch').onsubmit=e=>{e.preventDefault();loadUsers()};
 $('usersQuery').oninput=()=>{if(!$('usersQuery').value)loadUsers()};
 $('usersRefresh').onclick=()=>loadUsers($('usersQuery').value.trim()===usersQuery?usersPage:1);
 $('usersPrev').onclick=()=>loadUsers(usersPage-1,usersQuery);
 $('usersNext').onclick=()=>loadUsers(usersPage+1,usersQuery);
 async function loadUsage(pages=[null]){
  const seq=++usageId,status=$('usageStatus'),rows=$('usageRows');
  $('usageRefresh').disabled=$('usageNext').disabled=$('usagePrev').disabled=true;
  status.textContent='正在读取流水…';
  try{
   const data=await api('ai-usage',{before:pages.at(-1)});
   if(seq!==usageId)return;
   cursors=pages;nextCursor=data.hasMore?data.items.at(-1).id:null;
   $('usageTotals').replaceChildren();
   for(const [key,value] of [['累计调用',data.count],['成功',data.count-data.failed],['失败',data.failed],['已上报 Token',data.tokens]]){
    const item=document.createElement('span'),n=document.createElement('b');n.textContent=number(value);item.append(key,n);$('usageTotals').append(item);
   }
   rows.replaceChildren();
   for(const entry of data.items){
    const row=rows.insertRow();
    const elapsed=entry.elapsedMs<1000?entry.elapsedMs+' ms':(entry.elapsedMs/1000).toFixed(1)+' s';
    for(const text of [formatTime.format(new Date(entry.started)),entry.account||'已注销',features[entry.feature]||'其他',entry.model,entry.ok?'成功':'失败',elapsed,number(entry.input),number(entry.output),number(entry.total)])row.insertCell().textContent=text;
    row.cells[4].className=entry.ok?'usageOk':'usageFailed';
   }
   $('usageTable').hidden=!data.items.length;
   $('usageCoverage').textContent=data.count?`${number(data.reported)} / ${number(data.count)} 次调用已上报总用量。`:'';
   status.textContent=data.items.length?'':'暂无流水。使用 AI 配将、咨询、战报解析、装备识别或测试 AI 配置后，将在这里显示。';
   $('usagePager').hidden=pages.length===1&&!data.hasMore;$('usagePage').textContent=`第 ${pages.length} 页`;
  }catch(e){if(seq===usageId)status.textContent='流水读取失败：'+e.message}
  finally{if(seq===usageId){$('usageRefresh').disabled=false;$('usagePrev').disabled=cursors.length===1;$('usageNext').disabled=!nextCursor}}
 }
 $('usageRefresh').onclick=()=>loadUsage();
 $('usagePrev').onclick=()=>loadUsage(cursors.slice(0,-1));
 $('usageNext').onclick=()=>loadUsage([...cursors,nextCursor]);
 $('jumpUsage').onclick=()=>$('usagePanel').scrollIntoView({block:'start'});
 async function api(route,body){
  const res=await fetch('/api/'+route,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,account:playerName})}:{});
  const data=await res.json().catch(()=>null);
  if(!res.ok||!data)throw Error(data?.message||`请求失败（HTTP ${res.status}），请刷新页面后重试。`);return data;
 }
 const mailStatus=$('mailStatus');
 let mailRevision=0,savedMailKey=false,clearMailKey=false;
 const ports={SSL:465,STARTTLS:587};
 let savedConnection='',customPort=false;
 function connection(){
  const transport=$('mailMode').value;
  return {host:$('mailHost').value.trim().toLowerCase(),port:$('mailPort').value?+$('mailPort').value:ports[transport],transport,smtpUser:$('mailLogin').value.trim()};
 }
 function fillConnection({host='smtp.resend.com',port=465,transport='SSL',smtpUser='resend'}={}){
  $('mailHost').value=host;$('mailPort').value=port;$('mailMode').value=transport;$('mailLogin').value=smtpUser;
  customPort=port!==ports[transport];
 }
 function connectionChanged(){return savedMailKey&&JSON.stringify(connection())!==savedConnection}
 function updateMailHint(){
  const changed=connectionChanged();
  $('smtpChangeHint').hidden=!changed||!!mailEye.draft();
  $('resendKey').placeholder=changed?'请重新输入密码或 API Key':savedMailKey?'已设置，留空保留':'密码、授权码或 API Key';
 }
 $('mailPort').oninput=()=>{customPort=!!$('mailPort').value};
 $('mailMode').onchange=()=>{
  if(!customPort||!$('mailPort').value){$('mailPort').value=ports[$('mailMode').value];customPort=false}
  updateMailHint();
 };
 $('mailPort').onblur=()=>{if(!$('mailPort').value)$('mailPort').value=ports[$('mailMode').value]};
 $('smtpConnection').oninput=()=>mailEye.hide();
 function mailHints(data){
  mailEye.hide();
  savedConnection=JSON.stringify(connection());
  savedMailKey=data.hasResendKey;clearMailKey=false;
  $('resendKey').value='';updateMailHint();
  $('clearMailRow').hidden=!savedMailKey&&!$('resendSender').value;
  $('mailState').textContent=data.mailEnabled?'已启用':'未启用';
  mailRevision++;mailStatus.textContent='';
 }
 function mailDraft(){
  return {...connection(),resendSender:$('resendSender').value.trim(),resendKey:mailEye.draft(),clearResendKey:clearMailKey};
 }
 $('resendFields').oninput=()=>{
  const draft=mailDraft();mailRevision++;mailStatus.textContent='';updateMailHint();
  $('mailState').textContent=draft.host&&draft.port&&draft.smtpUser&&draft.resendSender&&(draft.resendKey||savedMailKey)?'待保存':'未启用 · 待保存';
  if(!draft.resendSender&&savedMailKey)$('mailState').textContent='保存后停用并清除密钥';
 };
 $('clearMail').onclick=()=>{
  mailEye.hide();
  clearMailKey=true;savedMailKey=false;fillConnection();
  $('resendKey').value=$('resendSender').value='';$('resendFields').oninput();
  $('mailState').textContent='保存后停用并清除密钥';
 };
 $('testRecipient').oninput=()=>{mailRevision++;mailStatus.textContent=''};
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
 function keyVisibility(button,field,note,endpoint,hasSaved){
  let requestId=0,timer,showingSaved=false;
  const title=button.title;
  function visible(on){
   requestId++;clearTimeout(timer);
   button.setAttribute('aria-pressed',String(on));
   button.title=on?title.replace('查看完整','隐藏'):title;button.setAttribute('aria-label',button.title);
   button.querySelector('.eyeSlash').setAttribute('visibility',on?'visible':'hidden');
   if(!on&&showingSaved){field.value='';showingSaved=false}
   field.type=on?'text':'password';note.textContent=on?'30 秒后自动隐藏':'';
   if(on)timer=setTimeout(hide,30000);
  }
  function hide(){visible(false)}
  button.onclick=async()=>{
   if(field.type==='text'){hide();return}
   visible(true);
   if(field.value||!hasSaved())return;
   const seq=requestId;note.textContent='读取中…';
   try{
    const result=await api(endpoint,{});
    if(seq!==requestId||box.hidden||document.hidden)return;
    if(!result.key){hide();note.textContent='尚未保存 API Key。';return}
    showingSaved=true;field.value=result.key;field.scrollLeft=0;note.textContent='30 秒后自动隐藏';
   }catch(e){if(seq===requestId){hide();note.textContent=e.message}}
  };
  field.addEventListener('input',()=>{
   showingSaved=false;requestId++;
   if(!field.value)hide();else if(field.type==='text')note.textContent='30 秒后自动隐藏';
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)hide()});
  window.addEventListener('pagehide',hide);
  return {hide,draft:()=>showingSaved?'':field.value};
 }
 const mailEye=keyVisibility($('toggleResendKey'),$('resendKey'),$('resendKeyNote'),'reveal-resend-key',()=>savedMailKey&&!connectionChanged());
 const aiEye=keyVisibility($('toggleAiKey'),$('aiKey'),$('keyNote'),'reveal-ai-key',()=>hasSavedKey);
 $('clearKey').addEventListener('change',aiEye.hide);
 $('aiEndpoint').addEventListener('input',aiEye.hide);
 function draft(){return {endpoint:$('aiEndpoint').value.trim(),model:$('aiModel').value.trim(),reasoningEffort:$('aiEffort').value,key:aiEye.draft().trim(),clear:$('clearKey').checked}}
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
  if(!box.hidden&&!$('settingsForm').hidden){window.scrollTo(0,0);return}
  const seq=++viewId;
  hideDrill();if(editing)originalEdit();
  $('mine').hidden=$('roster').hidden=$('library').hidden=true;
  for(const key of ['heroTab','tacticTab','itemTab','mineTab'])$(key).ariaPressed='false';
  menu.ariaPressed='true';box.hidden=false;window.scrollTo(0,0);
  history.replaceState(null,'',location.pathname+location.search+'#settings');
  $('settingsLoad').textContent='正在读取系统设置…';
  try{
   const s=await api('settings');if(seq!==viewId)return;
   $('adminList').value=s.admins.join('\n');
   savedRoute=route(s.ai.endpoint);hasSavedKey=s.ai.hasKey;
   $('aiEffort').value=s.ai.reasoningEffort||'';
   $('aiEnabled').checked=s.ai.enabled;$('aiEndpoint').value=s.ai.endpoint;$('aiModel').value=s.ai.model;paths();aiEye.hide();
   $('aiKey').value='';$('clearKey').checked=false;keyHint(s.ai.keyPreview);
   fillConnection(s);$('resendSender').value=s.resendSender||'';$('testRecipient').value=playerName;
   mailHints(s);msg.textContent='';$('settingsLoad').textContent='';
   $('settingsForm').hidden=$('usersPanel').hidden=$('usagePanel').hidden=$('settingsLinks').hidden=false;
   await Promise.all([loadUsers(),loadUsage()]);
  }catch(e){if(seq===viewId)$('settingsLoad').textContent='设置读取失败：'+e.message+' 请点击「系统设置」重试。'}
 };
 function keyHint(preview){
  $('aiKey').dataset.hint=preview?`${preview}（留空保留）`:'填写服务商密钥（无鉴权的本地服务可留空）';
  updateProviderNote();
 }
 for(const id of ['aiEndpoint','aiKey','clearKey'])$(id).addEventListener('input',updateProviderNote);
 window.hideSettingsPage=()=>{
  if(location.hash==='#settings')history.replaceState(null,'',location.pathname+location.search);
  if(box.hidden)return;
  viewId++;usageId++;mailRevision++;menu.ariaPressed='false';
  box.hidden=$('settingsForm').hidden=$('usersPanel').hidden=$('usagePanel').hidden=$('settingsLinks').hidden=true;
  usersId++;usersQuery='';usersPage=1;$('usersQuery').value='';$('usersRows').replaceChildren();$('usersCount').textContent='';
  $('usageRows').replaceChildren();$('usageTotals').replaceChildren();$('usageCoverage').textContent='';$('usageTable').hidden=$('usagePager').hidden=true;
  resetModels();aiEye.hide();mailEye.hide();$('resendKey').value='';$('testRecipient').value='';$('aiKey').value='';keyHint('');
 };
 $('testAI').onclick=async()=>{
  if(!$('aiEndpoint').reportValidity()||!$('aiModel').reportValidity())return;
  const seq=revision;$('testAI').disabled=true;msg.textContent='正在测试当前 Responses 配置…';
  const page=viewId;
  try{const result=await api('test-ai',draft());if(seq===revision)msg.textContent=result.message}catch(e){if(seq===revision)msg.textContent=e.message}
  finally{$('testAI').disabled=false;if(page===viewId){if(seq!==revision)msg.textContent='配置已更改，请重新测试。';loadUsage()}}
 };
 $('settingsForm').onsubmit=async e=>{
  const page=viewId;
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
   const data=await api('settings',{admins,ai,...mailDraft()});
   if(!data.isAdmin){location.reload();return}
   if(page!==viewId)return;
   savedRoute=route(ai.endpoint);hasSavedKey=!!data.keyPreview;
   $('aiKey').value='';$('clearKey').checked=false;aiEye.hide();keyHint(data.keyPreview);
   mailHints(data);msg.textContent=data.message+(data.mailEnabled?'邮件发送已启用。':'邮件发送未启用。');
   loadUsers(usersPage,usersQuery);
  }catch(err){if(page===viewId)msg.textContent='保存失败：'+err.message}
  finally{$('saveSettings').disabled=false}
 };
 $('mailTestForm').onsubmit=e=>{e.preventDefault();$('testMail').click()};
 $('testMail').onclick=async()=>{
  const button=$('testMail'),recipient=$('testRecipient'),seq=++mailRevision;
  mailStatus.style.color='#a33020';
  if(!recipient.value.trim()||!recipient.checkValidity()){mailStatus.textContent='请输入有效的测试收件邮箱。';recipient.focus();return}
  if(!$('resendSender').value.trim()||!$('resendSender').checkValidity()){mailStatus.textContent='请输入有效的发件邮箱。';$('resendSender').focus();return}
  const cfg=mailDraft();
  if(!cfg.host||!cfg.smtpUser||!cfg.port||!$('mailPort').checkValidity()){mailStatus.textContent='请检查 SMTP 服务器、端口和登录用户名。';return}
  if((!savedMailKey||connectionChanged())&&!cfg.resendKey.trim()){mailStatus.textContent='请填写 SMTP 密码、授权码或 API Key。';$('resendKey').focus();return}
  button.disabled=true;button.textContent='发送中…';mailStatus.style.color='';mailStatus.textContent='正在向 '+recipient.value+' 发送测试邮件…';
  try{
   const result=await api('test-mail',{...cfg,testRecipient:recipient.value.trim()});
   if(seq===mailRevision){mailStatus.style.color='#22633c';mailStatus.textContent=result.message}
  }catch(e){if(seq===mailRevision){mailStatus.style.color='#a33020';mailStatus.textContent='测试失败：'+(e instanceof TypeError?'无法连接本地服务，请检查服务是否运行。':e.message)}}
  finally{button.disabled=false;button.textContent='发送测试邮件'}
 };
})();
