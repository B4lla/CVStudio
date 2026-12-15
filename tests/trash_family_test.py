"""SQLite primitives and rollback checks; not Rust IPC execution."""
import unittest, sqlite3, pathlib, json
ROOT=pathlib.Path(__file__).resolve().parents[1]
class TrashFamily(unittest.TestCase):
 def setUp(self):
  self.db=sqlite3.connect(':memory:');self.db.execute('PRAGMA foreign_keys=ON')
  for p in sorted((ROOT/'src-tauri/migrations').glob('*.sql')):self.db.executescript(p.read_text())
 def tearDown(self):self.db.close()
 def add(self,id,trash=0,body=None):
  self.db.execute('INSERT INTO documents VALUES(?,1,?,?,?)',(id,json.dumps(body or {}),'now',trash));self.db.execute('INSERT INTO revisions VALUES(?,1,?,?)',(id,'{}','now'))
 def test_prune_protects_legacy_recent_drafts_and_pending_exports(self):
  for id in ('old','recent','legacy','draft','pending','active'):self.add(id,int(id!='active'))
  for id in ('old','draft','pending'):self.db.execute('INSERT INTO trash_dates VALUES(?,?)',(id,'2025-01-01T00:00:00.000Z'))
  self.db.execute("INSERT INTO trash_dates VALUES('recent','2026-01-01T00:00:00.000Z')")
  self.db.execute("INSERT INTO drafts VALUES('draft',1,'{}','now')");self.db.execute("INSERT INTO export_records VALUES('e','pending','{}','v','a','dir','base','pending','now')")
  sql=(ROOT/'src-tauri/src/maintenance.rs').read_text().split('let mut q=tx.prepare("SELECT d.id')[1].split('").map_err')[0]
  ids=self.db.execute('SELECT d.id'+sql,('2025-12-01T00:00:00.000Z',)).fetchall();self.assertEqual(ids,[('old',)])
  self.db.execute("DELETE FROM documents WHERE id='old'");self.assertFalse(self.db.execute("SELECT 1 FROM trash_dates WHERE document_id='old'").fetchone());self.assertFalse(self.db.execute("SELECT 1 FROM revisions WHERE document_id='old'").fetchone())
 def test_family_transaction_rolls_back_parent_when_child_conflicts(self):
  self.add('parent');self.add('collision');self.db.commit()
  with self.assertRaises(sqlite3.IntegrityError):
   with self.db:
    self.db.execute("UPDATE documents SET revision=2,body=? WHERE id='parent'",(json.dumps({'family':{'id':'g','primary':True}}),));self.db.execute("INSERT INTO revisions VALUES('parent',2,'{}','now')");self.add('collision')
  self.assertEqual(self.db.execute("SELECT revision FROM documents WHERE id='parent'").fetchone()[0],1);self.assertEqual(self.db.execute("SELECT COUNT(*) FROM revisions WHERE document_id='parent'").fetchone()[0],1)
 def test_primary_query_includes_trashed_primary(self):
  self.add('parent',1,{'family':{'id':'g','primary':True}});self.add('child',0,{'family':{'id':'g','primary':False}})
  found=self.db.execute("SELECT id,trashed FROM documents WHERE id<>?1 AND json_extract(body,'$.family.id')=?2 AND json_extract(body,'$.family.primary')=1",('child','g')).fetchall();self.assertEqual(found,[('parent',1)])
