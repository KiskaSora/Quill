import {MODES,PROFILES,WORLDS,worldOf,worldRules,botWorldPrompt,OOC_RULES,OOC_PLACES,directorOf,directorPrompt,directorSets,profileOf,settingsOf,chatKey,buildRequest,cleanResult} from './core.js';
const KEY='sora_quill', PROFILE='sora_quill_profile', WORLD='sora_quill_world', WORLD_PROMPT='sora_quill_world_prompt', DIRECTOR='sora_quill_director', DIRECTOR_PROMPT='sora_quill_director_prompt', SETS='sora_quill_director_sets';
const ctx=()=>globalThis.SillyTavern?.getContext?.();
const composer=()=>document.getElementById('send_textarea');
let ui,session,busy=false,saving=false,profiles=[],catalogBusy=false,catalogAbort=null,catalogKey='',catalog=[];
const icons={polish:'fa-wand-magic-sparkles',expand:'fa-align-left',romance:'fa-heart',correct:'fa-spell-check',dialogue:'fa-comment',ideas:'fa-lightbulb',character:'fa-masks-theater'};
function options(){return settingsOf({length:ui.length.value,pov:ui.pov.value,style:ui.style.checked,context:ui.context.value,instruction:ui.instruction.value});}
function profile(){return profileOf({enabled:ui.enabled.checked,preset:ui.preset.value,notes:ui.notes.value});}
function world(){return worldOf({enabled:ui.worldEnabled.checked,preset:ui.worldPreset.value,year:ui.worldYear.value,notes:ui.worldNotes.value,applyBot:ui.worldBot.checked});}
function syncWorldPrompt(){const c=ctx();if(typeof c?.setExtensionPrompt!=='function')return;const rules=c.chatId?botWorldPrompt(c.chatMetadata?.[WORLD]):'';c.setExtensionPrompt(WORLD_PROMPT,rules,1,2,false,0);c.setExtensionPrompt(DIRECTOR_PROMPT,c.chatId?directorPrompt(c.chatMetadata?.[DIRECTOR]):'',1,2,false,0);}
function director(){return directorOf({enabled:ui.oocEnabled.checked,place:ui.oocPlace.value,rules:[...ui.oocRules.querySelectorAll('input:checked')].map(x=>x.value),custom:ui.oocCustom.value});}
function fillDirector(d){d=directorOf(d);ui.oocEnabled.checked=d.enabled;ui.oocPlace.value=d.place;for(const x of ui.oocRules.querySelectorAll('input'))x.checked=d.rules.includes(x.value);ui.oocCustom.value=d.custom;}
function dirtyDirector(){return Boolean(session&&JSON.stringify(director())!==session.savedDirector);}
function updateDirector(){const d=director(),dirty=dirtyDirector(),p=directorPrompt(d);ui.oocCount.textContent=d.rules.length+' правил'+(d.place!=='none'?' + культура':'')+' · '+p.length+' симв.';ui.oocPreview.textContent=p||'Нет активных OOC.';ui.oocState.textContent=saving?'Сохранение…':dirty?'Не сохранено':session?.savedDirectorExists?'✓ Сохранено для этой истории':'Не настроено';ui.oocState.classList.toggle('sq-saved',!dirty&&Boolean(session?.savedDirectorExists)&&!saving);ui.saveOoc.disabled=busy||saving||(!dirty&&Boolean(session?.savedDirectorExists));for(const el of ui.oocRules.querySelectorAll('input'))el.disabled=busy||saving;}
async function saveDirector(){const c=ctx(),ss=session;if(busy||saving||!valid(ss)||!c.chatMetadata||typeof c.saveMetadata!=='function'){status('Чат недоступен или занят.',true);return;}const d=director(),metadata=c.chatMetadata,old=metadata[DIRECTOR];metadata[DIRECTOR]=d;saving=true;controls();try{await c.saveMetadata();if(valid(ss)){ss.savedDirector=JSON.stringify(d);ss.savedDirectorExists=true;syncWorldPrompt();status('✓ OOC сохранён для этой истории.');globalThis.toastr?.success?.('OOC Quill сохранён');setView('main');}}catch(e){if(metadata[DIRECTOR]===d){if(old===undefined)delete metadata[DIRECTOR];else metadata[DIRECTOR]=old;}syncWorldPrompt();if(valid(ss))status('Ошибка сохранения OOC: '+(e?.message||'ошибка'),true);}finally{saving=false;if(session)controls();}}
function loadDirectorSets(){const list=directorSets(ctx()?.extensionSettings?.[SETS]);ui.oocSets.replaceChildren();option(ui.oocSets,'','Мои наборы…');for(let i=0;i<list.length;i++)option(ui.oocSets,String(i),list[i].name);ui.oocDelete.disabled=busy||saving||!ui.oocSets.value;}
function saveDirectorSet(){const c=ctx();if(busy||saving||!valid(session)||!c?.extensionSettings)return;const name=globalThis.prompt('Название набора (до 40 символов):','')?.trim().slice(0,40);if(!name)return;const list=directorSets(c.extensionSettings[SETS]),i=list.findIndex(x=>x.name===name);if(i>=0&&!globalThis.confirm('Заменить набор «'+name+'»?'))return;if(i<0&&list.length>=30){status('Максимум 30 наборов.',true);return;}const entry={name,value:director()};if(i>=0)list[i]=entry;else list.push(entry);c.extensionSettings[SETS]=list;c.saveSettingsDebounced?.();loadDirectorSets();status('✓ Набор сохранён. Для применения в чате нажми «Сохранить OOC».');}
function deleteDirectorSet(){const c=ctx(),list=directorSets(c?.extensionSettings?.[SETS]),i=Number(ui.oocSets.value);if(busy||saving||!valid(session)||!ui.oocSets.value||!list[i]||!globalThis.confirm('Удалить набор «'+list[i].name+'»?'))return;list.splice(i,1);c.extensionSettings[SETS]=list;c.saveSettingsDebounced?.();loadDirectorSets();status('Набор удалён. Настройки чата не изменены.');}

function dirtyWorld(){return Boolean(session&&JSON.stringify(world())!==session.savedWorld);}
function updateWorldLabel(){const w=world(),dirty=dirtyWorld();ui.worldLabel.textContent=worldRules(w)?(w.year.trim()||WORLDS[w.preset][0]):'Мир не задан';ui.worldState.textContent=saving?'Сохранение…':dirty?'Есть несохранённые изменения':session?.savedWorldExists?'✓ Мир сохранён для этой истории':'Мир пока не сохранён';ui.worldState.classList.toggle('sq-saved',!dirty&&Boolean(session?.savedWorldExists)&&!saving);ui.saveWorld.disabled=busy||saving||(!dirty&&Boolean(session?.savedWorldExists));}
async function saveWorld(){const c=ctx(),ss=session;if(busy||saving||!valid(ss)||!c.chatMetadata||typeof c.saveMetadata!=='function'){status('Не удалось сохранить мир: чат недоступен или занят.',true);return;}const w=world(),metadata=c.chatMetadata,old=metadata[WORLD];metadata[WORLD]=w;saving=true;controls();try{await c.saveMetadata();if(valid(ss)){ss.savedWorld=JSON.stringify(w);ss.savedWorldExists=true;syncWorldPrompt();status('✓ Мир сохранён для этой истории.');globalThis.toastr?.success?.('Мир Quill сохранён');setView('main');}}catch(e){if(metadata[WORLD]===w){if(old===undefined)delete metadata[WORLD];else metadata[WORLD]=old;}syncWorldPrompt();if(valid(ss))status('Ошибка сохранения мира: '+(e?.message||'ошибка'),true);}finally{saving=false;if(session)controls();}}
function status(s,error=false){ui.status.textContent=s;ui.status.classList.toggle('sq-error',error);}
function valid(s){const c=ctx();return Boolean(c&&s&&session===s&&chatKey(c)===s.key&&c.chat===s.chat);}
function numberOrNull(v,min,max){if(String(v).trim()==='')return null;const n=Number(v);return Number.isFinite(n)&&n>=min&&n<=max?n:null;}
function generationSettings(){return {temperature:numberOrNull(ui.temperature.value,0,2),topP:numberOrNull(ui.topP.value,0.01,1),maxTokens:(v=>v===null?null:Math.floor(v))(numberOrNull(ui.maxTokens.value,64,8192))};}
function overrides(model,settings){const o={};if(model)o.model=model;if(settings.temperature!==null)o.temperature=settings.temperature;if(settings.topP!==null)o.top_p=settings.topP;return o;}
function saveOptions(){const c=ctx();if(c?.extensionSettings){c.extensionSettings[KEY]={...options(),connection:ui.connection.value,model:ui.connection.value?ui.model.value.trim():'',generation:generationSettings()};c.saveSettingsDebounced?.();}updateConnectionLabel();}
function setView(name){for(const v of ['main','personality','worldPage','oocPage','connection'])(v==='connection'?ui.connectionPage:ui[v]).hidden=v!==name;for(const b of ui.nav.querySelectorAll('button')){b.classList.toggle('sq-active',b.dataset.view===name);b.setAttribute('aria-selected',String(b.dataset.view===name));}ui.footer.hidden=name!=='main';ui.body.scrollTop=0;}
function option(select,value,label){const o=document.createElement('option');o.value=value;o.textContent=label;select.append(o);}
function loadConnections(saved={}){
 profiles=[];const c=ctx();try{profiles=c?.ConnectionManagerRequestService?.getSupportedProfiles?.()||[];}catch{}
 ui.connection.replaceChildren();option(ui.connection,'','Текущая модель чата');
 for(const p of profiles)option(ui.connection,String(p.id),p.name||p.model||p.id);
 if(saved.connection&&!profiles.some(p=>String(p.id)===saved.connection))option(ui.connection,saved.connection,'Профиль недоступен');
 ui.connection.value=saved.connection||'';ui.model.value=saved.model||'';const g=saved.generation||{};ui.temperature.value=g.temperature??'';ui.topP.value=g.topP??'';ui.maxTokens.value=g.maxTokens??'';refreshModels();
}
function selectedProfile(){return profiles.find(x=>String(x.id)===ui.connection.value);}
function refreshModels(){
 const p=selectedProfile(), key=p?String(p.id):'';
 if(key!==catalogKey){catalogAbort?.abort();catalogAbort=null;catalogBusy=false;catalog=[];catalogKey=key;}
 ui.model.disabled=busy||!p;ui.model.placeholder=p?.model||'Модель из профиля';
 const ids=new Set(p?profiles.filter(x=>x.api===p.api&&x['api-url']===p['api-url']&&x.proxy===p.proxy).map(x=>x.model).filter(Boolean):[]);
 for(const id of catalog)ids.add(id);
 ui.modelList.replaceChildren();ui.modelSelect.replaceChildren();option(ui.modelSelect,'','Выбрать модель…');
 for(const id of [...ids].sort((a,b)=>a.localeCompare(b))){option(ui.modelList,id,id);option(ui.modelSelect,id,id);}
 ui.modelSelect.value=ids.has(ui.model.value)?ui.model.value:'';
 ui.connectionInfo.textContent=!ui.connection.value?'Используется активная модель без переопределений. Выбери профиль для отдельной настройки.':!p?'Профиль недоступен. Выбери другой.':('Базовая модель: '+(p.model||'по умолчанию'));
 ui.catalogStatus.textContent=catalogBusy?'Загружаю каталог…':catalog.length?'Доступно моделей: '+catalog.length:'Загрузи список или введи ID вручную.';
 updateConnectionLabel();controls();
}
const CATALOG_SOURCES=new Set(['custom','openrouter','openai','makersuite','mistralai','cohere','chutes','electronhub','nanogpt','deepseek','xai','aimlapi','groq','moonshot','fireworks','siliconflow','minimax','pollinations']);
async function fetchCatalog(){
 const c=ctx(),p=selectedProfile();if(!p||catalogBusy||busy||saving)return;
 const svc=c?.ConnectionManagerRequestService, key=String(p.id), activeSession=session;
 let mapping;try{mapping=c?.CONNECT_API_MAP?.[p.api]||svc?.validateProfile?.(p);}catch{ui.catalogStatus.textContent='Тип API не распознан. Введи ID вручную.';return;}
 if(mapping?.selected!=='openai'||!CATALOG_SOURCES.has(mapping.source)){ui.catalogStatus.textContent='Этот API не поддерживает безопасную загрузку каталога через Quill. Введи ID вручную.';return;}
 const controller=new AbortController();catalogAbort=controller;catalogBusy=true;refreshModels();
 try{
  const preset=p.preset?c.getPresetManager?.('openai')?.getCompletionPresetByName?.(p.preset):null;
  const data={chat_completion_source:mapping.source,secret_id:p['secret-id']};
  if(mapping.source==='custom'){data.custom_url=p['api-url']||preset?.custom_url;if(!data.custom_url)throw Error('В профиле не указан URL API.');const h=preset?.custom_include_headers;if(h)data.custom_include_headers=c.substituteParams?.(h)??h;}
  if(['siliconflow','minimax','pollinations'].includes(mapping.source)){const field=mapping.source+'_endpoint';data[field]=p['api-url']||preset?.[field];}
  if(p.proxy&&p.proxy!=='None'){
   const {proxies}=await import('../../../openai.js');const proxy=proxies?.find(x=>x.name===p.proxy);
   if(!proxy)throw Error('Прокси профиля не найден.');if(proxy.url){data.reverse_proxy=proxy.url;data.proxy_password=proxy.password;}
  }
  if(controller.signal.aborted)return;
  const response=await fetch('/api/backends/chat-completions/status',{method:'POST',headers:c.getRequestHeaders(),body:JSON.stringify(data),signal:controller.signal,cache:'no-store'});
  if(!response.ok)throw Error('HTTP '+response.status);
  const json=await response.json();
  if(json.error||!Array.isArray(json.data))throw Error('Провайдер не вернул каталог.');
  if(session!==activeSession||catalogKey!==key||catalogAbort!==controller)return;
  catalog=[...new Set(json.data.map(x=>typeof x==='string'?x:x?.id).filter(x=>typeof x==='string'&&x.length>0&&x.length<=300))].slice(0,5000);
  if(!catalog.length)throw Error('Каталог пуст.');
 }catch(e){if(!controller.signal.aborted&&session===activeSession&&catalogAbort===controller){ui.catalogStatus.textContent='Не удалось загрузить: '+(e?.message||'ошибка');return;}}
 finally{if(catalogAbort===controller){catalogBusy=false;catalogAbort=null;if(session===activeSession){const previous=ui.catalogStatus.textContent;refreshModels();if(previous.startsWith('Не удалось'))ui.catalogStatus.textContent=previous;}}}
}
function updateConnectionLabel(){const p=profiles.find(x=>String(x.id)===ui.connection.value);ui.connectionLabel.textContent=ui.connection.value?(ui.model.value.trim()||p?.model||p?.name||'Недоступен'):'Текущая модель';}
async function requestModel(c,request,connection,model,settings){
 if(!connection){if(typeof c.generateRaw!=='function')throw Error('Нет generateRaw. Обнови SillyTavern.');return c.generateRaw(request);}
 const svc=c.ConnectionManagerRequestService;
 if(!svc?.sendRequest||!svc?.constructPrompt)throw Error('Профили подключения недоступны. Обнови SillyTavern или включи Connection Profiles.');
 if(!svc.getSupportedProfiles().some(p=>String(p.id)===connection))throw Error('Выбранный профиль недоступен. Выбери другой в разделе «Модель».');
 const messages=[{role:'system',content:request.systemPrompt},{role:'user',content:request.prompt}];
 const prompt=svc.constructPrompt(messages,connection);
 const response=await svc.sendRequest(connection,prompt,settings.maxTokens??request.responseLength,{stream:false,extractData:true},overrides(model,settings));
 return typeof response==='string'?response:response?.content;
}
function updateProfileLabel(){
 const p=profile(), active=p.enabled&&(p.preset!=='none'||p.notes.trim());
 ui.profileLabel.textContent=active?(p.preset==='none'?'Свой характер':PROFILES[p.preset][0]):'Не задан';
 const dirty=JSON.stringify(p)!==session?.savedProfile;ui.profileState.textContent=saving?'Сохранение…':dirty?'Есть несохранённые изменения':session?.savedProfileExists?'✓ Сохранено для этой истории':'Профиль пока не сохранён';ui.profileState.classList.toggle('sq-saved',!dirty&&Boolean(session?.savedProfileExists)&&!saving);ui.saveProfile.disabled=busy||saving||(!dirty&&Boolean(session?.savedProfileExists));
}
function controls(){
 const p=profile(), m=ui.mode.value;
 ui.generate.disabled=busy||saving||(m!=='ideas'&&!ui.draft.value.trim())||(m==='character'&&(!p.enabled||(p.preset==='none'&&!p.notes.trim())));
 ui.retry.disabled=busy||saving||!session?.mode;ui.insert.disabled=busy||saving||!ui.result.value.trim();
 ui.draft.readOnly=busy;ui.result.readOnly=busy;
 for(const el of [ui.mode,ui.length,ui.pov,ui.style,ui.context,ui.instruction,ui.enabled,ui.preset,ui.notes,ui.connection,ui.worldEnabled,ui.worldPreset,ui.worldYear,ui.worldNotes,ui.worldBot,ui.oocEnabled,ui.oocPlace,ui.oocCustom,ui.oocSets,ui.oocNew])el.disabled=busy||saving;
 const noProfile=!selectedProfile();ui.model.disabled=busy||saving||noProfile;for(const el of [ui.modelSelect,ui.temperature,ui.topP,ui.maxTokens,ui.resetGeneration])el.disabled=busy||saving||noProfile;ui.fetchCatalog.disabled=busy||saving||noProfile||catalogBusy;
 ui.dialog.setAttribute('aria-busy',String(busy||saving));updateProfileLabel();updateWorldLabel();updateDirector();ui.oocDelete.disabled=busy||saving||!ui.oocSets.value;
}
async function saveProfile(){
 const s=session,c=ctx();if(busy||saving||!valid(s)){status('Чат изменился или занят. Открой перо заново.',true);return;}
 if(!c.chatMetadata||typeof c.saveMetadata!=='function'){status('Эта версия SillyTavern не поддерживает сохранение профиля чата.',true);return;}
 const p=profile(), metadata=c.chatMetadata, old=metadata[PROFILE];metadata[PROFILE]=p;saving=true;controls();
 try{await c.saveMetadata();if(valid(s)){s.savedProfile=JSON.stringify(p);s.savedProfileExists=true;status('✓ Характер сохранён для этой истории.');globalThis.toastr?.success?.('Характер Quill сохранён');setView('main');}}
 catch(e){if(metadata[PROFILE]===p){if(old===undefined)delete metadata[PROFILE];else metadata[PROFILE]=old;}if(valid(s))status('Не удалось сохранить профиль: '+(e?.message||'ошибка'),true);}
 finally{saving=false;if(session)controls();}
}
function close(){if(!ui||ui.overlay.hidden||saving)return;if(session&&(JSON.stringify(profile())!==session.savedProfile||dirtyWorld()||dirtyDirector())&&!globalThis.confirm('Есть несохранённые изменения характера, мира или OOC. Закрыть без сохранения?'))return;catalogAbort?.abort();catalogAbort=null;catalogBusy=false;ui.overlay.hidden=true;session=null;ui.draft.value='';ui.result.value='';document.getElementById('sq-launch')?.focus({preventScroll:true});}
function open(){
 const c=ctx(),input=composer();if(!c||!input||!Array.isArray(c.chat)||(!c.chatId&&c.characterId==null&&c.groupId==null)){globalThis.toastr?.warning?.('Открой чат.');return;}
 if(!ui)createPanel();if(!ui.overlay.hidden)return;
 session={key:chatKey(c),chat:c.chat,original:input.value,mode:null};
 const stored=c.extensionSettings?.[KEY]||{},s=settingsOf(stored),p=profileOf(c.chatMetadata?.[PROFILE]);session.savedProfile=JSON.stringify(p);session.savedProfileExists=Boolean(c.chatMetadata?.[PROFILE]);const w=worldOf(c.chatMetadata?.[WORLD]);session.savedWorld=JSON.stringify(w);session.savedWorldExists=Boolean(c.chatMetadata?.[WORLD]);ui.worldEnabled.checked=w.enabled;ui.worldPreset.value=w.preset;ui.worldYear.value=w.year;ui.worldNotes.value=w.notes;ui.worldBot.checked=w.applyBot;const d=directorOf(c.chatMetadata?.[DIRECTOR]);session.savedDirector=JSON.stringify(d);session.savedDirectorExists=Boolean(c.chatMetadata?.[DIRECTOR]);fillDirector(d);loadDirectorSets();ui.oocDetails.open=false;ui.oocSetDetails.open=false;loadConnections(stored);
 ui.length.value=s.length;ui.pov.value=s.pov;ui.style.checked=s.style;ui.context.value=String(s.context);ui.instruction.value=s.instruction;
 ui.enabled.checked=p.enabled;ui.preset.value=p.preset;ui.notes.value=p.notes;ui.mode.value='polish';ui.settings.open=false;ui.generation.open=false;
 ui.draft.value=input.value;ui.result.value='';ui.resultBox.hidden=true;ui.overlay.hidden=false;setView('main');status(busy?'Предыдущий запрос ещё выполняется.':'Выбери действие. Черновик останется в чате до вставки.');controls();ui.close.focus({preventScroll:true});
}
function tavernBusy(){return Boolean(document.querySelector('#mes_stop:not([hidden])')?.getClientRects().length||ctx()?.isGenerating===true);}
async function generate(mode,retry=false){
 if(busy||saving||!session)return;const s=session,c=ctx();
 if(!valid(s)){status('Чат изменился. Открой перо заново.',true);return;}
 if(tavernBusy()){status('Сейчас Таверна генерирует ответ.',true);return;}
 let request;try{request=buildRequest(c,{mode,draft:ui.draft.value,options:options(),profile:profile(),world:world(),previous:retry?ui.result.value:''});}catch(e){status(e.message,true);return;}
 const connection=ui.connection.value,model=ui.model.value.trim(),settings=generationSettings();busy=true;s.mode=mode;controls();status('Пишу… Один запрос к выбранной модели.');
 try{const result=cleanResult(await requestModel(c,request,connection,model,settings));if(!valid(s)){if(session===s)status('Чат изменился. Ответ отброшен.',true);return;}ui.result.value=result;ui.resultBox.hidden=false;setView('main');status('Готово. Можно редактировать или вставить.');}
 catch(e){if(session===s)status('Ошибка API: '+(e?.message||'неизвестная ошибка')+'. Черновик сохранён.',true);}
 finally{busy=false;if(session&&session!==s)status('Предыдущий запрос завершён.');if(session)controls();}
}
function insert(){
 if(busy||saving||!session||!ui.result.value.trim())return;if((JSON.stringify(profile())!==session.savedProfile||dirtyWorld()||dirtyDirector())&&!globalThis.confirm('Характер, мир или OOC не сохранены. Вставить пост без сохранения настроек?'))return;
 if(!valid(session)){status('Чат изменился. Вставка отменена.',true);return;}
 const input=composer();if(!input){status('Поле ввода не найдено.',true);return;}
 if(input.value!==session.original&&!globalThis.confirm('Основное поле изменилось. Заменить его?'))return;
 input.value=ui.result.value;input.dispatchEvent(new Event('input',{bubbles:true}));session.savedProfile=JSON.stringify(profile());session.savedWorld=JSON.stringify(world());session.savedDirector=JSON.stringify(director());close();input.focus();
}
function createPanel(){
 const overlay=document.createElement('div');overlay.id='sq-overlay';overlay.hidden=true;
 overlay.innerHTML='<section class="sq-dialog" role="dialog" aria-modal="true" aria-labelledby="sq-title"><header class="sq-head"><strong id="sq-title"><i class="fa-solid fa-feather-pointed"></i> Quill</strong><button type="button" id="sq-close" aria-label="Закрыть">✕</button></header>'+
 '<nav id="sq-nav" aria-label="Разделы"><button type="button" data-view="main"><i class="fa-solid fa-feather"></i> Пост</button><button type="button" data-view="personality"><i class="fa-solid fa-masks-theater"></i> Характер</button><button type="button" data-view="worldPage"><i class="fa-solid fa-globe"></i> Мир</button><button type="button" data-view="oocPage"><i class="fa-solid fa-clapperboard"></i> OOC</button><button type="button" data-view="connection"><i class="fa-solid fa-plug"></i> Модель</button></nav>'+
 '<div class="sq-body" id="sq-body"><div id="sq-main" class="sq-page"><div class="sq-summary"><span><i class="fa-solid fa-masks-theater"></i> <span id="sq-profileLabel"></span></span><span><i class="fa-solid fa-globe"></i> <span id="sq-worldLabel"></span></span><span><i class="fa-solid fa-plug"></i> <span id="sq-connectionLabel"></span></span></div><textarea id="sq-draft" rows="3" maxlength="12000" aria-label="Черновик" placeholder="Твой черновик…"></textarea><div class="sq-options"><label>Действие<select id="sq-mode"></select></label><label>Длина<select id="sq-length"><option value="short">Коротко</option><option value="medium">Средне</option><option value="long">Подробно</option></select></label></div><button type="button" id="sq-generate" class="sq-primary"><i class="fa-solid fa-wand-magic-sparkles"></i> Написать</button><div id="sq-resultBox" hidden><label for="sq-result">Результат · можно править</label><textarea id="sq-result" rows="4" placeholder="Твой пост…"></textarea></div></div>'+
 '<div id="sq-personality" class="sq-page" hidden><label class="sq-check"><input type="checkbox" id="sq-enabled"> Учитывать характер</label><label>Темперамент<select id="sq-preset"></select></label><label>Особенности отыгрыша<textarea id="sq-notes" rows="4" maxlength="1800" placeholder="Как говорит, проявляет чувства, ведёт себя с этим персонажем…"></textarea></label><div id="sq-profileState" role="status"></div><button type="button" id="sq-saveProfile" class="sq-primary">Сохранить для этой истории</button><small>Характер относится только к этому чату.</small></div>'+
 '<div id="sq-worldPage" class="sq-page" hidden><label class="sq-check"><input type="checkbox" id="sq-worldEnabled"> Учитывать мир</label><label>Эпоха / сеттинг<select id="sq-worldPreset"></select></label><label>Год, страна или королевство<input type="text" id="sq-worldYear" maxlength="80" placeholder="Например: 1890, вымышленное королевство"></label><label>Правила мира<textarea id="sq-worldNotes" rows="4" maxlength="2200" placeholder="Этикет, титулы, магия, технологии, одежда, стиль речи…"></textarea></label><label class="sq-check"><input type="checkbox" id="sq-worldBot"> Учитывать и в обычных ответах бота</label><small>Без галочки — только посты Quill. С галочкой — короткая инструкция мира в контексте бота после сохранения.</small><div id="sq-worldState" role="status"></div><button type="button" id="sq-saveWorld" class="sq-primary">Сохранить мир</button></div>'+
 '<div id="sq-oocPage" class="sq-page" hidden><label class="sq-check"><input type="checkbox" id="sq-oocEnabled"> Учитывать OOC в ответах бота</label><label>Культура<select id="sq-oocPlace"></select></label><div id="sq-oocRules" class="sq-ooc-grid"></div><label>Свой OOC<textarea id="sq-oocCustom" rows="2" maxlength="400" placeholder="Короткое пожелание к боту…"></textarea></label><small id="sq-oocCount"></small><details id="sq-oocDetails" class="sq-settings"><summary>Текст инструкций</summary><div id="sq-oocPreview"></div></details><details id="sq-oocSetDetails" class="sq-settings"><summary>Мои наборы</summary><div class="sq-options"><select id="sq-oocSets" aria-label="Мои наборы"></select><button type="button" id="sq-oocNew">Запомнить</button></div><button type="button" id="sq-oocDelete">Удалить набор</button></details><div id="sq-oocState" role="status"></div><button type="button" id="sq-saveOoc" class="sq-primary">Сохранить OOC</button></div>'+
 '<div id="sq-connection" class="sq-page" hidden><label>Профиль подключения<select id="sq-connectionSelect"></select></label><div class="sq-model-row"><label>Модель<select id="sq-modelSelect"></select></label><button type="button" id="sq-fetchCatalog" title="Загрузить каталог моделей"><i class="fa-solid fa-rotate"></i> Список</button></div><small id="sq-catalogStatus" role="status"></small><label>ID модели (можно изменить вручную)<input id="sq-model" type="text" list="sq-modelList" maxlength="300" autocomplete="off" placeholder="Модель из профиля"><datalist id="sq-modelList"></datalist></label><small id="sq-connectionInfo"></small><details id="sq-generation" class="sq-settings"><summary>Параметры генерации</summary><div class="sq-options"><label>Температура<input type="number" id="sq-temperature" min="0" max="2" step="0.05" placeholder="Из профиля"></label><label>Top P<input type="number" id="sq-topP" min="0.01" max="1" step="0.05" placeholder="Из профиля"></label></div><label>Лимит ответа (токены)<input type="number" id="sq-maxTokens" min="64" max="8192" step="1" placeholder="По длине поста"></label><button type="button" id="sq-resetGeneration">Сбросить параметры</button><small>Пустое поле = настройки профиля; лимит по длине поста. Поддержка параметров зависит от модели.</small></details><small>Quill сохраняет настройки отдельно. Основной чат не переключается.</small><details id="sq-settings" class="sq-settings"><summary>Стиль и контекст</summary><label>Лицо<select id="sq-pov"><option value="auto">Как у меня</option><option value="first">Первое</option><option value="third">Третье</option></select></label><label class="sq-check"><input type="checkbox" id="sq-style"> Подражать моим постам</label><label>Контекст<select id="sq-context"><option value="6">6 сообщений</option><option value="12">12 сообщений</option><option value="20">20 сообщений</option></select></label><label>Пожелания<textarea id="sq-instruction" rows="2" maxlength="1000"></textarea></label></details></div></div>'+
 '<div id="sq-status" role="status" aria-live="polite"></div><footer id="sq-footer" class="sq-footer"><button type="button" id="sq-retry">Другой вариант</button><button type="button" id="sq-insert" class="sq-primary">Вставить</button></footer></section>';
 document.body.append(overlay);
 ui={overlay,dialog:overlay.querySelector('.sq-dialog')};
 for(const id of ['close','draft','mode','generate','length','pov','style','context','instruction','result','resultBox','status','retry','insert','profileLabel','profileState','enabled','preset','notes','saveProfile','settings','nav','body','main','personality','connection','connectionLabel','connectionInfo','model','modelList','modelSelect','fetchCatalog','catalogStatus','temperature','topP','maxTokens','resetGeneration','generation','footer','worldPage','worldEnabled','worldPreset','worldYear','worldNotes','worldBot','worldState','worldLabel','saveWorld','oocPage','oocEnabled','oocPlace','oocRules','oocCustom','oocCount','oocDetails','oocPreview','oocSetDetails','oocSets','oocNew','oocDelete','oocState','saveOoc'])ui[id]=overlay.querySelector('#sq-'+id);
 ui.connectionPage=ui.connection;ui.connection=overlay.querySelector('#sq-connectionSelect');
 for(const [value,[label]] of Object.entries(PROFILES)){const opt=document.createElement('option');opt.value=value;opt.textContent=label;ui.preset.append(opt);}
 for(const [value,[label,period]] of Object.entries(WORLDS))option(ui.worldPreset,value,label+(period?' · '+period:''));
 for(const [value,[label]] of Object.entries(OOC_PLACES))option(ui.oocPlace,value,label);
 for(const [value,[label,rule]] of Object.entries(OOC_RULES)){const l=document.createElement('label'),x=document.createElement('input');l.className='sq-check';l.title=rule;x.type='checkbox';x.value=value;l.append(x,document.createTextNode(label));ui.oocRules.append(l);}
 ui.saveOoc.addEventListener('click',saveDirector);ui.oocNew.addEventListener('click',saveDirectorSet);ui.oocDelete.addEventListener('click',deleteDirectorSet);ui.oocSets.addEventListener('change',()=>{if(ui.oocSets.value){const entry=directorSets(ctx()?.extensionSettings?.[SETS])[Number(ui.oocSets.value)];if(entry)fillDirector(entry.value);}controls();});for(const el of [ui.oocEnabled,ui.oocPlace,ui.oocRules])el.addEventListener('change',controls);ui.oocCustom.addEventListener('input',controls);
 ui.saveWorld.addEventListener('click',saveWorld);for(const el of [ui.worldYear,ui.worldNotes])el.addEventListener('input',controls);for(const el of [ui.worldEnabled,ui.worldPreset,ui.worldBot])el.addEventListener('change',controls);
 for(const [mode,[label]] of Object.entries(MODES))option(ui.mode,mode,label);
 ui.nav.addEventListener('click',e=>{const b=e.target.closest('button[data-view]');if(b)setView(b.dataset.view);});ui.mode.addEventListener('change',controls);ui.generate.addEventListener('click',()=>generate(ui.mode.value));
 ui.connection.addEventListener('change',()=>{ui.model.value='';refreshModels();saveOptions();});ui.model.addEventListener('change',()=>{ui.modelSelect.value=ui.model.value;saveOptions();});ui.modelSelect.addEventListener('change',()=>{if(ui.modelSelect.value){ui.model.value=ui.modelSelect.value;saveOptions();}});ui.fetchCatalog.addEventListener('click',fetchCatalog);for(const el of [ui.temperature,ui.topP,ui.maxTokens])el.addEventListener('change',()=>{if(el.value&&!el.checkValidity()){el.reportValidity();el.value='';}saveOptions();});ui.resetGeneration.addEventListener('click',()=>{ui.temperature.value=ui.topP.value=ui.maxTokens.value='';saveOptions();status('Параметры сброшены.');});
 ui.close.addEventListener('click',close);overlay.addEventListener('click',e=>{if(e.target===overlay)close();});
 overlay.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}if(e.key==='Tab'){const a=[...ui.dialog.querySelectorAll('button,textarea,select,input,summary')].filter(x=>!x.disabled&&x.getClientRects().length);if(a.length&&e.shiftKey&&document.activeElement===a[0]){e.preventDefault();a.at(-1).focus();}else if(a.length&&!e.shiftKey&&document.activeElement===a.at(-1)){e.preventDefault();a[0].focus();}}});
 ui.retry.addEventListener('click',()=>generate(session?.mode,true));ui.insert.addEventListener('click',insert);ui.saveProfile.addEventListener('click',saveProfile);
 for(const el of [ui.draft,ui.result,ui.notes])el.addEventListener('input',controls);
 for(const el of [ui.enabled,ui.preset])el.addEventListener('change',controls);
 for(const el of [ui.length,ui.pov,ui.style,ui.context,ui.instruction])el.addEventListener('change',saveOptions);
}
function init(){
 if(document.getElementById('sq-launch'))return;
 const c=ctx();syncWorldPrompt();for(const key of ['CHAT_CHANGED','GENERATION_AFTER_COMMANDS']){const event=c?.eventTypes?.[key];if(event)c.eventSource?.on?.(event,syncWorldPrompt);}
 const input=composer(),left=document.getElementById('leftSendForm');if(!input)return;
 const b=document.createElement('button');b.type='button';b.id='sq-launch';b.title='Sora’s Quill';b.setAttribute('aria-label',b.title);const i=document.createElement('i');i.className='fa-solid fa-feather-pointed';i.setAttribute('aria-hidden','true');b.append(i);b.addEventListener('click',open);
 if(left)left.append(b);else input.parentElement.insertBefore(b,input);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
