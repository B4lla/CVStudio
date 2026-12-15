import sqlite3, tempfile, pathlib, unittest, json
ROOT=pathlib.Path(__file__).resolve().parents[1]
M=ROOT/'src-tauri'/'migrations'
class Storage(unittest.TestCase):
 def test_migration_and_backup(self):
  with tempfile.TemporaryDirectory() as d:
   db=sqlite3.connect(pathlib.Path(d)/'data.sqlite'); db.execute('PRAGMA foreign_keys=ON');db.execute('PRAGMA journal_mode=WAL')
   db.executescript((M/'001.sql').read_text());db.execute("INSERT INTO documents VALUES('id',1,'{}','now',0)");db.execute("INSERT INTO revisions VALUES('id',1,'{}','now')");db.commit()
   db.executescript((M/'002.sql').read_text());self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0],2);self.assertEqual(db.execute('SELECT revision FROM documents').fetchone()[0],1)
   db.execute("INSERT INTO drafts VALUES('id',1,'{}','now')");db.execute("INSERT INTO export_records VALUES('e','id','{}','v','a','dir','base','pending','now')");db.commit()
   self.assertIsNone(db.execute("SELECT snapshot FROM export_records WHERE status='complete' AND ats_hash='a'").fetchone());db.execute("UPDATE export_records SET status='complete' WHERE id='e'");db.commit();self.assertEqual(db.execute("SELECT snapshot FROM export_records WHERE status='complete' AND ats_hash='a'").fetchone()[0],'{}')
   backup=pathlib.Path(d)/'backup.sqlite';db.execute('VACUUM INTO ?',(str(backup),));copy=sqlite3.connect(backup);self.assertEqual(copy.execute('PRAGMA quick_check').fetchone()[0],'ok');self.assertEqual(copy.execute('SELECT count(*) FROM drafts').fetchone()[0],1);self.assertEqual(copy.execute('SELECT count(*) FROM export_records').fetchone()[0],1);copy.close()
   db.execute("DELETE FROM documents WHERE id='id'");self.assertEqual(db.execute('SELECT count(*) FROM revisions').fetchone()[0],0);db.close()
if __name__=='__main__':unittest.main()
