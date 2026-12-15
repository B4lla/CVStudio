import {newCv,newEntry,newSection} from '../src/core/model';
import {renderEuropass,renderPair,inspectPdf,importOwnPdf} from '../src/pdf/renderer';
import {expectedText,project} from '../src/core/projection';
import {auditText} from '../src/core/ats';
import type {CvDocument} from '../src/core/model';
import {PDFArray,PDFDict,PDFDocument,PDFName,PDFStream} from 'pdf-lib';
const assert=(condition:unknown,message:string)=>{if(!condition)throw new Error(message);};
function fixture(long=false,locale:CvDocument['locale']='es-ES'){
 const cv=newCv('Private title',locale);cv.personal.fullName='María García';cv.personal.headline='Data Engineer';cv.personal.email='maria@example.test';cv.personal.address='PRIVATE_ADDRESS';
 const s=newSection('experience',0);for(let n=0;n<(long?30:1);n++){const e=newEntry('experience',n);e.fields={position:`Engineer ${n}`,company:`Organisation ${n}`,dates:{start:{year:2020},current:true},description:('Designed data pipelines and monitored application reliability. ').repeat(long?15:1),achievements:[`Result ${n}`]};s.entries.push(e);}cv.sections=[s];return cv;
}
const cases:[string,()=>Promise<void>][]=[
 ['La tipografía editorial se incrusta solo en Visual',async()=>{
  const cv=fixture();
  cv.personal.fullName='Elżbieta Núñez García';
  const {visual,ats}=await renderPair(cv,true),europass=await renderEuropass(cv);
  for(const [pdf,useSerif] of [[visual,true],[ats,false],[europass,false]] as const){
   const doc=await PDFDocument.load(pdf.bytes,{updateMetadata:false}),key=PDFName.of;
   const fonts=doc.getPages()[0].node.Resources()?.lookup(key('Font'),PDFDict);
   const families=fonts?.keys().map(name=>fonts.lookup(name,PDFDict).get(key('BaseFont'))?.decodeText());
   assert(families?.some(name=>name?.includes('SourceSerif4'))===useSerif,'Unexpected font for this variant');
   assert(pdf.text.replace(/\s+/g,' ').includes(cv.personal.fullName),'Extended Latin name did not survive extraction');
   assert(!pdf.structure.missingEmbeddedFonts.length&&!pdf.structure.missingUnicodeMaps.length,'Missing fonts or ToUnicode');
  }
  assert((await importOwnPdf(visual.bytes)).personal.fullName===cv.personal.fullName,'Visual editable attachment failed to round-trip');
 }],
 ['Contacto visual en texto directo',async()=>{
  const cv=fixture();
  cv.personal.phone='+34 600 123 456';
  cv.personal.city='Madrid';
  cv.personal.address='';
  cv.personal.links=[{id:crypto.randomUUID(),label:'Web',url:'https://example.test',visible:true}];
  const pair=await renderPair(cv,false);
  assert(pair.visual.pages===1,'Expected single-page visual PDF');
  assert(pair.visual.text.includes('+34 600 123 456')&&!pair.visual.text.includes('Teléfono:'),'Expected plain phone number');
  assert(pair.visual.text.replace(/\s+/g,' ').includes('Web: https://example.test'),'Link label and value separated');
 }],
 ['Columna lateral larga conserva habilidades, idiomas y contacto',async()=>{
  const cv=fixture(true);
  const link='https://example.test/'+ 'abcdefghij'.repeat(8);
  cv.personal.links=[{id:crypto.randomUUID(),label:'Portfolio',url:link,visible:true}];
  const skills=newSection('technicalSkill',1);
  skills.entries=Array.from({length:34},(_,index)=>{
   const skill=newEntry('technicalSkill',index);
   skill.fields={title:`Tecnología ${index+1}`,description:'Diseño, automatización, análisis y documentación de procesos.'};
   return skill;
  });
  const languages=newSection('language',2),language=newEntry('language',0);
  language.fields={title:'Francés',level:'C1'};
  languages.entries=[language];
  cv.sections.push(skills,languages);
  const {visual}=await renderPair(cv,false);
  const text=visual.text.replace(/\s+/g,'');
  assert(visual.pages>1&&text.includes('Tecnología34')&&text.includes('Francés')&&text.includes(link),'Sidebar text lost across pages');
 }],
 ['Europass Template 4, foto y metadatos separados',async()=>{
  const cv=fixture();
  cv.personal.phone='+34 600 123 456';
  cv.personal.city='Madrid';
  cv.personal.fieldVisibility={address:{enabled:false}};
  cv.personal.links=[{id:crypto.randomUUID(),label:'Web',url:'https://example.test',visible:true}];
  cv.summary='Desarrollo de procesos de datos.';
  const canvas=document.createElement('canvas');
  canvas.width=440;canvas.height=540;
  const context=canvas.getContext('2d')!;
  context.fillStyle='#A2B0CC';context.fillRect(0,0,440,540);
  cv.photo={visible:true,dataUrl:canvas.toDataURL('image/jpeg')};
  const pdf=await renderEuropass(cv);
  assert(pdf.pages===1&&pdf.variant==='europass','Wrong format or pagination');
  assert(!pdf.text.includes('Exportado con CV Studio'),'Unexpected attribution in the Europass page');
  assert(pdf.structure.imageCount===2&&pdf.structure.hasXmp&&pdf.structure.language==='es-ES','Image, XMP or language missing');
  assert(pdf.structure.annotationCount===2&&pdf.structure.attachments.join()==='attachment.xml','Expected email and web links and one Candidate attachment');
  assert(pdf.text.includes('Correo:')&&pdf.text.includes('Teléfono:')&&!pdf.text.includes('PRIVATE_ADDRESS'),'Wrong contact fields or privacy leak');
  const file=(await inspectPdf(pdf.bytes)).attachments?.['attachment.xml']?.content;
  assert(file,'Candidate XML missing');
  const source=new TextDecoder().decode(file);
  const xml=new DOMParser().parseFromString(source,'application/xml');
  const namespace='http://www.europass.eu/1.0';
  assert(xml.documentElement.namespaceURI===namespace&&xml.documentElement.localName==='Candidate','Invalid Candidate XML root');
  const read=(tag:string)=>xml.getElementsByTagNameNS(namespace,tag)[0]?.textContent;
  assert(read('Template')==='Template4'&&read('Color')==='LightBlue'&&read('Logo')==='FirstPage'&&read('PageNumbers')==='false','Wrong template metadata');
  assert(read('City')===undefined&&source.includes('<oa:CityName>Madrid</oa:CityName>'),'Expected structured home contact');
  assert(source.includes('CandidateProfileID')&&source.includes('PartyID'),'Candidate identifiers missing');
  assert(!source.includes('PRIVATE_ADDRESS')&&!source.includes(cv.id),'XML leaks private fields or IDs');
  const parsedPdf=await PDFDocument.load(pdf.bytes,{updateMetadata:false}),key=PDFName.of;
  const associated=parsedPdf.catalog.lookup(key('AF'),PDFArray);
  const names=parsedPdf.catalog.lookup(key('Names'),PDFDict).lookup(key('EmbeddedFiles'),PDFDict).lookup(key('Names'),PDFArray);
  const spec=associated.lookup(0,PDFDict),stream=spec.lookup(key('EF'),PDFDict).lookup(key('F'),PDFStream);
  assert(associated.get(0).toString()===names.get(1).toString()&&stream.dict.get(key('Subtype'))?.toString()==='/text#2Fxml','Inconsistent embedded file association');
  assert(stream.dict.lookup(key('Params'),PDFDict).has(key('CreationDate')),'Missing attachment creation date');
  assert(parsedPdf.getTitle()==='Europass CV – María García'&&parsedPdf.catalog.get(key('PageLayout'))?.toString()==='/OneColumn','Wrong document title or initial page layout');
 }],
 ['Europass largo conserva las entradas en las páginas siguientes',async()=>{
  const pdf=await renderEuropass(fixture(true,'en-GB'));
  assert(pdf.pages>1&&pdf.structure.imageCount===1&&pdf.structure.language==='en-GB','Expected a multipage English export');
  const extracted=pdf.text.replace(/\s+/g,' ');
  assert(extracted.includes('Engineer 29')&&extracted.includes('Result 29'),'Last work entry missing');
 }],
 ['CV corto bilingüe y privacidad',async()=>{for(const locale of ['es-ES','en-GB'] as const){const cv=fixture(false,locale),pair=await renderPair(cv,true);assert(pair.visual.pages===1&&pair.ats.pages===1,'Expected single-page PDFs');assert(pair.visual.text.includes('PRIVATE_ADDRESS'),'Visual address missing');assert(!pair.ats.text.includes('PRIVATE_ADDRESS'),'ATS leaked private address');assert(pair.ats.audit?.passed,'ATS text out of order');assert(pair.ats.geometryAudit?.passed,'ATS geometric reading order failed');assert(pair.visual.structure.attachments.includes('attachment.xml'),'Candidate XML missing');assert(pair.ats.structure.language===locale&&pair.ats.structure.hasXmp,'Metadata missing');assert(pair.ats.structure.fontCount>0&&!pair.ats.structure.missingEmbeddedFonts.length&&!pair.ats.structure.missingUnicodeMaps.length,'Font embedding or Unicode map missing');assert(!pair.ats.structure.annotationCount&&!pair.ats.structure.imageCount&&!pair.ats.structure.signatureFields,'ATS structure is not clean');const embedded=(await inspectPdf(pair.visual.bytes)).attachments?.['attachment.xml']?.content;assert(embedded,'XML missing');const xml=new DOMParser().parseFromString(new TextDecoder().decode(embedded),'application/xml');assert(!xml.querySelector('parsererror')&&xml.documentElement.localName==='Candidate','Invalid XML');assert((await importOwnPdf(pair.visual.bytes)).personal.fullName===cv.personal.fullName,'Editable visual round-trip failed');assert(!Object.keys((await inspectPdf(pair.ats.bytes)).attachments??{}).length,'ATS has attachments');}}],
 ['CV largo y conservación de contenido',async()=>{const cv=fixture(true),pair=await renderPair(cv,false);assert(pair.visual.pages>1&&pair.ats.pages>1,'Expected multi-page PDFs');assert(auditText(project(cv,'ats'),pair.ats.text).passed,'ATS lost or reordered text');for(const line of expectedText(project(cv,'ats')).filter(x=>x.startsWith('Result ')))assert(pair.visual.text.includes(line),`Visual missing ${line}`);assert(!Object.keys((await inspectPdf(pair.visual.bytes)).attachments??{}).length,'Clean visual contains attachments');}],
 ['Salto visual explícito',async()=>{const cv=fixture();const s=newSection('education',1),e=newEntry('education',0);e.fields={qualification:'Degree',institution:'University'};s.entries=[e];cv.sections.push(s);cv.settings.manualBreaks=[s.id];const pair=await renderPair(cv,false);assert(pair.visual.pages===2,'Visual explicit break missing');assert(pair.ats.pages===1,'ATS should ignore manual breaks');}],
];
const button=document.querySelector<HTMLButtonElement>('#run')!,results=document.querySelector<HTMLPreElement>('#results')!;
button.onclick=async()=>{button.disabled=true;results.textContent='';let passed=0;for(const [name,run] of cases){try{await run();results.textContent+=`PASS ${name}\n`;passed++;}catch(e){results.textContent+=`FAIL ${name}: ${String(e)}\n`;}}results.textContent+=`${passed}/${cases.length} passed`;button.disabled=false;};
