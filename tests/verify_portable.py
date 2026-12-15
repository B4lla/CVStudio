#!/usr/bin/env python3
"""Verify actual CV Studio writer PDFs; no network or third-party applicant data.
Requires pypdf, PyMuPDF and Poppler CLI. Any failed invariant exits non-zero.
"""
import argparse, json, re, subprocess, sys, unicodedata, xml.etree.ElementTree as ET
from pathlib import Path
from pypdf import PdfReader
from pypdf.generic import ContentStream
import fitz
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from pdf_preflight import inspect

def norm(s): return re.sub(r'\s+',' ',unicodedata.normalize('NFC',s)).strip()
def inventory(s): return sorted(norm(s).split())
def object_of(value): return value.get_object() if hasattr(value,'get_object') else value
def identity(ref): return (ref.idnum,ref.generation)
def verify_tags(reader):
    root=reader.trailer['/Root']; tree=root['/StructTreeRoot']; assert root['/MarkInfo']['/Marked'];doc_ref=tree.raw_get('/K');doc=object_of(doc_ref);assert doc['/S']=='/Document';assert identity(doc.raw_get('/P'))==identity(root.raw_get('/StructTreeRoot'))
    groups={}; expected_order=[]
    for group_ref in doc['/K']:
        group=object_of(group_ref);assert group['/S'] in ('/H1','/H2','/H3','/P');assert identity(group.raw_get('/P'))==identity(doc_ref)
        for kid in group['/K']:
            assert kid['/Type']=='/MCR';key=(identity(kid.raw_get('/Pg')),int(kid['/MCID']));assert key not in groups;groups[key]=identity(group_ref);expected_order.append(key)
    assert doc['/K'][0].get_object()['/S']=='/H1'
    nums=tree['/ParentTree']['/Nums'];assert int(tree['/ParentTreeNextKey'])==len(reader.pages);assert len(nums)==2*len(reader.pages)
    parent_lookup={int(nums[i]):nums[i+1] for i in range(0,len(nums),2)}; actual_order=[]
    for page in reader.pages:
        pid=identity(page.indirect_reference);parent_array=parent_lookup[int(page['/StructParents'])]; seen=[]; marked=False
        for operands,operator in ContentStream(page['/Contents'],reader).operations:
            if operator==b'BDC':
                assert not marked; marked=True;mcid=int(operands[1]['/MCID']);seen.append(mcid);key=(pid,mcid);assert groups[key]==identity(parent_array[mcid]);actual_order.append(key)
            elif operator==b'BMC':
                assert not marked and operands[0]=='/Artifact'; marked='artifact'
            elif operator==b'EMC': assert marked; marked=False
            elif operator in (b'Tj',b'TJ',b"'",b'"'): assert marked is True,'Untagged ATS text'
        assert not marked; assert seen==list(range(len(parent_array)))
    assert actual_order==expected_order
    return len(groups)

def check_bounds(doc,layout):
    errors=[]; total=0
    for i,(page,expected) in enumerate(zip(doc,layout['pages'])):
        assert abs(page.rect.width-595.28)<.1 and abs(page.rect.height-841.89)<.1
        lines=[]
        for block in page.get_text('dict')['blocks']:
            if block['type']!=0:continue
            for line in block['lines']:
                s=''.join(span['text'] for span in line['spans']);b=fitz.Rect(line['bbox']);total+=1
                if '\ufffd' in s or b.x0<0 or b.y0<0 or b.x1>page.rect.width+.1 or b.y1>page.rect.height+.1:errors.append(f'page {i+1}: out of bounds or replacement char {s[:30]}')
                if s.strip():lines.append((s,b))
        # Compare extracted line boxes with a tolerance for font ascenders.
        for j,(_,a) in enumerate(lines):
            for _,b in lines[j+1:]:
                inter=a&b
                if inter.width>1 and inter.height>min(a.height,b.height)*.35:errors.append(f'page {i+1}: overlapping extracted lines')
        assert any(it['type']=='text' and it['role']!='Artifact' for it in expected['items']),'Blank page'
        if expected.get('columns'):
            pixmap=page.get_pixmap(matrix=fitz.Matrix(.25,.25))
            color=expected['items'][0]['color']
            navy=tuple(int(color[i:i+2],16) for i in (1,3,5))
            for y in (1,pixmap.height-2):
                assert all(abs(a-b)<=2 for a,b in zip(pixmap.pixel(1,y),navy)), 'The sidebar leaves a white edge'
                assert pixmap.pixel(pixmap.width-2,y)==(255,255,255), 'The sidebar bleeds into the right edge'
    assert not errors,errors[:10]
    return total

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('folder',type=Path);ap.add_argument('--report',type=Path);args=ap.parse_args();records=json.loads((args.folder/'manifest.json').read_text(encoding='utf-8'));results=[];failures=[]
    for rec in records:
        p=args.folder/rec['filename'];label=p.name
        try:
            report=inspect(p);reader=PdfReader(p,strict=True);root=reader.trailer['/Root'];ats=rec['variant']=='ats';expected=norm('\n'.join(item['text'] for page in rec['layout']['pages'] for item in page['items'] if item['type']=='text'));expected_actual={}
            assert len(reader.pages)==rec['pages'];assert report['producer']==report['creator']=='CV Studio';assert report['language'] in ('es-ES','en-GB');assert report['xmp'];assert not report['signature_fields'] and not report['active_features'];assert not reader.is_encrypted
            assert report['fonts'] and all(f['embedded'] and f['to_unicode'] for f in report['fonts'].values());
            xmp=ET.fromstring(root['/Metadata'].get_data());ns={'dc':'http://purl.org/dc/elements/1.1/','rdf':'http://www.w3.org/1999/02/22-rdf-syntax-ns#','pdf':'http://ns.adobe.com/pdf/1.3/','xmp':'http://ns.adobe.com/xap/1.0/'};assert xmp.find('.//dc:title/rdf:Alt/rdf:li',ns).text==reader.metadata.title;assert xmp.find('.//dc:language/rdf:Bag/rdf:li',ns).text==report['language'];assert xmp.find('.//pdf:Producer',ns).text=='CV Studio';assert xmp.find('.//xmp:CreatorTool',ns).text=='CV Studio';assert b'pdfaid:' not in root['/Metadata'].get_data() and b'pdfuaid:' not in root['/Metadata'].get_data()
            columns=any(page.get('columns') for page in rec['layout']['pages'])
            if columns:
                # Read word boxes directly. The text sorter can concatenate words
                # in unrelated columns when they sit on almost the same baseline.
                with fitz.open(p) as doc:
                    report['texts']['geometric']=' '.join(word[4] for page in doc for word in page.get_text('words'))
            for name,text in report['texts'].items():
                # Spatial readers may visit alternating rows from the two columns.
                expected_actual[name]=inventory(text)==inventory(expected) if columns and name=='geometric' else norm(text)==expected
                assert expected_actual[name],f'{name} differs from measured layout'
            for mode in ('-raw','-layout'):
                extracted=subprocess.check_output(['pdftotext',mode,str(p),'-'],encoding='utf-8');expected_actual['poppler'+mode]=(norm(extracted)==expected if ats or mode=='-raw' else inventory(extracted)==inventory(expected));assert expected_actual['poppler'+mode],f'Poppler {mode} differs'
            # Compare projected content with all non-artifact layout text, for both variants.
            groups={}
            for page in rec['layout']['pages']:
                for item in page['items']:
                    if item['type']=='text' and item['role']!='Artifact':groups.setdefault(item['group'],[]).append(item['text'])
            canonical=(lambda value: re.sub(r'\s','',norm(value))) if rec['layout'].get('sidebar') else norm
            actual=[canonical(' '.join(parts)) for _,parts in sorted(groups.items())];target=[canonical(v) for v in rec['expectedContent']]
            assert actual==target, 'Projection content or reading order differs from layout'
            if ats:
                previous=0
                for item in rec['expected']:
                    idx=expected.find(norm(item),previous);assert idx>=0,f'Projection field missing: {item[:40]}';previous=idx+len(norm(item))
                assert not report['attachments'] and not report['associated_files'] and not report['images'] and not report['annotations'];assert report['tag_tree'];tag_count=verify_tags(reader)
            else: tag_count=0
            assert {a['name'] for a in report['attachments']}==set(rec['attachmentNames']);assert report['associated_files']==len(rec['attachmentNames'])
            for a in report['attachments']:assert a['relationship']=='/Data' and a['declared_size']>0
            for secret in rec['hidden']:
                assert secret not in expected and secret.encode() not in p.read_bytes(),f'Hidden value leaked: {secret}'
            if rec['attachmentNames']:
                files=reader.attachments;xml=files['attachment.xml'][0];candidate=ET.fromstring(xml);assert candidate.tag=='{http://www.europass.eu/1.0}Candidate';data=json.loads(files['cvstudio-data.json'][0]);assert data['format']=='cvstudio' and data['scope']=='exported-visible-data';assert data['document']['personal']['fullName']==reader.metadata.title;assert not data['document'].get('photo',{}).get('source');assert all(secret.encode() not in xml and secret.encode() not in files['cvstudio-data.json'][0] for secret in rec['hidden'])
            with fitz.open(p) as doc:
                lines=check_bounds(doc,rec['layout']);assert all(page.get_pixmap(matrix=fitz.Matrix(.5,.5)).samples for page in doc)
            # The portrait and background stay inside the left column.
            for page_index,plan in enumerate(rec['layout']['pages']):
                for item in plan['items']:
                    if item['type']=='photo':
                        assert not ats and page_index==0
                        assert item['x']+item['width']<plan['columns']['split']
                    elif item['type']=='rect':
                        assert not ats and item['x']==0 and item['y']==0
                        assert item['height']==841.89 and item['width']==plan['columns']['split']
                    elif item['type']=='text' and item['role']!='Artifact':
                        assert item['x']>=(40 if ats else 23)-.01 and item['x']+item['width']<=595.28-(40 if ats else 31)+.01
                        if plan.get('columns') and item['x']<plan['columns']['split']:
                            assert item['x']+item['width']<plan['columns']['split']
            if rec['case'] in ('contact-only','photo-only'):assert len(reader.pages)==1
            if rec['case']=='manual-break':
                assert len(reader.pages)==(1 if ats else 2)
                if not ats:
                    section_heading = next(i for i in rec['layout']['pages'][1]['items'] if i['type']=='text' and i['role']!='Artifact')
                    assert section_heading['role']=='H2' and section_heading['text']=='Educación'
            if rec['case'] in ('es-ES','en-GB','minimal','unicode','paragraphs','professional-rich','long-name-company','compact'):assert len(reader.pages)==1
            if rec['case']=='long-name-company' and not ats:assert sum(item['type']=='text' and item.get('role')=='H1' for page in rec['layout']['pages'] for item in page['items'])<=2
            if rec['case']=='long':assert len(reader.pages)>1;assert all(f'Unique result {i}.' in expected for i in range(1,31))
            results.append({'file':label,'pages':len(reader.pages),'bytes':report['bytes'],'extraction':expected_actual,'tagged_marked_content':tag_count,'line_count':lines,'attachments':rec['attachmentNames'],'status':'PASS'});print('PASS',label,len(reader.pages),'pages')
        except Exception as e:failures.append({'file':label,'error':str(e)});print('FAIL',label,repr(e))
    result={'tested':len(records),'passed':len(results),'failed':failures,'files':results,'engines':['pypdf','PyMuPDF content','PyMuPDF geometric','Poppler raw','Poppler layout'],'scope':'Actual portable production writer; not browser integration or external ATS certification'}
    if args.report:args.report.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    return bool(failures)
if __name__=='__main__':raise SystemExit(main())
