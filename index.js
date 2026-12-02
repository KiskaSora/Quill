import {MODES,PROFILES,profileOf,settingsOf,chatKey,buildRequest,cleanResult} from './core.js';
const KEY='sora_quill', PROFILE='sora_quill_profile';
const ctx=()=>globalThis.SillyTavern?.getContext?.();
const composer=()=>document.getElementById('send_textarea');
let ui,session,busy=false;
const icons={polish:'fa-wand-magic-sparkles',expand:'fa-align-left',romance:'fa-heart',correct:'fa-spell-check',dialogue:'fa-comment',ideas:'fa-lightbulb',character:'fa-masks-theater'};
function options(){return settingsOf({length:ui.length.value,pov:ui.pov.value,style:ui.style.checked,context:ui.context.value,instruction:ui.instruction.value});}
function profile(){return profileOf({enabled:ui.enabled.checked,preset:ui.preset.value,notes:ui.notes.value});}
function status(s,error=false){ui.status.textContent=s;ui.status.classList.toggle('sq-error',error);}
function valid(s){const c=ctx();return Boolean(c&&s&&session===s&&chatKey(c)===s.key&&c.chat===s.chat);}
function saveOptions(){const c=ctx();if(c?.extensionSettings){c.extensionSettings[KEY]=options();c.saveSettingsDebounced?.();}}
function updateProfileLabel(){
 const p=profile(), active=p.enabled&&(p.preset!=='none'||p.notes.trim());
 ui.profileLabel.textContent=active?(p.preset==='none'?'Свой характер':PROFILES[p.preset][0]):'Не задан';
}
function controls(){
 for(const b of ui.modes.querySelectorAll('button'))b.disabled=busy||(b.dataset.mode!=='ideas'&&!ui.draft.value.trim())||(b.dataset.mode==='character'&&(!profile().enabled||(profile().preset==='none'&&!profile().notes.trim())));
 ui.retry.disabled=busy||!session?.mode;ui.insert.disabled=busy||!ui.result.value.trim();
 ui.draft.readOnly=busy;ui.result.readOnly=busy;
 for(const el of [ui.length,ui.pov,ui.style,ui.context,ui.instruction,ui.enabled,ui.preset,ui.notes,ui.saveProfile])el.disabled=busy;
 ui.dialog.setAttribute('aria-busy',String(busy));updateProfileLabel();
}
async function saveProfile(){
 const s=session,c=ctx();if(busy||!valid(s)){status('Чат изменился. Открой перо заново.',true);return;}
 if(!c.chatMetadata||typeof c.saveMetadata!=='function'){status('Эта версия SillyTavern не поддерживает сохранение профиля чата.',true);return;}
 const p=profile(), metadata=c.chatMetadata, old=metadata[PROFILE];metadata[PROFILE]=p;
 try{await c.saveMetadata();if(valid(s))status('Характер сохранён только для этой истории.');}
 catch(e){if(metadata[PROFILE]===p){if(old===undefined)delete metadata[PROFILE];else metadata[PROFILE]=old;}if(valid(s))status('Не удалось сохранить профиль: '+(e?.message||'ошибка'),true);}
}
function close(){if(!ui||ui.overlay.hidden)return;ui.overlay.hidden=true;session=null;ui.draft.value='';ui.result.value='';document.getElementById('sq-launch')?.focus({preventScroll:true});}
function open(){
 const c=ctx(),input=composer();if(!c||!input||!Array.isArray(c.chat)||(!c.chatId&&c.characterId==null&&c.groupId==null)){globalThis.toastr?.warning?.('Открой чат.');return;}
 if(!ui)createPanel();if(!ui.overlay.hidden)return;
 session={key:chatKey(c),chat:c.chat,original:input.value,mode:null};
 const s=settingsOf(c.extensionSettings?.[KEY]),p=profileOf(c.chatMetadata?.[PROFILE]);
 ui.length.value=s.length;ui.pov.value=s.pov;ui.style.checked=s.style;ui.context.value=String(s.context);ui.instruction.value=s.instruction;
 ui.enabled.checked=p.enabled;ui.preset.value=p.preset;ui.notes.value=p.notes;ui.profileBox.open=false;ui.settings.open=false;
 ui.draft.value=input.value;ui.result.value='';ui.overlay.hidden=false;status(busy?'Предыдущий запрос ещё выполняется.':'Выбери действие. Черновик останется в чате до вставки.');controls();ui.close.focus({preventScroll:true});
}
function tavernBusy(){return Boolean(document.querySelector('#mes_stop:not([hidden])')?.getClientRects().length||ctx()?.isGenerating===true);}
async function generate(mode,retry=false){
 if(busy||!session)return;const s=session,c=ctx();
 if(!valid(s)){status('Чат изменился. Открой перо заново.',true);return;}
 if(tavernBusy()){status('Сейчас Таверна генерирует ответ.',true);return;}
 if(typeof c.generateRaw!=='function'){status('Нет generateRaw. Обнови SillyTavern.',true);return;}
 let request;try{request=buildRequest(c,{mode,draft:ui.draft.value,options:options(),profile:profile(),previous:retry?ui.result.value:''});}catch(e){status(e.message,true);return;}
 busy=true;s.mode=mode;controls();status('Пишу… Один запрос к активной модели.');
 try{const result=cleanResult(await c.generateRaw(request));if(!valid(s)){if(session===s)status('Чат изменился. Ответ отброшен.',true);return;}ui.result.value=result;status('Готово. Можно редактировать или вставить.');}
 catch(e){if(session===s)status('Ошибка API: '+(e?.message||'неизвестная ошибка')+'. Черновик сохранён.',true);}
 finally{busy=false;if(session&&session!==s)status('Предыдущий запрос завершён.');if(session)controls();}
}
function insert(){
 if(busy||!session||!ui.result.value.trim())return;
 if(!valid(session)){status('Чат изменился. Вставка отменена.',true);return;}
 const input=composer();if(!input){status('Поле ввода не найдено.',true);return;}
 if(input.value!==session.original&&!globalThis.confirm('Основное поле изменилось. Заменить его?'))return;
 input.value=ui.result.value;input.dispatchEvent(new Event('input',{bubbles:true}));close();input.focus();
}
function createPanel(){
 const overlay=document.createElement('div');overlay.id='sq-overlay';overlay.hidden=true;
 overlay.innerHTML='<section class="sq-dialog" role="dialog" aria-modal="true" aria-labelledby="sq-title"><header class="sq-head"><div><i class="fa-solid fa-feather-pointed"></i> <strong id="sq-title">Sora’s Quill</strong><small>Твоё маленькое перо</small></div><button type="button" id="sq-close" aria-label="Закрыть">✕</button></header>'+
 '<div class="sq-body"><details id="sq-profileBox" class="sq-settings sq-profile"><summary><i class="fa-solid fa-masks-theater"></i> Характер в этой истории <small id="sq-profileLabel"></small></summary><label class="sq-check"><input type="checkbox" id="sq-enabled"> Учитывать характер</label><label>Темперамент<select id="sq-preset"></select></label><label>Особенности отыгрыша<textarea id="sq-notes" rows="3" maxlength="1800" placeholder="Как она говорит, чего избегает, как проявляет чувства, как ведёт себя с этим персонажем…"></textarea></label><button type="button" id="sq-saveProfile">Сохранить для этой истории</button><small>Не меняет персону и ответы бота. Несохранённые правки действуют только в этом окне.</small></details>'+
 '<label for="sq-draft">Твой черновик</label><textarea id="sq-draft" rows="3" maxlength="12000" placeholder="Что делает или говорит твоя героиня?"></textarea><div id="sq-modes" class="sq-modes"></div>'+
 '<div class="sq-options"><label>Длина<select id="sq-length"><option value="short">Коротко</option><option value="medium">Средне</option><option value="long">Подробно</option></select></label><label>Лицо<select id="sq-pov"><option value="auto">Как у меня</option><option value="first">Первое</option><option value="third">Третье</option></select></label></div>'+
 '<details class="sq-settings" id="sq-settings"><summary>Дополнительные настройки</summary><label class="sq-check"><input type="checkbox" id="sq-style"> Подражать моим последним постам</label><label>Контекст<select id="sq-context"><option value="6">6 сообщений</option><option value="12">12 сообщений</option><option value="20">20 сообщений</option></select></label><label>Пожелания к стилю<textarea id="sq-instruction" rows="2" maxlength="1000"></textarea></label><small>Контекст и профиль передаются активному API только при ручном запросе.</small></details>'+
 '<label for="sq-result">Результат <small>можно редактировать</small></label><textarea id="sq-result" rows="5" placeholder="Здесь появится твой пост…"></textarea><div id="sq-status" role="status" aria-live="polite"></div></div><footer class="sq-footer"><button type="button" id="sq-retry">Другой вариант</button><button type="button" id="sq-insert" class="sq-primary">Вставить</button></footer></section>';
 document.body.append(overlay);
 ui={overlay,dialog:overlay.querySelector('.sq-dialog')};
 for(const id of ['close','draft','modes','length','pov','style','context','instruction','result','status','retry','insert','profileBox','profileLabel','enabled','preset','notes','saveProfile','settings'])ui[id]=overlay.querySelector('#sq-'+id);
 for(const [value,[label]] of Object.entries(PROFILES)){const opt=document.createElement('option');opt.value=value;opt.textContent=label;ui.preset.append(opt);}
 for(const [mode,[label]] of Object.entries(MODES)){const b=document.createElement('button');b.type='button';b.dataset.mode=mode;const i=document.createElement('i');i.className='fa-solid '+icons[mode];i.setAttribute('aria-hidden','true');b.append(i,document.createTextNode(label));b.addEventListener('click',()=>generate(mode));ui.modes.append(b);}
 ui.close.addEventListener('click',close);overlay.addEventListener('click',e=>{if(e.target===overlay)close();});
 overlay.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}if(e.key==='Tab'){const a=[...ui.dialog.querySelectorAll('button,textarea,select,input,summary')].filter(x=>!x.disabled&&x.getClientRects().length);if(a.length&&e.shiftKey&&document.activeElement===a[0]){e.preventDefault();a.at(-1).focus();}else if(a.length&&!e.shiftKey&&document.activeElement===a.at(-1)){e.preventDefault();a[0].focus();}}});
 ui.retry.addEventListener('click',()=>generate(session?.mode,true));ui.insert.addEventListener('click',insert);ui.saveProfile.addEventListener('click',saveProfile);
 for(const el of [ui.draft,ui.result,ui.notes])el.addEventListener('input',controls);
 for(const el of [ui.enabled,ui.preset])el.addEventListener('change',controls);
 for(const el of [ui.length,ui.pov,ui.style,ui.context,ui.instruction])el.addEventListener('change',saveOptions);
}
function init(){
 if(document.getElementById('sq-launch'))return;
 const input=composer(),left=document.getElementById('leftSendForm');if(!input)return;
 const b=document.createElement('button');b.type='button';b.id='sq-launch';b.title='Sora’s Quill';b.setAttribute('aria-label',b.title);const i=document.createElement('i');i.className='fa-solid fa-feather-pointed';i.setAttribute('aria-hidden','true');b.append(i);b.addEventListener('click',open);
 if(left)left.append(b);else input.parentElement.insertBefore(b,input);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
