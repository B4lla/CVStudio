import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {newCv,newSection,newEntry} from '../src/core/model.ts';
import {project,expectedText} from '../src/core/projection.ts';
import {buildEuropassXml} from '../src/core/europass.ts';
import {auditText} from '../src/core/ats.ts';
import {layoutMatchesProjection} from '../src/pdf/layout.ts';
import {generatePortablePdf} from '../src/pdf/portable-pdf.ts';
import {contentOrder,columnOrder,geometricOrder,strictText} from '../src/pdf/text-extraction.ts';
import {inspectStructure} from '../src/pdf/structure.ts';

const require=createRequire(import.meta.url),fontkit=require('fontkit');
const font=(family,subset,weight,display=false)=>({
 weight:weight===400?'regular':'bold',...(display?{family:'display'}:{}),
 font:fontkit.create(readFileSync(new URL('../node_modules/@fontsource/'+family+'/files/'+family+'-'+subset+'-'+weight+'-normal.woff',import.meta.url)))
});
const fonts=(design,variant)=>{
 const family=design?'open-sans':'noto-sans';
 const sources=['latin','latin-ext'].flatMap(subset=>[font(family,subset,400),font(family,subset,700)]);
 if(!design&&variant==='visual')sources.push(font('source-serif-4','latin',600,true),font('source-serif-4','latin-ext',600,true));
 return sources;
};
const credentialUrl='https://example.test/credentials/'+ 'abcdef0123456789'.repeat(20);
const projectUrl='https://example.test/repository/'+ 'project1234567890'.repeat(12);

function cvFixture(locale){
 const cv=newCv('Private internal name',locale);cv.personal.fullName='Ana Ruiz';cv.personal.email='ana@example.test';cv.personal.headline='Data Engineer';
 cv.summary='Python, SQL, datos y automatización.';
 const samples={
  experience:{position:'RoleExample',company:'EmployerExample',dates:{start:{year:2024},current:true},achievements:['AchievementExample']},
  internship:{position:'InternExample',company:'InternEmployer'},
  education:{qualification:'DegreeExample',institution:'UniversityExample'},
  certification:{title:'CertExample',institution:'IssuerExample',dates:{start:{year:2025,month:7},current:false},credentialId:'CredentialExample',url:credentialUrl},
  course:{title:'CourseExample',duration:'CourseDuration'},
  technicalSkill:{title:'TechnicalExample',technologies:['TechnicalKeyword']},
  softSkill:{title:'SoftExample'},language:{title:'LanguageExample',level:'B2'},
  project:{title:'ProjectExample',role:'ProjectRole',description:'ProjectDescription',technologies:['ProjectTech'],achievements:['ProjectResult'],url:projectUrl},
  award:{title:'AwardExample'},volunteer:{organization:'VolunteerExample'},publication:{title:'PublicationExample'},
  event:{title:'EventExample'},affiliation:{organization:'AssociationExample'},reference:{title:'ReferenceExample',permission:true},
  additional:{title:'AdditionalExample'},custom:{title:'CustomExample',bullets:['CustomBullet']},
 };
 const markers=[];
 for(const [kind,fields] of Object.entries(samples)){
  const s=newSection(kind,cv.sections.length);s.visibility.enabled=true;
  const e=newEntry(kind,0);e.fields=fields;s.entries=[e];cv.sections.push(s);
  markers.push(fields.title??fields.position??fields.qualification??fields.organization);
 }
 // Test pagination, multiple entries, and suppression of deliberately private records.
 const cert=cv.sections.find(s=>s.kind==='certification');
 const second=newEntry('certification',1);second.fields={title:'CertSecondExample',institution:'SecondIssuer'};cert.entries.push(second);
 markers.push('CertSecondExample');
 const hidden=newEntry('certification',2);hidden.visibility.enabled=false;hidden.fields={title:'PRIVATE_HIDDEN_MARKER'};cert.entries.push(hidden);
 const projects=cv.sections.find(s=>s.kind==='project');const third=newEntry('project',1);third.fields={title:'ProjectSecondExample',description:'Complete project information. '.repeat(85)};projects.entries.push(third);
 markers.push('ProjectSecondExample');
 return {cv,markers};
}

for(const locale of ['es-ES','en-GB'])for(const format of ['visual','europass','ats']){
 test('actual PDF contains every visible section: '+locale+' '+format,async()=>{
  const {cv,markers}=cvFixture(locale),variant=format==='ats'?'ats':'visual',design=format==='europass'?'europass':undefined;
  const p=project(cv,variant,design);
  const attachments=variant==='visual'?[{name:'attachment.xml',data:new TextEncoder().encode(buildEuropassXml(cv,design).xml),mime:'text/xml',description:'Candidate XML'}]:[];
  const brandJpeg=design?new Uint8Array(readFileSync(new URL('../src/pdf/europass-brandmark.jpg',import.meta.url))):undefined;
  const {bytes,layout}=generatePortablePdf(p,fonts(design,variant),{design,brandJpeg,attachments});
  assert.ok(layoutMatchesProjection(p,layout,design));
  const structure=await inspectStructure(bytes,attachments.map(a=>a.name),variant);
  assert.ok(structure.a4);assert.ok(structure.hasXmp);assert.equal(structure.missingEmbeddedFonts.length,0);assert.equal(structure.missingUnicodeMaps.length,0);
  if(variant==='ats'){assert.ok(structure.tagged);assert.equal(structure.imageCount,0);assert.equal(structure.annotationCount,0);}
  const doc=await getDocument({data:bytes.slice(),isEvalSupported:false,useSystemFonts:false,disableFontFace:true}).promise;
  try{
   assert.equal(doc.numPages,layout.pages.length);
   const contents=[],geometry=[];let links=[];
   for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i),viewport=page.getViewport({scale:1}),content=await page.getTextContent({disableNormalization:true});
    const positioned=content.items.filter(item=>'str' in item).map(item=>{const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);return {text:item.str,x,y,width:item.width,height:item.height,hasEOL:item.hasEOL};});
    for(const item of positioned.filter(i=>i.text.trim())){assert.ok(item.x>=-1&&item.x+item.width<=viewport.width+1&&item.y>=0&&item.y<=viewport.height+1);assert.ok(!item.text.includes('\uFFFD'));}
    contents.push(contentOrder(positioned));
    const columns=layout.pages[i-1].columns;
    geometry.push(columns?columnOrder(positioned,columns):geometricOrder(positioned));
    links.push(...(await page.getAnnotations()).filter(a=>a.url).map(a=>a.url));
   }
   const text=contents.join('\n'),geometric=geometry.join('\n');
   const expected=layout.pages.flatMap(pg=>pg.items.filter(item=>item.type==='text').map(item=>item.text)).join('\n');
   assert.equal(strictText(text),strictText(expected));assert.equal(strictText(geometric),strictText(expected));
   for(const marker of markers)assert.ok(text.includes(marker),marker);
   assert.ok(!text.includes('PRIVATE_HIDDEN_MARKER'));
   const compact=text.replace(/\s/gu,'');assert.ok(compact.includes(credentialUrl));assert.ok(compact.includes(projectUrl));
   const embedded=await doc.getAttachments();
   if(variant==='ats'){assert.ok(auditText(p,text).passed);assert.ok(auditText(p,geometric).passed);assert.equal(Object.keys(embedded??{}).length,0);assert.equal(links.length,0);}
   else{
    assert.ok(embedded?.['attachment.xml']);
    const xml=new TextDecoder().decode(embedded['attachment.xml'].content);assert.ok(xml.includes('CertSecondExample'));assert.ok(xml.includes('ProjectSecondExample'));assert.ok(!xml.includes('PRIVATE_HIDDEN_MARKER'));
    assert.ok(links.includes(credentialUrl));assert.ok(links.includes(projectUrl));
   }
   if(format==='visual'){
    const items=layout.pages.flatMap(pg=>pg.items).filter(i=>i.type==='text'),split=layout.pages[0].columns.split;
    assert.ok(items.find(i=>i.text==='CertExample').x<split);
    assert.ok(items.find(i=>i.text==='ProjectExample').x>split);
   }
  }finally{await doc.destroy();}
 });
}
