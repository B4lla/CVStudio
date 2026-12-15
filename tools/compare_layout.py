#!/usr/bin/env python3
"""Compare a locally exported CV to a reference with exactly the same synthetic content.
No network. Optional images are saved only if --images is supplied.
"""
import argparse,json
from pathlib import Path
import fitz
from PIL import Image,ImageChops

def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('reference',type=Path);p.add_argument('candidate',type=Path);p.add_argument('--images',type=Path);p.add_argument('--dpi',type=int,default=144,choices=[72,144,200]);a=p.parse_args()
 with fitz.open(a.reference) as ref,fitz.open(a.candidate) as cand:
  if max(len(ref),len(cand))>100:raise ValueError('Too many pages')
  reports=[]
  if a.images:a.images.mkdir(parents=True,exist_ok=True)
  for i in range(min(len(ref),len(cand))):
   x,y=ref[i],cand[i];r=x.get_pixmap(dpi=a.dpi,alpha=False,colorspace=fitz.csRGB);s=y.get_pixmap(dpi=a.dpi,alpha=False,colorspace=fitz.csRGB)
   row={'page':i+1,'reference_size_pt':list(x.rect)[2:],'candidate_size_pt':list(y.rect)[2:]}
   if (r.width,r.height)==(s.width,s.height):
    ri=Image.frombytes('RGB',(r.width,r.height),r.samples);si=Image.frombytes('RGB',(s.width,s.height),s.samples);diff=ImageChops.difference(ri,si);channels=diff.split();maxdiff=ImageChops.lighter(ImageChops.lighter(channels[0],channels[1]),channels[2]);hist=maxdiff.histogram();row['pixels_changed_over_16_pct']=round(100*sum(hist[17:])/(r.width*r.height),4);row['diff_bbox_px']=maxdiff.point(lambda v:255 if v>16 else 0).getbbox()
    if a.images:ri.save(a.images/f'{i+1:03}-reference.png');si.save(a.images/f'{i+1:03}-candidate.png');diff.save(a.images/f'{i+1:03}-diff.png')
   else:row['size_mismatch']=True
   reports.append(row)
  print(json.dumps({'reference_pages':len(ref),'candidate_pages':len(cand),'pages':reports,'warning':'Pixel differences are diagnostic, not official conformance; use identical content and manual visual inspection.'},indent=2))
if __name__=='__main__':main()
