import sys,tempfile,unittest
from pathlib import Path
from reportlab.pdfgen import canvas
from pypdf import PdfWriter
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from pdf_preflight import inspect
class PreflightTest(unittest.TestCase):
    def test_extract_and_report_nonembedded_font(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'fixture.pdf';c=canvas.Canvas(str(p),pagesize=(595.28,841.89));c.drawString(40,780,'Synthetic test resume');c.save()
            info=inspect(p);self.assertEqual(len(info['pages']),1);self.assertIn('Synthetic test resume',info['texts']['mupdf']);self.assertTrue(any(not f['embedded'] for f in info['fonts'].values()));self.assertFalse(info['attachments'])
    def test_attachment_detection(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'attached.pdf';w=PdfWriter();w.add_blank_page(595.28,841.89);w.add_attachment('attachment.xml',b'<Candidate/>');w.write(p)
            info=inspect(p);self.assertEqual(info['attachments'][0]['name'],'attachment.xml')
if __name__=='__main__':unittest.main()
