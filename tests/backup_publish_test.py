"""Independent SQLite/filesystem primitives used by managed backups (not Rust IPC)."""
import os, pathlib, sqlite3, tempfile, unittest, shutil
ROOT=pathlib.Path(__file__).resolve().parents[1]
class BackupPublish(unittest.TestCase):
 def test_validated_snapshot_is_published_without_overwriting(self):
  with tempfile.TemporaryDirectory() as tmp:
   p=pathlib.Path(tmp);db=sqlite3.connect(p/'live.db');db.execute('CREATE TABLE payload(body TEXT)');db.execute("INSERT INTO payload VALUES('private')");db.commit()
   stage=p/'.snapshot-test.sqlite3';final=p/'CVStudio-auto-test.sqlite3';db.execute('VACUUM INTO ?',(str(stage),));db.close()
   check=sqlite3.connect(stage);self.assertEqual(check.execute('PRAGMA quick_check').fetchone()[0],'ok');check.close();os.link(stage,final)
   with self.assertRaises(FileExistsError):os.link(stage,final)
   stage.unlink();self.assertTrue(final.exists());self.assertEqual(sqlite3.connect(final).execute('SELECT body FROM payload').fetchone()[0],'private')
 def test_streamed_snapshot_can_exceed_external_ipc_limit(self):
  with tempfile.TemporaryDirectory() as tmp:
   p=pathlib.Path(tmp);source=p/'source.sqlite3';stage=p/'.restore.sqlite3';db=sqlite3.connect(source);db.execute('CREATE TABLE payload(body BLOB)');db.execute('INSERT INTO payload VALUES(zeroblob(?))',(33*1024*1024,));db.commit();db.close();self.assertGreater(source.stat().st_size,32*1024*1024)
   with source.open('rb') as src,stage.open('xb') as dst:shutil.copyfileobj(src,dst,1024*1024)
   self.assertEqual(source.stat().st_size,stage.stat().st_size);db=sqlite3.connect(stage);self.assertEqual(db.execute('PRAGMA quick_check').fetchone()[0],'ok');self.assertEqual(db.execute('SELECT length(body) FROM payload').fetchone()[0],33*1024*1024);db.close()
if __name__=='__main__':unittest.main()
