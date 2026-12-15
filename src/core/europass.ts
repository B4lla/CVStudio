import {dateInput,fieldsOf,validUrl} from './model.ts';
import type {CvDocument,DateRange} from './model.ts';
import {exportedVisibleDocument,project} from './projection.ts';
// XML 1.0: reject forbidden code points rather than emit malformed XML.
export function xmlEscape(value:string){if([...value].some(c=>{const n=c.codePointAt(0)!;return !(n===9||n===10||n===13||n>=32&&n<=0xd7ff||n>=0xe000&&n<=0xfffd||n>=0x10000&&n<=0x10ffff);}))throw new Error('Invalid XML character');return value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));}
const el=(tag:string,value:string|undefined)=>value?`<${tag}>${xmlEscape(value)}</${tag}>`:'';
const rich=(value:string)=>value.split(/\r?\n/).filter(Boolean).map(s=>`<p>${xmlEscape(s)}</p>`).join('');
const wrap=(tag:string,body:string)=>body?`<${tag}>${body}</${tag}>`:'';
const date=(tag:string,d:string)=>wrap(tag,el('hr:FormattedDateTime',d));
const organizationContact=(city:string,website='')=>wrap('OrganizationContact',
 wrap('Communication',wrap('Address',el('oa:CityName',city)))+
 (validUrl(website)?wrap('Communication',el('ChannelCode','Web')+el('oa:URI',website)):'')
);
function period(d:DateRange|undefined,work:boolean){if(!d)return '';return wrap(work?'eures:EmploymentPeriod':'AttendancePeriod',date(work?'eures:StartDate':'StartDate',dateInput(d.start))+(d.current?'':date(work?'eures:EndDate':'EndDate',dateInput(d.end)))+el(work?'hr:CurrentIndicator':'Ongoing',String(d.current)));}
export type EuropassXml={xml:string;warnings:string[]};
/** Experimental Candidate XML based on observed importer conventions. Not a certified Europass export. */
export function buildEuropassXml(cv:CvDocument,design?:'europass'):EuropassXml{
 const clean=exportedVisibleDocument(cv),p=clean.personal,projection=project(clean,'visual',design),warnings:string[]=[];
 const words=p.fullName.trim().split(/\s+/u);const guessedGiven=words.shift()??'',guessedFamily=words.join(' ');const explicit=p.nameParts&&p.nameParts.given.trim()&&p.nameParts.family.trim();const given=explicit?p.nameParts!.given.trim():guessedGiven,family=explicit?p.nameParts!.family.trim():guessedFamily;
 if(!given)throw new Error('Name required for Candidate XML');
 warnings.push('XML Europass experimental: la aceptación del editor oficial aún no está verificada.');if(!explicit)warnings.push('Revisa la separación de nombre y apellidos en el editor oficial.');
 const personName=wrap('PersonName',el('oa:GivenName',given)+el('hr:FamilyName',family));
 const email=p.email?wrap('Communication',el('ChannelCode','Email')+el('oa:URI',p.email)):'';
 const web=p.links.map(l=>wrap('Communication',el('ChannelCode','Web')+el('oa:URI',l.url))).join('');
 const work:string[]=[],education:string[]=[],others:string[]=[],order:string[]=['personal-information'],motherTongues:string[]=[],skillGroups:string[]=[];
 const digitalSkills=new Set<string>();
 const addOrder=(s:string)=>{if(!order.includes(s))order.push(s);};
 // One Others wrapper per entry: repeated section titles allow importers to merge entries.
 // The current Candidate format has no publicly verified native importer mapping for projects or certificates.
 const addOther=(section:string,title:string,desc:string,d?:DateRange,links:string[]=[])=>{
  const dates=d?wrap('Date',date('StartDate',dateInput(d.start))+(d.current?'':date('EndDate',dateInput(d.end)))):'';
  const ongoing=d?.current?(clean.locale==='es-ES'?'Actualidad':'Present'):'';
  const body=[ongoing,desc].filter(Boolean).join('\n');
  others.push(wrap('Others',el('Title',section)+wrap('Other',el('Title',title||section)+dates+el('Description',rich(body))+links.map(l=>el('Link',l)).join(''))));
 };
 const text=(v:unknown)=>typeof v==='string'?v:'';
 const dialCountries:Record<string,string>={'34':'es','351':'pt','33':'fr','49':'de','44':'gb','39':'it','31':'nl','32':'be','41':'ch','43':'at','353':'ie','48':'pl','45':'dk','46':'se','47':'no','358':'fi','30':'gr','420':'cz','421':'sk','40':'ro','36':'hu','52':'mx','54':'ar','56':'cl','57':'co','51':'pe'};
 const normalize=(value:string)=>value.trim().normalize('NFC').toLocaleLowerCase('en');
 const regions=['es','en'].map(lang=>new Intl.DisplayNames(lang,{type:'region',fallback:'none'}));
 const country=Object.values(dialCountries).find(code=>normalize(p.country)===code||regions.some(names=>normalize(names.of(code.toUpperCase())??'')===normalize(p.country)))??'';
 const international=/^\+[\d ()-]+$/.test(p.phone.trim())?p.phone.replace(/\D/g,''):'';
 const prefix=Object.keys(dialCountries).find(code=>international.startsWith(code));
 const local=prefix?international.slice(prefix.length):'';
 const phone=prefix&&local.length>=5&&international.length<=15?wrap('Communication',el('ChannelCode','Telephone')+el('UseCode','other')+el('CountryDialing',prefix)+el('oa:DialNumber',local)+el('CountryCode',dialCountries[prefix])):'';
 const addressBody=el('oa:AddressLine',p.address.trim())+el('oa:CityName',p.city.trim())+el('CountryCode',country);
 const address=addressBody?wrap('Communication',el('UseCode','home')+`<Address type="home">${addressBody}</Address>`):'';
 const contact=[p.headline,phone?'':p.phone,country?'':p.country,p.nationality,p.workPermit].filter(Boolean);
 if(contact.length){addOther(clean.locale==='es-ES'?'Información personal adicional':'Additional personal information',p.fullName,contact.join('\n'));warnings.push('Algunos datos personales se conservan como texto adicional, sin inferir códigos oficiales.');}
 for(const section of clean.sections){const projected=projection.sections.find(s=>s.id===section.id);if(!projected)continue;
  for(const entry of section.entries){const b=projected.blocks.find(x=>x.id===entry.id);if(!b)continue;const f=fieldsOf(entry),d=f.dates as DateRange|undefined;
   const description=(extra:string[])=>{
    const body=rich([text(f.description),...extra].filter(Boolean).join('\n'));
    const bullets=b.lines.filter(line=>line.bullet).map(line=>el('li',line.text)).join('');
    const technologies=Array.isArray(f.technologies)?rich(f.technologies.join(', ')):'';
    return body+wrap('ul',bullets)+technologies;
   };
   if((entry.kind==='experience'||entry.kind==='internship')&&text(f.position)&&text(f.company)){
    addOrder('work-experience');
    work.push(wrap('EmployerHistory',el('hr:OrganizationName',text(f.company))+organizationContact(text(f.location),text(f.url))+
     wrap('PositionHistory',`<PositionTitle typeCode="FREETEXT">${xmlEscape(text(f.position))}</PositionTitle>`+period(d,true)+
     el('oa:Description',description([text(f.modality)]))+el('City',text(f.location)))));
   }else if(entry.kind==='education'&&text(f.qualification)&&text(f.institution)){
    addOrder('education-training');
    const eqf=text(f.eqfLevel);
    education.push(wrap('EducationOrganizationAttendance',el('hr:OrganizationName',text(f.institution))+organizationContact(text(f.location))+
     (/^[1-8]$/.test(eqf)?el('EducationLevelCode',eqf):'')+period(d,false)+
     wrap('EducationDegree',el('hr:DegreeName',text(f.qualification))+el('OccupationalSkillsCovered',description([text(f.field)]))+wrap('FinalGrade',el('hr:ScoreText',text(f.grade))))));
   }else{
    if(entry.kind==='language'&&f.level==='native'&&text(f.title)){
     addOrder('language');
     motherTongues.push(`<PrimaryLanguageCode name="FREE_TEXT">${xmlEscape(text(f.title))}</PrimaryLanguageCode>`);
     if(!f.description&&!f.certificate)continue;
    }
    if(entry.kind==='technicalSkill'&&Array.isArray(f.technologies)&&f.technologies.some(skill=>skill.trim())){
     addOrder('profile-skills');
     const members=f.technologies.flatMap(skill=>{
      const value=skill.trim(),key=normalize(value);
      if(!key||digitalSkills.has(key))return [];
      digitalSkills.add(key);
      return wrap('PersonCompetency',el('hr:TaxonomyID','Digital_Skill')+el('hr:CompetencyName',value));
     }).join('');
     if(members)skillGroups.push(b.title?wrap('SkillsGroup',el('Title',b.title)+members):members);
     if(members&&!f.description&&!f.level)continue;
    }
    addOther(projected.title,b.title,[b.details,...b.lines.map(l=>l.text)].filter(Boolean).join('\n'),d,b.lines.flatMap(l=>l.url?[l.url]:[]));
   }
  }
 }
 if(others.length)warnings.push('XML: secciones no mapeadas de forma nativa se conservan como secciones personalizadas; revisa su clasificación.');
 const skills=wrap('Skills',skillGroups.join(''));
 const photo=projection.photo?wrap('eures:Attachment',el('oa:EmbeddedData',btoa(projection.photo))+el('oa:FileType','photo')+el('hr:Instructions','ProfilePicture')):'';
 const xml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Candidate xmlns="http://www.europass.eu/1.0" xmlns:hr="http://www.hr-xml.org/3" xmlns:oa="http://www.openapplications.org/oagis/9" xmlns:eures="http://www.europass_eures.eu/1.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.europass.eu/1.0 Candidate.xsd">`+
 identifier('DocumentID','DocumentIdentifier',clean.id,'4.0')+
 wrap('CandidateSupplier',identifier('PartyID','PartyID',crypto.randomUUID())+el('hr:PartyName','Owner')+wrap('PersonContact',personName+email)+el('hr:PrecedenceCode','1'))+
 wrap('CandidatePerson',personName+email+phone+address+web+motherTongues.join(''))+
 `<CandidateProfile languageCode="${clean.locale.slice(0,2)}">`+identifier('ID','CandidateProfileID',crypto.randomUUID())+
 el('hr:ExecutiveSummary',rich(projection.summary))+wrap('EmploymentHistory',work.join(''))+wrap('EducationHistory',education.join(''))+photo+skills+others.join('')+'</CandidateProfile>'+
 wrap('RenderingInformation',wrap('Design',el('Template',design==='europass'?'Template4':'Template1')+el('Color',design==='europass'?'LightBlue':'Default')+el('FontSize','Medium')+el('Logo',design==='europass'?'FirstPage':undefined)+el('PageNumbers',design==='europass'?'false':'true')+wrap('SectionsOrder',order.map(s=>wrap('Section',el('Title',s))).join(''))))+'</Candidate>';
 return {xml,warnings};
}
function identifier(tag:string,scheme:string,id:string,version='1.0'){
 return `<hr:${tag} schemeID="${xmlEscape(id)}" schemeName="${scheme}" schemeAgencyName="EUROPASS" schemeVersionID="${version}"/>`;
}
