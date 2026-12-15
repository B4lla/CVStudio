import {describe,it,expect} from 'vitest';
import {newCv,newEntry,newSection} from '../src/core/model';
import {parseCv,validateForExport} from '../src/core/schema';
describe('Zod boundary',()=>{
 it('round-trips an empty draft',()=>{const cv=newCv();expect(parseCv(JSON.parse(JSON.stringify(cv)))).toEqual(cv);expect(validateForExport(cv).errors.length).toBe(1);});
 it('rejects future schemas',()=>expect(()=>parseCv({...newCv(),schemaVersion:2})).toThrow());
 it('rejects unexpected fields',()=>{const cv=newCv();const s=newSection('language',0);const e=newEntry('language',0);s.entries=[e];cv.sections=[s];expect(()=>parseCv({...cv,sections:[{...s,entries:[{...e,fields:{company:'unexpected'}}]}]})).toThrow();});
 it('rejects invalid date',()=>{const cv=newCv();const s=newSection('experience',0);const e=newEntry('experience',0);e.fields.dates={start:{year:2023,month:2,day:29},current:false};s.entries=[e];cv.sections=[s];expect(()=>parseCv(cv)).toThrow();});
 it('rejects duplicate identifiers',()=>{const cv=newCv();const s=newSection('experience',0);const e=newEntry('experience',0);s.entries=[e,e];cv.sections=[s];expect(()=>parseCv(cv)).toThrow();});
});
describe('Private photo source boundary',()=>{
 const small='data:image/png;base64,'+btoa(String.fromCharCode(137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,1,184,0,0,2,28));
 it('accepts a legacy bounded photo header and normalized source settings',()=>{const cv=newCv();cv.photo={dataUrl:small,visible:true};expect(parseCv(cv).photo).toEqual(cv.photo);cv.photo.source={dataUrl:small,adjustments:{zoom:2,x:0,y:0,rotation:90,brightness:100,contrast:100}};expect(parseCv(cv).photo).toEqual(cv.photo);});
 it('rejects invalid photo source adjustment and malformed image header',()=>{const cv=newCv();cv.photo={dataUrl:small,visible:true,source:{dataUrl:small,adjustments:{zoom:4,x:0,y:0,rotation:90,brightness:100,contrast:100}}};expect(()=>parseCv(cv)).toThrow();cv.photo={dataUrl:'data:image/png;base64,AAAA',visible:true};expect(()=>parseCv(cv)).toThrow();});
});
describe('Field visibility and related versions',()=>{
 it('round-trips optional new fields without migrating old documents',()=>{const cv=newCv();const s=newSection('experience',0);const e=newEntry('experience',0);e.fields.company='Private';e.fieldVisibility={company:{enabled:false}};s.entries=[e];cv.sections=[s];cv.family={id:crypto.randomUUID(),target:'Backend',primary:true};expect(parseCv(cv)).toEqual(cv);});
 it('rejects unknown visibility rules and consent overrides',()=>{const cv=newCv();const s=newSection('reference',0);const e=newEntry('reference',0);s.entries=[e];cv.sections=[s];expect(()=>parseCv({...cv,sections:[{...s,entries:[{...e,fieldVisibility:{permission:{enabled:false}}}]}]})).toThrow();expect(()=>parseCv({...cv,sections:[{...s,entries:[{...e,fieldVisibility:{company:{enabled:false}}}]}]})).toThrow();});
});
describe('Personal privacy rules',()=>{
 it('round-trips optional personal, link and summary rules',()=>{const cv=newCv();cv.personal.fieldVisibility={email:{enabled:true,visual:false}};cv.personal.links=[{id:crypto.randomUUID(),label:'Portfolio',url:'https://example.com',visible:true,ats:false}];cv.summaryVisibility={enabled:false};expect(parseCv(cv)).toEqual(cv);});
 it('rejects attempts to hide the mandatory name or unknown personal fields',()=>{const cv=newCv();expect(()=>parseCv({...cv,personal:{...cv.personal,fieldVisibility:{fullName:{enabled:false}}}})).toThrow();expect(()=>parseCv({...cv,personal:{...cv.personal,fieldVisibility:{unknown:{enabled:true}}}})).toThrow();});
});
