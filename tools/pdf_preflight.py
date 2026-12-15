#!/usr/bin/env python3
"""Local, independent PDF inspection. Never uploads files, extracts attachments to disk, or runs PDF actions.
Run in a disposable, offline environment for untrusted PDFs. Requires pypdf and PyMuPDF.
"""
import argparse, json, hashlib, re
from pathlib import Path
from pypdf import PdfReader
import fitz

def inspect(path):
    if path.stat().st_size > 25*1024*1024:
        raise ValueError('PDF exceeds 25 MiB')
    reader = PdfReader(path, strict=True)
    if reader.is_encrypted:
        raise ValueError('Encrypted PDF')
    if len(reader.pages)>100:
        raise ValueError('Too many pages')
    root = reader.trailer['/Root']; info = reader.metadata or {}
    def obj(value): return value.get_object() if hasattr(value, "get_object") else (value if value is not None else {})
    names = obj(root.get('/Names')); attachments=[]
    def walk(tree, depth=0):
        if depth>20: raise ValueError('Names tree too deep')
        tree=obj(tree)
        for name, spec in zip(tree.get('/Names',[])[::2],tree.get('/Names',[])[1::2]):
            spec=obj(spec); ef=obj(spec.get('/EF')); stream=obj(ef.get('/F')); params=obj(stream.get('/Params'))
            attachments.append({'name':str(name),'mime':str(stream.get('/Subtype','')),'relationship':str(spec.get('/AFRelationship','')),'declared_size':params.get('/Size')})
        for child in tree.get('/Kids',[]): walk(child,depth+1)
    if names.get('/EmbeddedFiles'): walk(names['/EmbeddedFiles'])
    fonts={}; images=set(); seen=set()
    def resources(res, depth=0):
        if depth>24: raise ValueError('Resource nesting too deep')
        res=obj(res)
        for key,ref in obj(res.get('/Font')).items():
            font=obj(ref); desc=font.get('/DescendantFonts'); fd=obj(obj(desc[0] if desc else font).get('/FontDescriptor'))
            name=str(font.get('/BaseFont',key)); fonts[name]={'embedded':any(k in fd for k in ('/FontFile','/FontFile2','/FontFile3')),'to_unicode':'/ToUnicode' in font}
        for ref in obj(res.get('/XObject')).values():
            identity=getattr(ref,'idnum',None); x=obj(ref)
            if identity is not None and identity in seen: continue
            if identity is not None: seen.add(identity)
            if x.get('/Subtype')=='/Image': images.add(identity if identity is not None else id(x))
            if x.get('/Subtype')=='/Form': resources(x.get('/Resources'),depth+1)
    annotations=0; actions=[]; signature_fields=[]
    for key in ('/OpenAction','/AA','/AcroForm','/Collection'):
        if key in root: actions.append(key)
    if '/JavaScript' in names: actions.append('/JavaScript')
    for page in reader.pages:
        resources(page.get('/Resources')); ann=obj(page.get('/Annots',[]));annotations+=len(ann)
        if '/AA' in page: actions.append('page AA')
        for ref in ann:
            a=obj(ref); action=obj(a.get('/A'))
            if '/AA' in a or action and action.get('/S')!='/URI': actions.append('annotation action')
    for key,field in (reader.get_fields() or {}).items():
        if field.get('/FT')=='/Sig': signature_fields.append(str(key))
    text1='\n'.join(p.extract_text() or '' for p in reader.pages)
    with fitz.open(path) as doc:
        text2='\n'.join(p.get_text(sort=False) for p in doc)
        text_geometry='\n'.join(p.get_text(sort=True) for p in doc)
        pages=[{'width':round(p.rect.width,2),'height':round(p.rect.height,2),'rotation':p.rotation} for p in doc]
    def norm(text):
        import unicodedata
        return re.sub(r'\s+',' ',unicodedata.normalize('NFKC',text)).strip()
    return {'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'bytes':path.stat().st_size,'pdf_header':reader.pdf_header,'pages':pages,'producer':str(info.get('/Producer','')),'creator':str(info.get('/Creator','')),'language':str(root.get('/Lang','')),'xmp':'/Metadata' in root,'tag_tree':'/StructTreeRoot' in root,'attachments':attachments,'associated_files':len(obj(root.get('/AF',[]))),'fonts':fonts,'images':len(images),'annotations':annotations,'signature_fields':signature_fields,'active_features':sorted(set(actions)),'extraction':{'pypdf_chars':len(text1),'mupdf_chars':len(text2),'normalized_engines_equal':norm(text1)==norm(text2),'normalized_geometric_equal':norm(text2)==norm(text_geometry)},'texts':{'pypdf':text1,'mupdf':text2,'geometric':text_geometry}}

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('pdf',type=Path);parser.add_argument('--ats',action='store_true');parser.add_argument('--include-text',action='store_true');parser.add_argument('--reference',type=Path,help='Optional independently downloaded reference PDF. Compare structural properties, not certification.');args=parser.parse_args()
    report=inspect(args.pdf);errors=[]
    if args.ats:
        for key in ('attachments','associated_files','images','annotations','active_features','signature_fields'):
            if report[key]: errors.append(key)
        if not report['fonts'] or any(not f['embedded'] or not f['to_unicode'] for f in report['fonts'].values()): errors.append('font embedding or ToUnicode')
        if not report['texts']['mupdf'].strip(): errors.append('no text')
    if not args.include_text: report.pop('texts')
    if args.reference:
        ref=inspect(args.reference);ref.pop('texts');report['reference']=ref
    report['ats_structural_errors']=errors;print(json.dumps(report,indent=2,ensure_ascii=False,default=str));return bool(errors)
if __name__=='__main__': raise SystemExit(main())
