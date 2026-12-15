"""Independent archive and SQLite primitives; native Rust functions have separate unit tests."""
import pathlib, sqlite3, tempfile, unittest, zipfile, shutil

class ZipBackup(unittest.TestCase):
 def test_single_database_archive_round_trip(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp); source=root/'source.db'; dest=root/'restored.db'; archive=root/'backup.zip'
   db=sqlite3.connect(source); db.execute('create table records(value text)'); db.execute('insert into records values (?)',('Información privada',)); db.commit(); db.close()
   with zipfile.ZipFile(archive,'x',compression=zipfile.ZIP_DEFLATED) as z: z.write(source,'cvstudio.sqlite3')
   with zipfile.ZipFile(archive) as z:
    self.assertEqual(z.namelist(),['cvstudio.sqlite3']); self.assertIsNone(z.testzip())
    with z.open('cvstudio.sqlite3') as src,dest.open('xb') as out: shutil.copyfileobj(src,out)
   self.assertEqual(dest.read_bytes(),source.read_bytes()); db=sqlite3.connect(dest); self.assertEqual(db.execute('pragma quick_check').fetchone()[0],'ok');self.assertEqual(db.execute('select value from records').fetchone()[0],'Información privada'); db.close()
 def test_cleanup_verified_temp_preserves_final_hard_link(self):
  import os,hashlib
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp); stage=root/'.cvstudio-test-v.tmp'; final=root/'CV_Visual.pdf';stage.write_bytes(b'%PDF-example');os.link(stage,final)
   expected=hashlib.sha256(stage.read_bytes()).digest();self.assertEqual(hashlib.sha256(final.read_bytes()).digest(),expected);stage.unlink();self.assertTrue(final.exists());self.assertEqual(hashlib.sha256(final.read_bytes()).digest(),expected)
if __name__=='__main__':unittest.main()
