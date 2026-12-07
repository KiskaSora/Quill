import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildRequest,profileOf,chatKey,MODES,cleanResult} from '../core.js';
const c={chatId:'a',name1:'Сора',name2:'Акира',chat:[{name:'Сора',is_user:true,mes:'Привет'},{name:'Акира',mes:'Ответ<infoblock>SECRET</infoblock>'}]};
const req=(mode,profile)=>buildRequest(c,{mode,draft:'Привет',options:{},profile});
test('all modes',()=>{for(const m of Object.keys(MODES))assert.ok(req(m,{}).prompt)});
test('profile notes included',()=>{const r=req('polish',{preset:'melancholy',notes:'Тихая'});assert.equal(JSON.parse(r.prompt).roleplayProfile.customNotes,'Тихая');assert.match(r.systemPrompt,/USER persona only/)});
test('different profiles',()=>{assert.notEqual(JSON.parse(req('ideas',{preset:'sunny'}).prompt).roleplayProfile.temperament,JSON.parse(req('ideas',{preset:'melancholy'}).prompt).roleplayProfile.temperament);assert.notEqual(chatKey(c),chatKey({...c,chatId:'b'}))});
test('correction does not receive profile',()=>{assert.equal(JSON.parse(req('correct',{preset:'sunny',notes:'Secret'}).prompt).roleplayProfile,null)});
test('disabled and malformed profiles',()=>{assert.equal(JSON.parse(req('polish',{enabled:false,preset:'sunny'}).prompt).roleplayProfile,null);assert.equal(profileOf({preset:'unknown'}).preset,'none')});
test('empty input and service blocks',()=>{assert.throws(()=>buildRequest(c,{mode:'polish',draft:'',options:{}}));assert.doesNotThrow(()=>buildRequest(c,{mode:'ideas',draft:'',options:{}}));assert.ok(!req('ideas',{}).prompt.includes('SECRET'));assert.equal(cleanResult('<think>x</think>Привет'),'Привет')});

import {worldOf,worldRules,botWorldPrompt} from '../core.js';
test('world profiles and custom year',()=>{assert.match(worldRules({preset:'lateVictorian',year:'1890',notes:'Magic exists'}),/1890/);assert.match(worldRules({preset:'lateVictorian',notes:'Magic exists'}),/Magic exists/);assert.equal(worldOf({preset:'bad'}).preset,'none');});
test('world separate from corrections and opt-in bot',()=>{const w={preset:'regency',applyBot:true};const r=mode=>JSON.parse(buildRequest(c,{mode,draft:'Привет',options:{},profile:{},world:w}).prompt);assert.ok(r('polish').settingRules);assert.equal(r('correct').settingRules,null);assert.ok(botWorldPrompt(w));assert.equal(botWorldPrompt({...w,applyBot:false}),'');assert.equal(botWorldPrompt({...w,enabled:false}),'');});

import {directorOf,directorPrompt,directorSets,OOC_RULES} from '../core.js';
test('short director prompt, opt-out and normalization',()=>{assert.equal(directorPrompt({}), '');assert.equal(directorPrompt({enabled:false,place:'japan'}),'');assert.match(directorPrompt({place:'japan'}),/Russian or Soviet/);assert.equal(directorOf({rules:['plot','plot','bad']}).rules.length,1);assert.equal(directorOf({custom:'x'.repeat(500)}).custom.length,400);assert.ok(directorPrompt({place:'japan',rules:Object.keys(OOC_RULES)}).length<1600);assert.equal(directorSets([{name:'Japan',value:{place:'japan'}}])[0].value.place,'japan');});
