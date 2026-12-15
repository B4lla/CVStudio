"""Independent checks of the SQL and filesystem primitives; not Rust IPC tests."""
import unittest, sqlite3, pathlib, tempfile, hashlib, os
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Maintenance(unittest.TestCase):
 def test_prune_preserves_current_other_cv_and_export_snapshot(self):
  conn=sqlite3.connect(':memory:');conn.execute('PRAGMA foreign_keys=ON')
  for file in sorted((ROOT/'src-tauri'/'migrations').glob('*.sql')):conn.executescript(file.read_text())
  for ident in ('a','b'):
   conn.execute('INSERT INTO documents VALUES(?,5,?,?,0)',(ident,'{}','now'))
   conn.executemany('INSERT INTO revisions VALUES(?,?,?,?)',[(ident,n,'{}','now') for n in range(1,6)])
  conn.execute("INSERT INTO export_records VALUES('e','a','snapshot','v','a','dir','base','complete','now')")
  conn.execute('DELETE FROM revisions WHERE document_id=?1 AND revision<>?2 AND revision NOT IN (SELECT revision FROM revisions WHERE document_id=?1 ORDER BY revision DESC LIMIT ?3)',('a',5,2))
  self.assertEqual(conn.execute("SELECT revision FROM revisions WHERE document_id='a' ORDER BY revision").fetchall(),[(4,),(5,)])
  self.assertEqual(conn.execute("SELECT COUNT(*) FROM revisions WHERE document_id='b'").fetchone()[0],5)
  self.assertEqual(conn.execute('SELECT snapshot FROM export_records').fetchone()[0],'snapshot');conn.close()
 def test_hardlink_no_clobber_and_hash(self):
  with tempfile.TemporaryDirectory() as directory:
   p=pathlib.Path(directory);tmp=p/'temp';dst=p/'final';tmp.write_bytes(b'%PDF-test');expected=hashlib.sha256(tmp.read_bytes()).digest();os.link(tmp,dst)
   self.assertEqual(hashlib.sha256(dst.read_bytes()).digest(),expected)
   other=p/'other';other.write_bytes(b'%PDF-other')
   with self.assertRaises(FileExistsError):os.link(other,dst)
   self.assertEqual(hashlib.sha256(dst.read_bytes()).digest(),expected)
   tmp.unlink();self.assertEqual(dst.read_bytes(),b'%PDF-test')
if __name__=='__main__':unittest.main()
