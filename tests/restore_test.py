"""SQLite-level verification of schema migrations and restore; not an IPC/Rust test."""
import pathlib, sqlite3, tempfile, unittest, re
ROOT=pathlib.Path(__file__).resolve().parents[1]
M=ROOT/'src-tauri'/'migrations'
RUST=(ROOT/'src-tauri'/'src'/'backups.rs').read_text()
TABLES=re.findall(r'\("(documents|revisions|drafts|export_records|profiles|trash_dates)","([a-z_,]+)"\)',RUST.split('fn managed_dir')[0])
def schema(conn):
 return conn.execute("SELECT type,name,tbl_name,coalesce(sql,'') FROM sqlite_master WHERE name NOT GLOB 'sqlite_*' ORDER BY type,name").fetchall()
def migrate(conn, version=6):
 current=conn.execute('PRAGMA user_version').fetchone()[0]
 for n in range(current+1,version+1):conn.executescript((M/f'{n:03}.sql').read_text())
def open_db(path):
 db=sqlite3.connect(path);db.execute('PRAGMA foreign_keys=ON');return db
def populate(db,key):
 db.execute('INSERT INTO documents VALUES(?,1,?,\'now\',0)',(key,key));db.execute('INSERT INTO revisions VALUES(?,1,?,\'now\')',(key,key));db.execute('INSERT INTO drafts VALUES(?,1,?,\'now\')',(key,key));db.execute("INSERT INTO export_records VALUES(?,?,?,'v','a','dir','base','complete','now')",(key,key,key));db.execute("INSERT INTO profiles VALUES(1,?,'now')",(key,));db.commit()
def replace(db,path,fail=False):
 db.execute('ATTACH DATABASE ? AS incoming',(str(path),))
 try:
  db.execute('BEGIN IMMEDIATE')
  for table,_ in reversed(TABLES):db.execute(f'DELETE FROM main.{table}')
  for table,cols in TABLES:
   db.execute(f'INSERT INTO main.{table}({cols}) SELECT {cols} FROM incoming.{table}')
   if fail and table=='revisions':raise RuntimeError('simulated failure')
  assert db.execute('PRAGMA foreign_key_check').fetchall()==[]
  db.commit()
 except BaseException:db.rollback();raise
 finally:db.execute('DETACH DATABASE incoming')
class Restore(unittest.TestCase):
 def test_v1_v2_migrations_and_exact_schema(self):
  expected=sqlite3.connect(':memory:');migrate(expected)
  for version in (1,2,3,4,5):
   with self.subTest(version=version):
    db=sqlite3.connect(':memory:');migrate(db,version);db.execute("INSERT INTO documents VALUES('id',1,'{}','now',0)");db.commit();migrate(db);self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0],6);self.assertEqual(schema(db),schema(expected));self.assertEqual(db.execute('SELECT id FROM documents').fetchone()[0],'id');db.close()
  expected.close()
 def test_creation_upgrade_revokes_previous_text_only_grants(self):
  db=sqlite3.connect(':memory:');migrate(db,5);populate(db,'old')
  db.execute('INSERT INTO mcp_edit_grants VALUES(?,?,?)',('old','grant','a'*64));db.commit()
  migrate(db);self.assertEqual(db.execute('SELECT count(*) FROM mcp_edit_grants').fetchone()[0],0)
  self.assertEqual(db.execute('SELECT id FROM documents').fetchone()[0],'old');db.close()
 def test_snapshot_schema_and_transactional_restore(self):
  self.assertEqual(len(TABLES),6)
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp);live=open_db(root/'live.sqlite');migrate(live);populate(live,'old');live.execute('PRAGMA journal_mode=WAL')
   source=open_db(root/'source.sqlite');migrate(source);populate(source,'new');backup=root/'source-backup.sqlite';source.execute('VACUUM INTO ?',(str(backup),));source.close()
   old=root/'safety.sqlite';live.execute('VACUUM INTO ?',(str(old),));pre=open_db(old);self.assertEqual(schema(pre),schema(live));self.assertEqual(pre.execute('SELECT id FROM documents').fetchone()[0],'old');pre.close()
   check=open_db(backup);self.assertEqual(schema(check),schema(live));self.assertEqual(check.execute('PRAGMA quick_check').fetchone()[0],'ok');check.close()
   with self.assertRaises(RuntimeError):replace(live,backup,True)
   self.assertEqual(live.execute('SELECT id FROM documents').fetchone()[0],'old');self.assertEqual(live.execute('SELECT body FROM profiles').fetchone()[0],'old')
   replace(live,backup);self.assertEqual(live.execute('SELECT id FROM documents').fetchone()[0],'new');self.assertEqual(live.execute('SELECT body FROM profiles').fetchone()[0],'new');self.assertEqual(live.execute('SELECT snapshot FROM export_records').fetchone()[0],'new');self.assertEqual(live.execute('SELECT body FROM drafts').fetchone()[0],'new');self.assertEqual(live.execute('PRAGMA foreign_key_check').fetchall(),[]);live.close()
 def test_schema_tampering_changes_expected_signature(self):
  good=sqlite3.connect(':memory:');bad=sqlite3.connect(':memory:');migrate(good);migrate(bad);bad.execute('CREATE TRIGGER unexpected AFTER INSERT ON documents BEGIN DELETE FROM profiles; END;');self.assertNotEqual(schema(good),schema(bad));good.close();bad.close()
 def test_restoring_a_document_does_not_restore_its_editing_grant(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp)
   live=open_db(root/'live.sqlite');migrate(live);populate(live,'same')
   source=open_db(root/'source.sqlite');migrate(source);populate(source,'same')
   for db in (live,source):
    db.execute('INSERT INTO mcp_edit_grants VALUES(?,?,?)',('same','grant','a'*64))
    db.commit()
   source.close()
   replace(live,root/'source.sqlite')
   self.assertEqual(live.execute('SELECT count(*) FROM mcp_edit_grants').fetchone()[0],0)
   live.close()
if __name__=='__main__':unittest.main()
