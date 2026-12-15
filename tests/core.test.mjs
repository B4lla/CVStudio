import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newCv,newSection,newEntry,duplicateCv,parseDate,validUrl,reorder,sortedEntries} from '../src/core/model.ts';
import {project,expectedText,exportedVisibleDocument} from '../src/core/projection.ts';
import {AI_COPY_LIMIT,formatAiContext,professionalContext} from '../src/core/ai-context.ts';
import {kinds,catalog} from '../src/core/catalog.ts';
function fixture(){const cv=newCv('Private filename');cv.personal.fullName='María García';cv.personal.headline='Data Engineer';cv.personal.email='maria@example.com';cv.personal.address='Private street';cv.personal.links=[{id:crypto.randomUUID(),label:'Portfolio',url:'https://example.com',visible:true},{id:crypto.randomUUID(),label:'Secret',url:'https://secret.test',visible:false}];cv.photo={dataUrl:'data:image/jpeg;base64,AAAA',visible:true};const s=newSection('experience',0);const e=newEntry('experience',0);e.fields={position:'Ingeniera',company:'Empresa A',dates:{start:{year:2024},current:true},achievements:['Aumentó rendimiento 20%']};const hidden=newEntry('experience',1);hidden.fields={company:'Hidden company'};hidden.visibility.enabled=false;s.entries=[e,hidden];cv.sections=[s];return cv;}
test('new CV model has fixed template versions and unique IDs',()=>{const a=newCv(),b=newCv();assert.notEqual(a.id,b.id);assert.equal(a.schemaVersion,1);assert.equal(a.templates.ats,'ats-v1');});
test('all 17 section kinds can create typed entries',()=>{assert.equal(kinds.length,17);for(const k of kinds){assert.equal(newEntry(k,0).kind,k);assert.ok(catalog[k].fields.length);assert.equal(newSection(k,0).visibility.enabled,k!=='reference');}});
test('partial dates preserve precision and reject invalid dates',()=>{assert.deepEqual(parseDate('2024'),{year:2024});assert.deepEqual(parseDate('2024-02'),{year:2024,month:2});assert.equal(parseDate('2023-02-29'),undefined);assert.equal(parseDate('2024-02-29').day,29);assert.equal(parseDate('2024-13'),undefined);assert.equal(parseDate('2024-2'),undefined);});
test('only HTTP(S) links without credentials',()=>{assert.ok(validUrl('https://example.com'));for(const s of ['javascript:alert(1)','file:///tmp/x','https://a:b@example.com','abc'])assert.equal(validUrl(s),false);});
test('duplicate is independent and resets identifiers',()=>{const a=fixture(),b=duplicateCv(a);assert.notEqual(a.id,b.id);assert.notEqual(a.sections[0].id,b.sections[0].id);assert.notEqual(a.sections[0].entries[0].id,b.sections[0].entries[0].id);b.personal.fullName='Changed';assert.equal(a.personal.fullName,'María García');assert.equal(b.revision,0);});
test('reorder updates sequential orders without mutating input',()=>{const a=[{order:0,id:'a'},{order:1,id:'b'}];assert.deepEqual(reorder(a,1,0),[{order:0,id:'b'},{order:1,id:'a'}]);assert.equal(a[0].id,'a');});
test('chronological order and manual override',()=>{const s=newSection('education',0);const a=newEntry('education',0),b=newEntry('education',1);a.fields.dates={start:{year:2020},current:false};b.fields.dates={start:{year:2024},current:false};s.entries=[a,b];assert.equal(sortedEntries(s)[0].id,b.id);s.manualOrder=true;assert.equal(sortedEntries(s)[0].id,a.id);});
test('visual and ATS share content, ATS excludes photo and sensitive fields',()=>{const cv=fixture(),v=project(cv,'visual'),a=project(cv,'ats');assert.deepEqual(v.sections,a.sections);assert.ok(v.photo);assert.equal(a.photo,undefined);assert.ok(expectedText(v).includes('Private street'));assert.ok(!expectedText(a).includes('Private street'));assert.ok(!JSON.stringify(v).includes('Hidden company'));assert.ok(!JSON.stringify(a).includes('secret.test'));});
test('reference requires consent and visibility',()=>{const cv=fixture();const s=newSection('reference',1);s.visibility.enabled=true;const e=newEntry('reference',0);e.fields={title:'Ref',contact:'Secret contact'};s.entries=[e];cv.sections.push(s);assert.ok(!JSON.stringify(project(cv,'visual')).includes('Secret contact'));e.fields.permission=true;assert.ok(JSON.stringify(project(cv,'visual')).includes('Secret contact'));});
test('AI context includes visible professional text and excludes contact, references and private metadata',()=>{
 const cv=fixture();
 cv.summary='Hidden profile';
 cv.summaryVisibility={enabled:true,ats:false};
 const experience=cv.sections[0].entries[0];
 experience.fields.url='https://portfolio.example.test';
 experience.fieldVisibility={company:{enabled:true,ats:false}};
 const reference=newEntry('reference',0);
 reference.fields={title:'Reference sentinel',contact:'Reference phone',permission:true};
 cv.sections.push({...newSection('reference',1),visibility:{enabled:true},entries:[reference]});
 const {context}=professionalContext(cv);
 const payload=JSON.stringify(context);
 assert.match(payload,/Aumentó rendimiento 20%/);
 for(const forbidden of [cv.id,cv.displayName,cv.personal.fullName,cv.personal.email,cv.personal.address,'AAAA','Hidden profile','Hidden company','Empresa A','portfolio.example.test','Reference sentinel','Reference phone']){
  assert.ok(!payload.includes(forbidden),`Unexpected field in context: ${forbidden}`);
 }
});
test('AI context bounds the snapshot and copies at most 2400 Unicode characters',()=>{
 const cv=fixture();
 cv.summary='😀'.repeat(12001);
 const {context,clipped}=professionalContext(cv);
 assert.equal(clipped,true);
 assert.equal(Array.from(context.sections[0].text).length,12000);
 const {copy,full}=formatAiContext(context);
 assert.ok(full.length>AI_COPY_LIMIT);
 assert.equal(copy.size,AI_COPY_LIMIT);
 assert.equal(Array.from(copy.text).length,AI_COPY_LIMIT);
 assert.ok(copy.text.endsWith('😀'));
});
test('portable data drops hidden content and original internal IDs',()=>{const cv=fixture();const d=exportedVisibleDocument(cv);const serialized=JSON.stringify(d);assert.ok(!serialized.includes('Hidden company'));assert.ok(!serialized.includes('secret.test'));assert.ok(!serialized.includes('Private filename'));assert.notEqual(d.id,cv.id);assert.equal(d.sections[0].entries.length,1);assert.equal(d.photo.dataUrl,cv.photo.dataUrl);cv.photo.visible=false;assert.equal(exportedVisibleDocument(cv).photo,undefined);});
test('custom heading is localized for ATS and editable for visual',()=>{const cv=fixture();cv.locale='en-GB';const s=newSection('custom',1);s.titleOverride='My heading';s.atsCategory='project';const e=newEntry('custom',0);e.fields.title='My project';s.entries=[e];cv.sections.push(s);assert.equal(project(cv,'visual').sections[1].title,'My heading');assert.equal(project(cv,'ats').sections[1].title,'Projects');});

import {rangeIssue,copySection,copyEntry,recoverDraft,sameContent,sha256,projectEnvelope,unpackProject} from '../src/core/workflows.ts';
test('range checks partial precision without assuming a specific day',()=>{assert.equal(rangeIssue({start:{year:2024,month:12},end:{year:2024},current:false}),undefined);assert.ok(rangeIssue({start:{year:2025},end:{year:2024},current:false}));assert.ok(rangeIssue({current:true,end:{year:2024}}));});
test('content equality ignores storage revision and time but not actual edits',()=>{const cv=fixture();assert.ok(sameContent(cv,{...cv,revision:3,updatedAt:'later'}));assert.ok(!sameContent(cv,{...cv,summary:'changed'}));});
test('copied sections and entries have fresh IDs and independent data',()=>{const source=fixture();const target=newCv();const copied=copySection(target,source.sections[0]);assert.notEqual(copied.sections[0].id,source.sections[0].id);assert.notEqual(copied.sections[0].entries[0].id,source.sections[0].entries[0].id);const next=copyEntry(copied,copied.sections[0],source.sections[0].entries[0]);assert.equal(next.sections[0].entries.length,3);assert.equal(copied.sections[0].entries.length,2);});
test('draft restores on same revision or creates a new copy on conflict',()=>{const cv=fixture();const saved={...cv,revision:3};const draft={...saved,summary:'draft'};assert.equal(recoverDraft(draft,saved).document.id,cv.id);const conflict=recoverDraft(draft,{...saved,revision:4});assert.notEqual(conflict.document.id,cv.id);assert.equal(conflict.document.summary,'draft');assert.equal(conflict.document.revision,0);});
test('portable project preserves hidden content; unknown formats rejected',()=>{const cv=fixture();const env=projectEnvelope(cv);assert.equal(env.scope,'full-project');assert.deepEqual(unpackProject(env),cv);assert.throws(()=>unpackProject({...env,schemaVersion:9}));assert.throws(()=>unpackProject(null));});
test('known SHA-256 vector',async()=>{assert.equal(await sha256(new TextEncoder().encode('abc')),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');});
test('manual breaks retained only for visual and remapped in portable data',()=>{const cv=fixture();cv.settings.manualBreaks=[cv.sections[0].id,cv.sections[0].entries[1].id];assert.equal(project(cv,'visual').manualBreaks.length,2);assert.equal(project(cv,'ats').manualBreaks.length,0);const exported=exportedVisibleDocument(cv);assert.deepEqual(exported.settings.manualBreaks,[exported.sections[0].id]);});

import {profileFromCv,createFromProfile,copyPersonal,copyEntryTo} from '../src/core/workflows.ts';
import {recoverKnownText} from '../src/core/recovery.ts';
import {imageDimensions,assertImageBounds} from '../src/core/image-header.ts';
test('private photo source and adjustments never enter visible PDF data or projections',()=>{const cv=fixture();cv.photo.source={dataUrl:'private-original-image',adjustments:{zoom:2,x:0,y:0,rotation:90,brightness:100,contrast:100}};assert.equal(exportedVisibleDocument(cv).photo.source,undefined);assert.ok(!JSON.stringify(project(cv,'visual')).includes('private-original-image'));assert.ok(!JSON.stringify(project(cv,'ats')).includes('private-original-image'));assert.equal(projectEnvelope(cv).document.photo.source.dataUrl,'private-original-image');});
test('profile is a private independent copy and a new CV gets another identity',()=>{const cv=fixture();const profile=profileFromCv(cv);const fresh=createFromProfile(profile);assert.notEqual(profile.id,cv.id);assert.notEqual(fresh.id,profile.id);assert.notEqual(fresh.sections[0].entries[0].id,profile.sections[0].entries[0].id);fresh.personal.fullName='Other';assert.equal(profile.personal.fullName,cv.personal.fullName);});
test('copy single item to new or compatible existing section, reject incompatible target',()=>{const source=fixture();const entry=source.sections[0].entries[0];const target=newCv();const next=copyEntryTo(target,entry);assert.equal(next.sections[0].kind,entry.kind);assert.notEqual(next.sections[0].entries[0].id,entry.id);const appended=copyEntryTo(next,entry,next.sections[0].id);assert.equal(appended.sections[0].entries.length,2);const incompatible=newSection('education',1);assert.throws(()=>copyEntryTo({...next,sections:[...next.sections,incompatible]},entry,incompatible.id));assert.equal(copyPersonal(target,source).personal.fullName,source.personal.fullName);});
const ownMeta={creator:'CV Studio',producer:'CV Studio',title:'María García'};
test('text recovery keeps uncertain blocks, hides unclassified header and references, never invents fields',()=>{const lines=['María García','Data engineer','maria@example.com','+34 600 123 456','Perfil profesional','Resumen','Experiencia laboral','Engineer','Company | 2024 – Actualidad','Referencias','Private contact'];const r=recoverKnownText(lines,ownMeta);assert.equal(r.document.locale,'es-ES');assert.equal(r.document.personal.email,'maria@example.com');assert.equal(r.document.summary,'Resumen');assert.equal(r.document.sections[0].visibility.enabled,false);assert.equal(r.document.sections[1].atsCategory,'experience');assert.equal(r.document.sections[1].entries[0].fields.description,'Engineer\nCompany | 2024 – Actualidad');assert.equal(r.document.sections[2].visibility.enabled,false);assert.ok(r.rawText.includes('Private contact'));assert.equal(r.document.photo,undefined);});
test('text recovery rejects foreign, malformed and unrecognizable documents',()=>{assert.throws(()=>recoverKnownText(['María García','Educación','Course'],{...ownMeta,creator:'Word'}));assert.throws(()=>recoverKnownText(['Other','Educación','Course'],ownMeta));assert.throws(()=>recoverKnownText(['María García','Anything'],ownMeta));});
test('English recovery and chunking preserve all text without exceeding field length',()=>{const s='a'.repeat(24000);const r=recoverKnownText(['María García','Work experience',s],ownMeta);assert.equal(r.document.locale,'en-GB');const parts=r.document.sections[0].entries.map(e=>e.fields.description);assert.equal(parts.join(''),s);assert.ok(parts.every(s=>s.length<=12000));});
test('PNG header recognizes dimensions and rejects excessive pixel allocation',()=>{const bytes=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,3,32,0,0,2,88]);const d=imageDimensions(bytes);assert.deepEqual(d,{mime:'image/png',width:800,height:600});assert.doesNotThrow(()=>assertImageBounds(d));assert.throws(()=>assertImageBounds({...d,width:10000,height:10000}));assert.throws(()=>imageDimensions(bytes.subarray(0,12)));});
test('JPEG SOF and WebP extended header dimensions are bounded before decoding',()=>{const jpeg=Uint8Array.from([255,216,255,192,0,11,8,2,88,3,32,1,1,17,0]);assert.deepEqual(imageDimensions(jpeg),{mime:'image/jpeg',width:800,height:600});const webp=new Uint8Array(30);webp.set(new TextEncoder().encode('RIFF'),0);webp.set(new TextEncoder().encode('WEBPVP8X'),8);webp[16]=10;webp[24]=0x1f;webp[25]=3;webp[27]=0x57;webp[28]=2;assert.deepEqual(imageDimensions(webp),{mime:'image/webp',width:800,height:600});});

import {bulkVisibility,moveSection,moveEntry,removeEntries,removeSection,newFamily,relatedVersion,filterLibrary} from '../src/core/organization.ts';
import {auditText,contentWarnings} from '../src/core/ats.ts';
test('field-specific visibility affects both projections and strips hidden values from portable attachment',()=>{const cv=fixture(),entry=cv.sections[0].entries[0];entry.fields.company='Confidential company';entry.fields.description='Visual only description';entry.fields.achievements=['ATS-only achievement'];entry.fieldVisibility={company:{enabled:false},description:{enabled:true,ats:false},achievements:{enabled:true,visual:false}};const visual=JSON.stringify(project(cv,'visual')),ats=JSON.stringify(project(cv,'ats')),attachment=exportedVisibleDocument(cv);assert.ok(!visual.includes('Confidential company')&&!ats.includes('Confidential company'));assert.ok(visual.includes('Visual only description')&&!ats.includes('Visual only description'));assert.ok(!visual.includes('ATS-only achievement')&&ats.includes('ATS-only achievement'));assert.ok(!JSON.stringify(attachment).includes('Confidential company')&&!JSON.stringify(attachment).includes('ATS-only achievement'));assert.equal(attachment.sections[0].entries[0].fieldVisibility.description.ats,false);assert.ok(!JSON.stringify(project(attachment,'ats')).includes('Visual only description'));});
test('hidden date is not exported and order survives sanitized portable copy',()=>{const cv=fixture(),s=cv.sections[0];s.entries[0].fieldVisibility={dates:{enabled:true,visual:false}};s.entries[0].fields.dates={start:{year:2013},current:false};const copy=exportedVisibleDocument(cv);assert.equal(copy.sections[0].entries[0].fields.dates,undefined);assert.equal(copy.sections[0].manualOrder,true);});
test('explicit related CV shares family but ordinary duplicate/profile/attachment do not',()=>{const original=newFamily(fixture());const child=relatedVersion(original,'Developer EN','en-GB','Backend');assert.equal(child.family.id,original.family.id);assert.equal(child.family.primary,false);assert.equal(child.locale,'en-GB');assert.equal(child.family.target,'Backend');assert.notEqual(child.sections[0].id,original.sections[0].id);assert.equal(duplicateCv(child).family,undefined);assert.equal(profileFromCv(child).family,undefined);assert.equal(exportedVisibleDocument(child).family,undefined);assert.throws(()=>relatedVersion(fixture(),'x','es-ES',''));});
test('bulk changes affect only selected IDs, and deletion cleans manual page breaks',()=>{const cv=fixture(),s=cv.sections[0],[a,b]=s.entries;const changed=bulkVisibility(s,[a.id],'ats',false);assert.equal(changed.entries[0].visibility.ats,false);assert.equal(changed.entries[1].visibility.ats,undefined);assert.equal(a.visibility.ats,undefined);cv.settings.manualBreaks=[s.id,a.id,b.id];const deleted=removeEntries(cv,s.id,[a.id]);assert.deepEqual(deleted.settings.manualBreaks,[s.id,b.id]);assert.deepEqual(removeSection(deleted,s.id).settings.manualBreaks,[]);});
test('drag reorder preserves IDs and sets entry ordering to manual',()=>{const cv=fixture(),s=cv.sections[0],extra=newSection('education',1);cv.sections.push(extra);const next=moveSection(cv,extra.id,s.id);assert.equal(next.sections[0].id,extra.id);assert.equal(moveSection(cv,'unknown',s.id),cv);const sorted=sortedEntries(s);const entry=moveEntry(s,sorted[0].id,sorted[1].id);assert.equal(entry.manualOrder,true);assert.equal(entry.entries[1].id,sorted[0].id);});
test('library search is accent-insensitive and supports family, language and status',()=>{const cv=newFamily(fixture()),child=relatedVersion(cv,'Engineering','en-GB','Analítica');const rows=[{document:cv,trashed:false},{document:child,trashed:false},{document:{...newCv('Analitica'),archived:true},trashed:false}];const f={mode:'active',search:'analitica',locale:'all',favorite:false,family:'',sort:'recent'};assert.deepEqual(filterLibrary(rows,f).map(r=>r.document.id),[child.id]);assert.equal(filterLibrary(rows,{...f,search:'',family:cv.family.id}).length,2);assert.equal(filterLibrary(rows,{...f,locale:'es-ES'}).length,0);assert.equal(filterLibrary(rows,{...f,mode:'archived'}).length,1);});
test('ATS audit detects order and missing blocks without inventing match score',()=>{const p=project(fixture(),'ats');const text=expectedText(p).join('\n');const ok=auditText(p,text);assert.equal(ok.passed,true);assert.equal(ok.expected,ok.matched);const partial=auditText(p,expectedText(p).slice(0,-1).join(' '));assert.equal(partial.passed,false);assert.ok(partial.missing.length);assert.ok(contentWarnings({...p,headline:'',sections:[]}).length>=2);});

import {personalForVariant,localizedDate,summaryForVariant} from '../src/core/projection.ts';
import {renderKey} from '../src/core/workflows.ts';
import {backupDue,readBackupSchedule,defaultBackupSchedule} from '../src/core/backup-schedule.ts';
import {parseUiLanguage,uiText} from '../src/core/ui-language.ts';
test('personal fields, link variants and summary are filtered in both PDFs and editable attachment',()=>{const cv=fixture();cv.personal.phone='ATS-private-phone';cv.personal.fieldVisibility={email:{enabled:false},phone:{enabled:true,visual:false},headline:{enabled:true,ats:false},address:{enabled:true,ats:true}};cv.personal.links[0].ats=false;cv.summary='ATS-only summary';cv.summaryVisibility={enabled:true,visual:false};const visual=JSON.stringify(project(cv,'visual')),ats=JSON.stringify(project(cv,'ats')),copy=exportedVisibleDocument(cv),embedded=JSON.stringify(copy);assert.ok(!visual.includes('maria@example.com')&&!ats.includes('maria@example.com')&&!embedded.includes('maria@example.com'));assert.ok(!visual.includes('ATS-private-phone')&&ats.includes('ATS-private-phone')&&!embedded.includes('ATS-private-phone'));assert.ok(visual.includes('Data Engineer')&&!ats.includes('Data Engineer'));assert.ok(!ats.includes('Private street'));assert.ok(!ats.includes('https://example.com')&&visual.includes('https://example.com'));assert.ok(!visual.includes('ATS-only summary')&&ats.includes('ATS-only summary')&&!embedded.includes('ATS-only summary'));assert.equal(copy.personal.fieldVisibility.headline.ats,false);assert.equal(copy.personal.links[0].ats,false);assert.equal(copy.personal.fullName,cv.personal.fullName);assert.equal(cv.personal.email,'maria@example.com');});
test('personal projection respects disabled rules and retains mandatory name',()=>{const cv=fixture();cv.personal.fieldVisibility={city:{enabled:false,visual:true,ats:true}};cv.personal.city='Secret city';assert.equal(personalForVariant(cv.personal,'ats').city,'');assert.equal(personalForVariant(cv.personal,'visual').city,'');assert.equal(personalForVariant(cv.personal,'visual').fullName,cv.personal.fullName);cv.summary='Private';cv.summaryVisibility={enabled:false};assert.equal(summaryForVariant(cv,'ats'),'');assert.equal(summaryForVariant(cv,'visual'),'');});
test('render key ignores storage-only revision and timestamp but includes output settings, privacy and source content',()=>{const cv=fixture();assert.equal(renderKey(cv,true),renderKey({...cv,revision:22,updatedAt:'later'},true));assert.notEqual(renderKey(cv,true),renderKey(cv,false));assert.notEqual(renderKey(cv,true),renderKey({...cv,summaryVisibility:{enabled:false}},true));assert.notEqual(renderKey(cv,true),renderKey({...cv,personal:{...cv.personal,fieldVisibility:{email:{enabled:false}}}},true));});
test('backup schedule is opt-in and handles due times and clock rollback',()=>{const now=2_000_000_000_000;assert.equal(backupDue(defaultBackupSchedule,now),false);const active={enabled:true,hours:24,lastSuccess:now};assert.equal(backupDue(active,now+86_399_999),false);assert.equal(backupDue(active,now+86_400_000),true);assert.equal(backupDue({...active,lastSuccess:0},now),true);assert.equal(backupDue(active,now-1),true);assert.deepEqual(readBackupSchedule('{"enabled":true,"hours":1,"lastSuccess":0}'),defaultBackupSchedule);assert.deepEqual(readBackupSchedule(JSON.stringify(active)),active);});
test('language selection is independent and unsupported text falls back safely',()=>{assert.equal(parseUiLanguage('en'),'en');assert.equal(parseUiLanguage('fr'),'es');assert.equal(uiText('en','Mis CV'),'My CVs');assert.equal(uiText('es','Mis CV'),'Mis CV');assert.equal(uiText('en','User-entered content'),'User-entered content');assert.equal(uiText('en','constructor'),'constructor');});
test('localized dates preserve precision and language proficiency does not leak native code',()=>{assert.equal(localizedDate({year:2024},'es-ES'),'2024');assert.equal(localizedDate({year:2024,month:12},'en-GB'),'Dec 2024');assert.ok(localizedDate({year:2024,month:12},'es-ES').includes('dic'));const cv=fixture(),s=newSection('language',1),e=newEntry('language',0);e.fields={title:'Español',level:'native'};s.entries=[e];cv.sections.push(s);assert.ok(expectedText(project(cv,'ats')).includes('Nivel: Lengua materna'));cv.locale='en-GB';assert.ok(expectedText(project(cv,'ats')).includes('Level: Native language'));});

import {sectionBreaks} from '../src/core/projection.ts';
test('visual break on first visible entry moves heading with entry',()=>{const cv=fixture();const s=cv.sections[0];cv.settings.manualBreaks=[s.entries[0].id];const p=project(cv,'visual');const br=sectionBreaks(p,p.sections[0]);assert.equal(br.beforeSection,true);assert.equal(br.beforeEntries.size,0);assert.equal(sectionBreaks(project(cv,'ats'),project(cv,'ats').sections[0]).beforeSection,false);});
test('long CV projection retains all 30 entries and long descriptions',()=>{const cv=newCv('Long','en-GB');cv.personal.fullName='María Test';const s=newSection('experience',0);s.manualOrder=true;s.entries=Array.from({length:30},(_,i)=>{const e=newEntry('experience',i);e.fields={position:`Role ${i}`,company:'Example',description:`Entry ${i}: `+'Long description with accents áéíóú. '.repeat(100)};return e;});cv.sections=[s];for(const v of ['visual','ats']){const p=project(cv,v);assert.equal(p.sections[0].blocks.length,30);assert.ok(p.sections[0].blocks[29].lines[0].text.includes('Entry 29'));assert.equal(p.sections[0].blocks[0].lines[0].text,s.entries[0].fields.description.trim());}});

import {layoutTokens,SerialRenderQueue} from '../src/core/pdf-layout.ts';
test('Europass uses an address row before labeled email and phone',()=>{
 const cv=fixture();
 const contact=project(cv,'visual','europass').contact;
 assert.equal(contact[0].icon,'location');
 assert.equal(contact.find(line=>line.icon==='email')?.label,'Correo');
 cv.locale='en-GB';
 assert.equal(project(cv,'visual','europass').contact.find(line=>line.icon==='email')?.label,'Email');
 for(const style of ['visual','ats'])assert.equal(project(cv,style).contact[0].label,undefined);
});
test('visual dates can be styled separately without changing ATS subtitle',()=>{const cv=fixture();const block=project(cv,'visual').sections[0].blocks[0];assert.equal(block.details,'Empresa A');assert.equal(block.period,'2024 – Actualidad');assert.equal(project(cv,'ats').sections[0].blocks[0].subtitle,'Empresa A | 2024 – Actualidad');});
test('fixed layout tokens respect ATS simplicity and compact visual spacing',()=>{const normal=layoutTokens({variant:'visual',density:'normal'}),compact=layoutTokens({variant:'visual',density:'compact'}),ats=layoutTokens({variant:'ats',density:'compact'});assert.equal(normal.body,compact.body);assert.ok(compact.leading<normal.leading);assert.ok(compact.entryGap<normal.entryGap);assert.equal(ats.leading,normal.leading);assert.equal(ats.accent,'#111111');assert.equal(normal.photoWidth/normal.photoHeight,440/540);});
test('render queue skips stale jobs and never overlaps',async()=>{const q=new SerialRenderQueue(),calls=[];let release;const a=q.run(async()=>{calls.push('start a');await new Promise(r=>release=r);calls.push('end a');return 'a';},()=>false);await Promise.resolve();const b=q.run(async()=>{calls.push('b');return 'b';},()=>true);const c=q.run(async()=>{calls.push('c');return 'c';},()=>false);assert.deepEqual(calls,['start a']);release();assert.equal(await a,'a');assert.equal(await b,undefined);assert.equal(await c,'c');assert.deepEqual(calls,['start a','end a','c']);});
test('a rejected render does not block the next job',async()=>{const q=new SerialRenderQueue();const bad=q.run(async()=>{throw new Error('test');},()=>false);const next=q.run(async()=>42,()=>false);await assert.rejects(bad);assert.equal(await next,42);});

import {buildEuropassXml,xmlEscape} from '../src/core/europass.ts';
test('Candidate XML separates visible data, preserves partial dates and current indicator',()=>{const cv=fixture();cv.personal.phone='600123456';cv.summary='Diseño & análisis < ETL';const {xml,warnings}=buildEuropassXml(cv);assert.match(xml,/<Candidate xmlns="http:\/\/www.europass.eu\/1.0"/);assert.match(xml,/<CandidateProfile languageCode="es">/);assert.match(xml,/<hr:FormattedDateTime>2024<\/hr:FormattedDateTime>/);assert.match(xml,/<hr:CurrentIndicator>true<\/hr:CurrentIndicator>/);assert.match(xml,/work-experience/);assert.ok(!xml.includes('Hidden company'));assert.ok(!xml.includes('secret.test'));assert.ok(!xml.includes('Private filename'));assert.ok(!xml.includes(cv.id));assert.ok(!xml.includes('CountryDialing'));assert.ok(warnings.length);assert.ok(xml.includes('&amp;amp;'));});
test('Candidate XML respects field and photo privacy and never includes original photo',()=>{const cv=fixture();cv.personal.fieldVisibility={email:{enabled:false},address:{enabled:false}};cv.sections[0].entries[0].fieldVisibility={achievements:{enabled:false}};cv.photo.visible=false;const {xml}=buildEuropassXml(cv);for(const secret of ['maria@example.com','Private street','Aumentó rendimiento','EmbeddedData'])assert.ok(!xml.includes(secret),secret);});
test('Candidate XML preserves custom blocks without guessing CEFR dimensions',()=>{const cv=fixture(),s=newSection('language',1),e=newEntry('language',0);e.fields={title:'English',level:'B2',description:'Reading and conversation'};s.entries=[e];cv.sections.push(s);const {xml}=buildEuropassXml(cv);assert.ok(xml.includes('<Others>'));assert.ok(xml.includes('English'));assert.ok(xml.includes('B2'));assert.ok(!xml.includes('CompetencyDimension'));});
test('XML escaping rejects invalid control and surrogate code points',()=>{assert.equal(xmlEscape('<&>"\''),'&lt;&amp;&gt;&quot;&apos;');assert.throws(()=>xmlEscape('\u0000'));assert.throws(()=>xmlEscape('\ud800'));assert.equal(xmlEscape('Álvaro 😀'),'Álvaro 😀');});

import {contentOrder,geometricOrder} from '../src/pdf/text-extraction.ts';
import {wrapText} from '../src/pdf/layout.ts';
test('explicit name parts preserve compound given and family names in XML',()=>{const cv=fixture();cv.personal.fullName='María José Álvarez García';cv.personal.nameParts={given:'María José',family:'Álvarez García'};const {xml}=buildEuropassXml(cv);assert.match(xml,/>María José</);assert.match(xml,/>Álvarez García</);});
test('stale name parts never leak into editable export or XML',()=>{const cv=fixture();cv.personal.nameParts={given:'PRIVATE_GIVEN',family:'PRIVATE_FAMILY'};assert.equal(exportedVisibleDocument(cv).personal.nameParts,undefined);assert.ok(!buildEuropassXml(cv).xml.includes('PRIVATE_'));});
test('recognized international phone prefix maps without inventing national prefixes',()=>{const cv=fixture();cv.personal.phone='+34 600 123 456';const {xml}=buildEuropassXml(cv);assert.match(xml,/<CountryDialing>34<\/CountryDialing>/);assert.match(xml,/<oa:DialNumber>600123456<\/oa:DialNumber>/);});
test('adjacent font runs join without fictitious spaces in either extraction order',()=>{const items=[{text:'M',x:10,y:15,width:7,height:10},{text:'aría',x:17,y:15,width:19,height:10},{text:'García',x:40,y:15,width:28,height:10}];assert.equal(contentOrder(items),'María García');assert.equal(geometricOrder(items),'María García');});
test('layout wraps text without silently cutting words or long tokens',()=>{const measure=(text,_weight,size)=>text.length*size;assert.deepEqual(wrapText('abc def ghi',75,10,'regular',measure).map(l=>l.text),['abc def','ghi']);assert.throws(()=>wrapText('a'.repeat(100),75,10,'regular',measure),/Token demasiado largo/);});

import {layoutCv,layoutMatchesProjection} from '../src/pdf/layout.ts';
const measured=(value,_weight,size)=>[...value].length*size*.48;
test('Europass aligns the opening name, portrait, rules and dates to Template 4 measurements',()=>{
 const cv=fixture();
 cv.personal.phone='+34 600 123 456';
 const entry=cv.sections[0].entries[0];
 entry.fields.dates={start:{year:2024,month:9,day:1},end:{year:2025,month:8},current:false};
 const p=project(cv,'visual','europass'),layout=layoutCv(p,measured,'europass');
 const items=layout.pages[0].items;
 const mark=items.find(item=>item.type==='brandmark');
 assert.deepEqual([mark.x,mark.y,mark.width,mark.height],[450,38,122,23.4]);
 const photo=items.find(item=>item.type==='photo');
 assert.deepEqual([photo.x,photo.y,photo.width,photo.height,photo.radius,photo.borderWidth],[38,72,96,96,48,2]);
 const name=items.find(item=>item.role==='H1');
 assert.deepEqual([name.x,name.y,name.size],[160,88,16]);
 const rule=items.find(item=>item.type==='rule');
 assert.deepEqual([rule.x,rule.width,rule.thickness],[160,412,.5]);
 const date=items.find(item=>item.text==='[ 01/09/2024 - 08/2025 ]');
 const title=items.find(item=>item.text===entry.fields.position);
 assert.equal(date.x+date.width,148);
 assert.equal(date.y,title.y);
 assert.ok(layoutMatchesProjection(p,layout,'europass'));
});
test('visual places contact, skills and languages in the left column',()=>{
 const cv=newCv('Example');cv.personal.fullName='Ana Ruiz';cv.personal.email='ana@example.test';cv.personal.workPermit='Autorizada';const skill=newSection('technicalSkill',0),entry=newEntry('technicalSkill',0);entry.fields={title:'Python',description:'Data pipelines'};skill.entries=[entry];const lang=newSection('language',1),language=newEntry('language',0);language.fields={title:'Inglés',level:'B2'};lang.entries=[language];cv.sections=[skill,lang];cv.summary='Perfil de prueba';
 const visual=project(cv,'visual'),ats=project(cv,'ats'),vl=layoutCv(visual,measured),al=layoutCv(ats,measured);
 const items=vl.pages[0].items;const name=items.find(i=>i.type==='text'&&i.role==='H1'),skillTitle=items.find(i=>i.type==='text'&&i.text==='Python');
 const contact=items.find(i=>i.type==='text'&&i.text==='ana@example.test');
 const emailIcon=items.find(i=>i.type==='contactIcon'&&i.icon==='email');
 assert.ok(emailIcon&&emailIcon.x<contact.x);
 const split=vl.pages[0].columns.split;assert.ok(name.x>split&&contact.y<skillTitle.y);
 assert.ok([contact,skillTitle,items.find(i=>i.text==='Inglés')].every(i=>i.x<split));assert.ok(items.find(i=>i.text===cv.summary).x>split);
 assert.equal(items.filter(i=>i.type==='rect').length,1);assert.ok(!al.pages.some(pg=>pg.items.some(i=>i.type==='rect'||i.type==='photo')));assert.ok(layoutMatchesProjection(visual,vl)&&layoutMatchesProjection(ats,al));
});
test('long skills sections continue across pages without losing or reordering items',()=>{
 const cv=newCv('Example');cv.personal.fullName='Ana Ruiz';cv.personal.email='ana@example.test';const skill=newSection('softSkill',0);skill.entries=Array.from({length:60},(_,i)=>{const entry=newEntry('softSkill',i);entry.fields={title:`Skill ${i}`,description:'Collaboration and coordination.'};return entry;});cv.sections=[skill];
 const p=project(cv,'visual'),layout=layoutCv(p,measured);assert.ok(layout.pages.length>1);assert.ok(layout.pages.every(pg=>{const rail=pg.items[0];return rail.type==='rect'&&rail.x===0&&rail.y===0&&rail.height===841.89&&rail.width===pg.columns.split;}));assert.ok(layout.pages.at(-1).items.some(i=>i.text==='Skill 59'));assert.ok(layoutMatchesProjection(p,layout));
});
test('manual break before first visible entry moves its section heading as well',()=>{
 const cv=newCv('Example');cv.personal.fullName='Ana Ruiz';cv.personal.email='ana@example.test';const s=newSection('education',0),e=newEntry('education',0);e.fields={qualification:'Degree'};s.entries=[e];cv.sections=[s];cv.settings.manualBreaks=[e.id];const p=project(cv,'visual'),layout=layoutCv(p,measured);assert.equal(layout.pages.length,2);assert.ok(layout.pages[1].items.some(i=>i.type==='text'&&i.role==='H2'&&i.text==='Educación'));assert.ok(layoutMatchesProjection(p,layout));
});

test('professional visual aligns short employer and dates, maintains content groups and contrast',()=>{
 const p=project(fixture(),'visual'),layout=layoutCv(p,measured),items=layout.pages[0].items;
 const employer=items.find(i=>i.type==='text'&&i.text==='Empresa A'),period=items.find(i=>i.type==='text'&&i.text==='2024 – Actualidad');
 assert.ok(employer&&period&&employer.y===period.y&&period.x>employer.x+employer.width+10);
 const rgb=hex=>[1,3,5].map(i=>{const c=parseInt(hex.slice(i,i+2),16)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});const lum=h=>rgb(h).reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 const rail=items[0];assert.ok(items.filter(i=>i.type==='text').every(i=>ratio(i.color,i.x<rail.width?rail.color:'#FFFFFF')>=4.5));assert.ok(layoutMatchesProjection(p,layout));
});
test('visual photo is circular and centered in the left column',()=>{const p=project(fixture(),'visual'),photo=layoutCv(p,measured).pages[0].items.find(i=>i.type==='photo');assert.equal(photo.x+photo.width/2,111);assert.equal(photo.width,photo.height);assert.equal(photo.radius,photo.width/2);});
test('ATS compact contact row preserves exact text groups and order',()=>{const cv=fixture();cv.personal.phone='+34 600 123 456';cv.personal.city='Madrid';const p=project(cv,'ats'),l=layoutCv(p,measured),items=l.pages[0].items;const email=items.find(i=>i.type==='text'&&i.text===cv.personal.email),phone=items.find(i=>i.type==='text'&&i.text===cv.personal.phone);assert.equal(email.y,phone.y);assert.ok(phone.x>email.x+email.width);assert.ok(layoutMatchesProjection(p,l));});
test('text recovery recognizes an exact multiline candidate name',()=>{const meta={...ownMeta,title:'María del Carmen García Fernández'};const r=recoverKnownText(['María del Carmen','García Fernández','maria@example.com','Educación','Grado'],meta);assert.equal(r.document.personal.fullName,meta.title);assert.equal(r.document.personal.email,'maria@example.com');assert.throws(()=>recoverKnownText(['María del Carmen','Otra persona','Educación','Grado'],meta));});


test('minimal visual with only an email shows a single-page contact panel',()=>{
 const cv=newCv('Minimal');cv.personal.fullName='Ana Ruiz';cv.personal.email='ana@example.test';const p=project(cv,'visual'),layout=layoutCv(p,measured);assert.equal(layout.pages.length,1);assert.ok(layout.pages[0].items.some(i=>i.type==='rect'));assert.ok(layoutMatchesProjection(p,layout));
});
test('portrait and main text use independent columns',()=>{
 const p=project(fixture(),'visual'),items=layoutCv(p,measured).pages[0].items,photo=items.find(i=>i.type==='photo');
 const photoEnd=photo.y+photo.height;
 assert.ok(items.filter(i=>i.type==='text'&&i.y>=photo.y&&i.y<photoEnd).every(i=>i.x>photo.x+photo.width));
 assert.ok(items.some(i=>i.type==='text'&&i.role==='H2'&&i.x<200&&i.y>photoEnd));
});
test('visual puts the editorial masthead and its rule inside the right column',()=>{
 const p=project(fixture(),'visual'),layout=layoutCv(p,measured),page=layout.pages[0];
 const rail=page.items[0],name=page.items.find(i=>i.role==='H1');
 assert.equal(name.family,'display');
 assert.ok(name.x>rail.width);
 const header=page.items.find(i=>i.type==='rule'&&i.x===name.x);
 assert.ok(header.y>name.y);
 assert.equal(header.x+header.width,595.28-31);
 assert.ok(layoutMatchesProjection(p,layout));
});
test('wrapped ATS bullet has a hanging indent with one logical content group',()=>{
 const cv=fixture();cv.sections[0].entries[0].fields.achievements=['Achievement with multiple words and a substantial description '.repeat(5)];const p=project(cv,'ats'),l=layoutCv(p,measured),items=l.pages.flatMap(pg=>pg.items).filter(i=>i.type==='text');const first=items.find(i=>i.text.startsWith('- Achievement'));assert.ok(first);const group=items.filter(i=>i.group===first.group);assert.ok(group.length>1);assert.ok(group.slice(1).every(i=>Math.abs(i.x-first.x-measured('- ','regular',first.size))<.001));assert.ok(layoutMatchesProjection(p,l));
});

test('all populated section types render in visual, Europass and ATS, with certification in rail and projects in main',()=>{
 const cv=newCv('All sections');cv.personal.fullName='Ana Ruiz';
 const samples={experience:{position:'RoleExample'},internship:{position:'InternExample'},education:{qualification:'DegreeExample'},certification:{title:'CertExample',institution:'IssuerExample',dates:{start:{year:2025},current:false},credentialId:'CredentialExample'},course:{title:'CourseExample'},technicalSkill:{title:'TechnicalExample'},softSkill:{title:'SoftExample'},language:{title:'LanguageExample'},project:{title:'ProjectExample',description:'ProjectDescription',technologies:['ProjectTech']},award:{title:'AwardExample'},volunteer:{organization:'VolunteerExample'},publication:{title:'PublicationExample'},event:{title:'EventExample'},affiliation:{organization:'AssociationExample'},reference:{title:'ReferenceExample',permission:true},additional:{title:'AdditionalExample'},custom:{title:'CustomExample'}};
 for(const [kind,fields] of Object.entries(samples)){const s=newSection(kind,cv.sections.length);s.visibility.enabled=true;const e=newEntry(kind,0);e.fields=fields;s.entries=[e];cv.sections.push(s);}
 for(const [variant,design] of [['visual',undefined],['visual','europass'],['ats',undefined]]){
  const p=project(cv,variant,design),l=layoutCv(p,measured,design),items=l.pages.flatMap(pg=>pg.items).filter(i=>i.type==='text'&&i.role!=='Artifact');
  assert.equal(p.sections.length,17);
  for(const fields of Object.values(samples)){const title=fields.title??fields.position??fields.qualification??fields.organization;assert.ok(items.some(i=>i.text===title),title+' missing in '+variant+' '+design);}
  assert.ok(layoutMatchesProjection(p,l,design));
  if(variant==='visual'&&!design){const split=l.pages[0].columns.split;assert.ok(items.find(i=>i.text==='CertExample').x<split);assert.ok(items.find(i=>i.text==='ProjectExample').x>split);}
  if(variant==='ats'){assert.ok(l.pages.every(pg=>!pg.columns));assert.ok(auditText(p,items.map(i=>i.text).join('\n')).passed);}
 }
 const xml=buildEuropassXml(cv,'europass').xml;for(const value of ['CertExample','ProjectExample','CredentialExample','ProjectTech'])assert.ok(xml.includes(value));
});
test('long credential URLs do not stop any CV layout and retain the complete link text',()=>{
 const cv=newCv();cv.personal.fullName='Ana Ruiz';const s=newSection('certification',0),e=newEntry('certification',0);
 const url='https://example.test/credentials/'+ 'abcdef0123456789'.repeat(30);e.fields={title:'CredentialExample',url};s.entries=[e];cv.sections=[s];
 for(const [variant,design] of [['visual',undefined],['visual','europass'],['ats',undefined]]){
  const p=project(cv,variant,design),l=layoutCv(p,measured,design),items=l.pages.flatMap(pg=>pg.items).filter(i=>i.type==='text'&&i.role!=='Artifact');
  assert.ok(layoutMatchesProjection(p,l,design));assert.ok(items.map(i=>i.text).join('').includes(url));
  if(variant==='ats')assert.ok(auditText(p,items.map(i=>i.text).join('\n')).passed);
 }
});

test('Europass retains projects and certifications when they are the only sections, with one XML record per entry',()=>{
 const cv=newCv();cv.personal.fullName='Ana Ruiz';
 for(const [kind,titles] of [['project',['ProjectAlpha','ProjectBeta']],['certification',['CertificateAlpha','CertificateBeta']]]){
  const s=newSection(kind,cv.sections.length);s.entries=titles.map((title,i)=>{const e=newEntry(kind,i);e.fields={title,dates:{start:{year:2025},current:kind==='project'},url:'https://example.test/'+title};return e;});cv.sections.push(s);
 }
 const hidden=newEntry('project',2);hidden.visibility.enabled=false;hidden.fields={title:'HiddenProject'};cv.sections[0].entries.push(hidden);
 const xml=buildEuropassXml(cv,'europass').xml;
 assert.ok(xml.includes('<SectionsOrder><Section><Title>personal-information</Title></Section></SectionsOrder>'));
 assert.equal((xml.match(/<Others>/g)||[]).length,4);
 assert.equal((xml.match(/<Other>/g)||[]).length,4);
 for(const title of ['ProjectAlpha','ProjectBeta','CertificateAlpha','CertificateBeta'])assert.ok(xml.includes('<Title>'+title+'</Title>'));
 assert.ok(xml.includes('Actualidad'));assert.ok(!xml.includes('HiddenProject'));
});
