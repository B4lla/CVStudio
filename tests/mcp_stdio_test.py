"""Integration checks for both local MCP modes of the compiled Windows app."""
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import tempfile
import unittest
import uuid


TAURI = Path(__file__).resolve().parents[1] / "src-tauri"
EXE = Path(os.environ.get("CVSTUDIO_TEST_EXE", str(TAURI / "target/release/cv-studio.exe")))


def request(method, params=None, request_id=1):
    message = {"jsonrpc": "2.0", "id": request_id, "method": method}
    if params is not None:
        message["params"] = params
    return message


def call(name, arguments=None, request_id=1):
    return request("tools/call", {"name": name, "arguments": arguments or {}}, request_id)


def unpack(response):
    return json.loads(response["result"]["content"][0]["text"])


@unittest.skipUnless(os.name == "nt" and EXE.is_file(), "Requires a Windows release build")
class McpStdioTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.path = Path(self.directory.name) / "Example CV.cvai"
        self.context = {
            "format": "cvstudio-ai", "version": 1, "locale": "es-ES",
            "sections": [
                {"title": f"Sección {i}", "text": "Ñ😀" * 800}
                for i in range(1, 13)
            ],
        }
        self.save_context()

    def save_context(self):
        self.path.write_text(json.dumps(self.context, ensure_ascii=False), encoding="utf-8")

    def run_server(self, messages, path=None, mode="--mcp"):
        wire = "".join(json.dumps(message) + "\n" for message in messages).encode()
        return subprocess.run(
            [str(EXE), mode, str(path or self.path)],
            input=wire, capture_output=True, timeout=15, creationflags=subprocess.CREATE_NO_WINDOW,
        )

    def test_stdio_lists_two_read_only_tools_and_pages_unicode_content(self):
        run = self.run_server([
            request("tools/list", request_id=1),
            request("initialize", {"protocolVersion": "2025-11-25"}, request_id=2),
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            request("tools/list", request_id=3),
            call("cv_index", request_id=4),
            call("cv_index", {"offset": 10}, request_id=5),
            call("cv_read", {"section": 1, "limit": 1, "offset": 1}, request_id=6),
            call("cv_read", {"section": 1}, request_id=7),
        ])
        self.assertEqual((run.returncode, run.stderr), (0, b""))
        results = {r["id"]: r for r in map(json.loads, run.stdout.splitlines())}
        self.assertEqual(len(results), 7)
        self.assertEqual(results[1]["error"]["code"], -32002)
        self.assertEqual(results[2]["result"]["protocolVersion"], "2025-11-25")
        tools = results[3]["result"]["tools"]
        self.assertEqual([tool["name"] for tool in tools], ["cv_index", "cv_read"])
        self.assertTrue(all(tool["annotations"]["readOnlyHint"] for tool in tools))
        index = unpack(results[4])
        self.assertEqual(index["next"], 10)
        self.assertEqual(len(index["sections"]), 10)
        self.assertNotIn("text", index["sections"][0])
        self.assertEqual(unpack(results[5])["sections"][0]["id"], 11)
        self.assertEqual(unpack(results[6])["text"], "😀")
        self.assertEqual(unpack(results[6])["next"], 2)
        self.assertEqual(len(unpack(results[7])["text"]), 1200)

    def test_stdio_rejects_file_arguments_over_limit_and_private_project_envelopes(self):
        self.path.write_text('{"format":"cvstudio","document":{"private":"DO_NOT_RETURN"}}', encoding="utf-8")
        run = self.run_server([
            request("initialize", {"protocolVersion": "2025-11-25"}, request_id=1),
            call("cv_read", {"section": 1, "path": str(self.path)}, request_id=2),
            call("cv_read", {"section": 1, "limit": 2401}, request_id=3),
            call("cv_read", {"section": 1}, request_id=4),
            call("write_file", request_id=5),
        ])
        self.assertEqual(run.returncode, 0)
        self.assertNotIn(b"DO_NOT_RETURN", run.stdout)
        results = {r["id"]: r for r in map(json.loads, run.stdout.splitlines())}
        self.assertEqual(results[2]["error"]["code"], -32602)
        self.assertEqual(results[3]["error"]["code"], -32602)
        self.assertTrue(results[4]["result"]["isError"])
        self.assertEqual(results[5]["error"]["code"], -32602)
        self.assertNotEqual(self.run_server([], self.path.with_suffix(".cv")).returncode, 0)

    def test_create_from_blank_cv_and_reuse_live_link(self):
        root = Path(self.directory.name)
        db = sqlite3.connect(root / "cvstudio.sqlite3")
        self.addCleanup(db.close)
        db.execute("PRAGMA foreign_keys=ON")
        for migration in sorted((TAURI / "migrations").glob("*.sql")):
            db.executescript(migration.read_text(encoding="utf-8"))
        document_id, grant, token = str(uuid.uuid4()), uuid.uuid4(), uuid.uuid4()
        date = "2026-12-15T00:00:00.000Z"
        blank = {
            "id": document_id, "schemaVersion": 1, "revision": 1,
            "displayName": "Nuevo CV", "locale": "es-ES",
            "createdAt": date, "updatedAt": date,
            "personal": {**dict.fromkeys(("fullName", "headline", "email", "phone",
                "city", "country", "address", "nationality", "workPermit"), ""), "links": []},
            "summary": "", "sections": [],
            "templates": {"visual": "europass-style-v1", "ats": "ats-v1"},
            "settings": {"visualDensity": "normal", "manualBreaks": []},
            "tags": [], "favorite": False, "archived": False,
        }
        with db:
            row = (document_id, 1, json.dumps(blank), date)
            db.execute("INSERT INTO documents VALUES (?,?,?,?,0)", row)
            db.execute("INSERT INTO revisions VALUES (?,?,?,?)", row)
            db.execute("INSERT INTO mcp_edit_grants VALUES (?,?,?)",
                (document_id, str(grant), hashlib.sha256(token.bytes).hexdigest()))
        link = root / "mcp" / f"{grant}.cvlink"
        link.parent.mkdir()
        link.write_text(str(token), encoding="utf-8")
        original_link = link.read_bytes()

        def run_live(*messages):
            run = self.run_server([
                request("initialize", {"protocolVersion": "2025-11-25"}, request_id=0),
                *messages
            ], link, "--mcp-edit")
            self.assertEqual((run.returncode, run.stderr), (0, b""))
            return {r["id"]: r for r in map(json.loads, run.stdout.splitlines())}

        kinds = {
            "experience": {"position": "Developer", "company": "Example", "dates": {"start": {"year": 2024, "month": 2}, "current": True}},
            "internship": {"position": "Intern", "company": "Example"},
            "education": {"qualification": "DAW", "institution": "Centro", "dates": {"start": {"year": 2022}, "end": {"year": 2024}, "current": False}},
            "certification": {"title": "Certificate"}, "course": {"title": "Course"},
            "technicalSkill": {"title": "Python", "technologies": ["SQL"]},
            "softSkill": {"title": "Teamwork"}, "language": {"title": "English", "level": "B2"},
            "project": {"title": "Project", "technologies": ["Rust"]},
            "award": {"title": "Award"}, "volunteer": {"organization": "Group"},
            "publication": {"title": "Article"}, "event": {"title": "Conference"},
            "affiliation": {"organization": "Association"}, "reference": {"title": "Reference"},
            "additional": {"title": "Additional"}, "custom": {"title": "Custom", "bullets": ["Item"]},
        }
        first = run_live(
            request("tools/list", request_id=1), call("cv_index", request_id=2),
            call("cv_read", {"section": 1}, request_id=3),
            call("cv_update", {"revision": 1, "changes": [{"target": "summary", "value": "Initial summary"}]}, request_id=4),
            call("cv_create", {"revision": 2, "personal": {"fullName": "Test Name", "headline": "Developer", "email": "test@example.test"},
                "sections": [{"kind": kind, "entries": [{"fields": fields}]} for kind, fields in kinds.items()]}, request_id=5),
            call("cv_index", request_id=6),
            call("cv_create", {"revision": 2, "tags": ["stale"]}, request_id=7),
        )
        self.assertIn("cv_create", [tool["name"] for tool in first[1]["result"]["tools"]])
        initial = unpack(first[2])
        self.assertEqual(initial["revision"], 1)
        self.assertTrue(initial["creationAvailable"])
        self.assertFalse(initial["hasProfessionalSections"])
        self.assertEqual(initial["sections"], [{"id": 1, "title": "profile"}])
        self.assertEqual(unpack(first[4]), {"revision": 2, "updated": 1})
        created = unpack(first[5])
        self.assertEqual(created["revision"], 3)
        self.assertEqual(len(created["sectionsCreated"]), 17)
        self.assertEqual(len(created["entriesCreated"]), 17)
        self.assertEqual(unpack(first[6])["revision"], 3)
        self.assertIn("REVISION_CONFLICT", first[7]["result"]["content"][0]["text"])
        self.assertEqual(link.read_bytes(), original_link)
        project = next(x for x in created["sectionsCreated"] if x["kind"] == "project")
        second = run_live(call("cv_index", request_id=1), call("cv_create", {
            "revision": 3, "sections": [{"kind": "project", "sectionId": project["sectionId"],
                "entries": [{"fields": {"title": "Second project"}}]}]}, request_id=2))
        self.assertEqual(unpack(second[1])["revision"], 3)
        self.assertEqual(unpack(second[2])["revision"], 4)
        self.assertEqual(link.read_bytes(), original_link)
        revision, raw = db.execute("SELECT revision,body FROM documents WHERE id=?", (document_id,)).fetchone()
        saved = json.loads(raw)
        self.assertEqual(revision, 4)
        self.assertEqual(saved["personal"]["fullName"], "Test Name")
        self.assertEqual(saved["summary"], "Initial summary")
        self.assertEqual(len(saved["sections"]), 17)
        self.assertEqual(sum(len(section["entries"]) for section in saved["sections"]), 18)
        self.assertEqual(db.execute("SELECT revision FROM revisions WHERE document_id=? ORDER BY revision",
            (document_id,)).fetchall(), [(1,), (2,), (3,), (4,)])
        with db:
            db.execute("DELETE FROM mcp_edit_grants WHERE document_id=?", (document_id,))
        rejected = run_live(call("cv_create", {"revision": 4, "tags": ["revoked"]}))
        self.assertTrue(rejected[1]["result"]["isError"])
        self.assertEqual(db.execute("SELECT revision,body FROM documents WHERE id=?", (document_id,)).fetchone(), (revision, raw))

        # Also exercise cv_create as the very first write on a completely empty CV.
        direct_id, direct_grant, direct_token = str(uuid.uuid4()), uuid.uuid4(), uuid.uuid4()
        fresh = dict(blank, id=direct_id)
        with db:
            row = (direct_id, 1, json.dumps(fresh), date)
            db.execute("INSERT INTO documents VALUES (?,?,?,?,0)", row)
            db.execute("INSERT INTO revisions VALUES (?,?,?,?)", row)
            db.execute("INSERT INTO mcp_edit_grants VALUES (?,?,?)",
                (direct_id, str(direct_grant), hashlib.sha256(direct_token.bytes).hexdigest()))
        direct_link = root / "mcp" / f"{direct_grant}.cvlink"
        direct_link.write_text(str(direct_token), encoding="utf-8")
        run = self.run_server([
            request("initialize", {"protocolVersion": "2025-11-25"}, request_id=0),
            call("cv_create", {"revision": 1, "personal": {"fullName": "Fresh Name"},
                "summary": "First summary", "sections": [
                    {"kind": "experience", "entries": [{"fields": kinds["experience"]}]},
                    {"kind": "education", "entries": [{"fields": kinds["education"]}]},
                    {"kind": "project", "entries": [{"fields": kinds["project"]}]},
                ]}, request_id=1),
        ], direct_link, "--mcp-edit")
        self.assertEqual((run.returncode, run.stderr), (0, b""))
        results = {r["id"]: r for r in map(json.loads, run.stdout.splitlines())}
        self.assertEqual(results[0]["result"]["serverInfo"]["version"], "0.13.0")
        self.assertEqual(unpack(results[1])["revision"], 2)
        direct = json.loads(db.execute("SELECT body FROM documents WHERE id=?", (direct_id,)).fetchone()[0])
        self.assertEqual(direct["personal"]["fullName"], "Fresh Name")
        self.assertEqual(direct["summary"], "First summary")
        self.assertEqual([s["kind"] for s in direct["sections"]], ["experience", "education", "project"])
        experience = direct["sections"][0]
        education = direct["sections"][1]
        def run_direct(*messages):
            run = self.run_server([request("initialize", {"protocolVersion": "2025-11-25"}, request_id=0), *messages],
                                  direct_link, "--mcp-edit")
            self.assertEqual((run.returncode, run.stderr), (0, b""))
            return {r["id"]: r for r in map(json.loads, run.stdout.splitlines())}

        result = run_direct(call("cv_create", {"revision": 2,
            "personal": {"nameParts": {"given": "Fresh", "family": "Name"}, "email": "private-marker@example.test"},
            "fillEntries": [{"entryId": education["entries"][0]["id"], "kind": "education",
                "fields": {"dates": {"start": {"year": 2022, "month": 9}, "current": False},
                           "grade": "9.5", "eqfLevel": "5"}}],
            "sections": [{"kind": "certification", "entries": [
                {"fields": {"title": "Certificate", "credentialId": "CREDENTIAL-42", "url": "https://example.test/credential/42"}},
                {"fields": {"title": "ATS only", "url": "https://example.test/credential?token=DO_NOT_RETURN"},
                    "visibility": {"enabled": True, "visual": False}},
                {"fields": {"title": "Hidden marker"}, "visibility": {"enabled": False}}
            ]}]}, request_id=1))
        created = unpack(result[1])
        self.assertEqual(created["revision"], 3)
        self.assertEqual(created["entriesCreated"][0]["outputs"], {"visual": True, "europass": True, "ats": True})
        self.assertEqual(created["entriesCreated"][1]["outputs"], {"visual": False, "europass": False, "ats": True})
        self.assertEqual(created["entriesCreated"][2]["outputs"], {"visual": False, "europass": False, "ats": False})
        cert = created["sectionsCreated"][0]["sectionId"]
        cert_entry, token_entry, hidden_entry = [e["entryId"] for e in created["entriesCreated"]]
        field = lambda entry, field, request_id, **kwargs: call("cv_inspect", {
            "sectionId": cert, "entryId": entry, "field": field, "revision": 3, **kwargs}, request_id=request_id)
        inspected = run_direct(
            call("cv_inspect", request_id=1),
            call("cv_inspect", {"sectionId": cert, "limit": 1, "revision": 3}, request_id=2),
            call("cv_inspect", {"sectionId": cert, "entryId": cert_entry}, request_id=3),
            field(cert_entry, "credentialId", 4), field(cert_entry, "url", 5),
            field(token_entry, "url", 6), field(hidden_entry, "title", 7),
            field(cert_entry, "credentialId", 8, limit=4), field(cert_entry, "credentialId", 9, offset=4),
            call("cv_read", {"section": 5}, request_id=10),
            call("cv_inspect", {"revision": 2}, request_id=11),
        )
        self.assertEqual(unpack(inspected[1])["personalFields"]["email"], "filled")
        self.assertEqual(unpack(inspected[1])["personalFields"]["nameParts"], "filled")
        self.assertNotIn("private-marker@example.test", str(inspected))
        self.assertEqual(unpack(inspected[2])["next"], 1)
        self.assertEqual(unpack(inspected[3])["fields"]["credentialId"], "filled")
        self.assertEqual(unpack(inspected[3])["fields"]["description"], "empty")
        self.assertEqual(unpack(inspected[4])["value"], "CREDENTIAL-42")
        self.assertEqual(unpack(inspected[5])["value"], "https://example.test/credential/42")
        self.assertEqual(unpack(inspected[6])["state"], "redacted")
        self.assertNotIn("DO_NOT_RETURN", str(inspected))
        self.assertTrue(inspected[7]["result"]["isError"])
        self.assertNotIn("Hidden marker", str(inspected))
        self.assertEqual(json.loads(unpack(inspected[8])["jsonFragment"] + unpack(inspected[9])["jsonFragment"]), "CREDENTIAL-42")
        self.assertIn("credentialId: CREDENTIAL-42", unpack(inspected[10])["text"])
        self.assertTrue(inspected[11]["result"]["isError"])
        for args in (
            {"fillEntries": [{"entryId": education["entries"][0]["id"], "kind": "education",
                "fields": {"dates": {"start": {"year": 2021}, "current": False}}}]},
            {"sections": [{"kind": "project", "entries": [{"fields": {"title": " ", "description": ""}}]}]},
            {"sections": [{"kind": "project", "entries": [{"fields": {"title": "Bad URL", "url": "not-a-url"}}]}]},
        ):
            rejected = run_direct(call("cv_create", {"revision": 3, **args}))
            self.assertTrue(rejected[1]["result"]["isError"])
        direct = json.loads(db.execute("SELECT body FROM documents WHERE id=?", (direct_id,)).fetchone()[0])
        self.assertEqual(direct["revision"], 3)
        self.assertEqual(direct["personal"]["fullName"], "Fresh Name")
        self.assertEqual(direct["sections"][1]["entries"][0]["fields"]["dates"]["start"], {"year": 2022, "month": 9})


    def test_edit_saves_only_authorized_text_and_protects_revisions(self):
        root = Path(self.directory.name)
        database = sqlite3.connect(root / "cvstudio.sqlite3")
        self.addCleanup(database.close)
        database.execute("PRAGMA foreign_keys=ON")
        for migration in sorted((TAURI / "migrations").glob("*.sql")):
            database.executescript(migration.read_text(encoding="utf-8"))
        grant, token, document_id, other_id, section_id, entry_id = (
            uuid.uuid4() for _ in range(6)
        )
        document_id, other_id, section_id, entry_id = map(
            str, (document_id, other_id, section_id, entry_id)
        )
        date = "2026-12-15T00:00:00.000Z"
        document = {
            "id": document_id, "revision": 1, "schemaVersion": 1,
            "displayName": "Prueba", "locale": "es-ES",
            "createdAt": date, "updatedAt": date, "summary": "Resumen inicial",
            "personal": {
                "fullName": "Nombre privado", "headline": "Analista", "email": "private@example.test",
                "phone": "", "city": "", "country": "", "address": "", "nationality": "",
                "workPermit": "", "links": [],
            },
            "sections": [{
                "id": section_id, "kind": "experience", "order": 0, "titleOverride": "Título visual privado",
                "visibility": {"enabled": True}, "manualOrder": False,
                "entries": [{
                    "id": entry_id, "kind": "experience", "order": 0, "visibility": {"enabled": True},
                    "fields": {
                        "position": "Analista", "company": "Empresa", "description": "Original",
                        "achievements": ["Original"], "responsibilities": ["Texto oculto"],
                        "technologies": ["SQL", "Python"],
                    },
                    "fieldVisibility": {"responsibilities": {"enabled": True, "ats": False}},
                }],
            }],
            "templates": {"visual": "europass-style-v1", "ats": "ats-v1"},
            "settings": {"visualDensity": "normal", "manualBreaks": []},
            "tags": [], "favorite": False, "archived": False,
        }
        other = dict(document, id=other_id, summary="Segundo CV privado")
        with database:
            for doc in (document, other):
                row = (doc["id"], 1, json.dumps(doc), date)
                database.execute("INSERT INTO documents VALUES (?,?,?,?,0)", row)
                database.execute("INSERT INTO revisions VALUES (?,?,?,?)", row)
            database.execute("INSERT INTO mcp_edit_grants VALUES (?,?,?)", (
                document_id, str(grant), hashlib.sha256(token.bytes).hexdigest(),
            ))
        link = root / "mcp" / f"{grant}.cvlink"
        link.parent.mkdir()
        link.write_text(str(token), encoding="utf-8")

        def live(*messages):
            initialize = request("initialize", {"protocolVersion": "2025-11-25"}, request_id=0)
            run = self.run_server([initialize, *messages], link, "--mcp-edit")
            self.assertEqual((run.returncode, run.stderr), (0, b""))
            return {r["id"]: r["result"] for r in map(json.loads, run.stdout.splitlines())}

        def update(revision, *pairs, request_id=1):
            return call("cv_update", {"revision": revision, "changes": [
                {"target": target, "value": value} for target, value in pairs
            ]}, request_id)

        achievements = f"{entry_id}:achievements"
        results = live(
            request("tools/list", request_id=1), call("cv_index", request_id=2),
            call("cv_read", {"section": 1}, request_id=3),
            call("cv_read", {"section": 2}, request_id=4),
            update(1, ("summary", "Resumen adaptado"), (achievements, ["Mejoré los informes"]), request_id=5),
            update(1, ("summary", "Obsoleto"), request_id=6),
            update(2, ("summary", "No se debe guardar"), (f"{entry_id}:responsibilities", []), request_id=7),
            update(2, ("email", "changed@example.test"), request_id=8),
            update(2, ("summary", "Resumen adaptado"), request_id=9),
        )
        self.assertEqual([tool["name"] for tool in results[1]["tools"]], ["cv_index", "cv_read", "cv_inspect", "cv_create", "cv_update"])
        self.assertTrue(results[1]["tools"][2]["annotations"]["readOnlyHint"])
        self.assertFalse(results[1]["tools"][3]["annotations"]["readOnlyHint"])
        payloads = {i: json.loads(results[i]["content"][0]["text"]) for i in (2, 3, 4, 5, 9)}
        self.assertEqual(payloads[2]["revision"], 1)
        self.assertIn(achievements, payloads[4]["text"])
        self.assertIn("technologies: SQL, Python", payloads[4]["text"])
        self.assertNotIn("Texto oculto", payloads[4]["text"])
        self.assertNotIn("Título visual privado", str(payloads))
        self.assertNotIn("private@example.test", str(payloads))
        self.assertNotIn("Segundo CV privado", str(payloads))
        self.assertEqual(payloads[5], {"revision": 2, "updated": 2})
        self.assertTrue(all(results[i]["isError"] for i in (6, 7, 8)))
        self.assertEqual(payloads[9], {"revision": 2, "updated": 0})

        with database:
            database.execute("INSERT INTO drafts VALUES (?,?,?,?)", (document_id, 2, "{}", date))
        self.assertTrue(live(update(2, ("summary", "Hay un borrador")))[1]["isError"])
        saved = database.execute("SELECT id, revision, body FROM documents").fetchall()
        revisions = {id_: (revision, json.loads(body)) for id_, revision, body in saved}
        self.assertEqual(revisions[other_id], (1, other))
        revision, body = revisions[document_id]
        self.assertEqual((revision, body["summary"]), (2, "Resumen adaptado"))
        self.assertEqual(body["personal"], document["personal"])
        self.assertEqual(body["sections"][0]["entries"][0]["fields"]["achievements"], ["Mejoré los informes"])
        self.assertEqual(database.execute(
            "SELECT revision FROM revisions WHERE document_id=? ORDER BY revision", (document_id,)
        ).fetchall(), [(1,), (2,)])


        create = lambda revision, **kwargs: call("cv_create", {"revision": revision, **kwargs})
        with database:
            database.execute("DELETE FROM drafts")
        created = live(create(2, personal={"city": "Madrid"}, sections=[
            {"kind": "education", "entries": [{"fields": {
                "qualification": "DAW", "institution": "Centro",
                "dates": {"start": {"year": 2024}, "current": True}}}]},
            {"kind": "experience", "sectionId": section_id, "entries": [
                {"fields": {"position": "Developer", "company": "Otra empresa"}}]},
            {"kind": "project", "entries": [{"fields": {"title": "CVStudio", "technologies": ["Rust"]}}]},
        ], fillEntries=[{"entryId": entry_id, "kind": "experience", "fields": {"location": "Madrid"}}],
            links=[{"label": "Portfolio", "url": "https://example.test"}], tags=["developer"],
            photo={"dataUrl": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0yQAAAAASUVORK5CYII="},
            personalVisibility={"city": {"enabled": True, "ats": False}}))
        self.assertNotIn("isError", created[1])
        payload = json.loads(created[1]["content"][0]["text"])
        self.assertEqual(payload["revision"], 3)
        self.assertEqual(len(payload["entriesCreated"]), 3)
        self.assertEqual(len(payload["sectionsCreated"]), 2)
        self.assertTrue(payload["photoCreated"])
        for args in (
            {"personal": {"fullName": "Overwrite"}},
            {"photo": {"dataUrl": "data:image/png;base64,AAAA"}},
            {"sections": [{"kind": "project", "entries": [{"fields": {"company": "Invalid"}}]}]},
            {"sections": [{"kind": "education", "entries": [{"fields": {"dates": {"start": {"year": 2023, "month": 2, "day": 29}, "current": True}}}]}]},
            {"fillEntries": [{"entryId": entry_id, "kind": "experience", "fields": {"company": "Overwrite"}}]},
            {"sections": [{"kind": "reference", "entries": [{"fields": {"contact": "private"}}]}]},
        ):
            self.assertTrue(live(create(3, **args))[1]["isError"])
        self.assertTrue(live(create(2, tags=["stale"]))[1]["isError"])
        row = database.execute("SELECT revision, body FROM documents WHERE id=?", (document_id,)).fetchone()
        self.assertEqual(row[0], 3)
        body = json.loads(row[1])
        self.assertEqual(body["personal"]["fullName"], document["personal"]["fullName"])
        self.assertEqual(body["personal"]["city"], "Madrid")
        self.assertFalse(body["personal"]["fieldVisibility"]["city"]["ats"])
        self.assertTrue(body["photo"]["visible"])
        self.assertEqual(body["sections"][0]["entries"][0]["fields"]["company"], "Empresa")
        self.assertEqual(body["sections"][0]["entries"][0]["fields"]["location"], "Madrid")
        self.assertEqual(len(body["sections"]), 3)
        self.assertEqual(database.execute("SELECT count(*) FROM revisions WHERE document_id=?", (document_id,)).fetchone()[0], 3)

        # A conflicting history record must produce an actionable error and preserve the CV.
        with database:
            database.execute("INSERT INTO revisions VALUES (?,?,?,?)", (document_id, 4, row[1], date))
        for response in (live(update(3, ("summary", "Must roll back")))[1],
                         live(create(3, tags=["must-roll-back"]))[1]):
            self.assertTrue(response["isError"])
            self.assertIn("HISTORY_CONFLICT", response["content"][0]["text"])
        self.assertEqual(database.execute("SELECT revision, body FROM documents WHERE id=?", (document_id,)).fetchone(), row)
        with database:
            database.execute("DELETE FROM revisions WHERE document_id=? AND revision=4", (document_id,))
            database.execute("UPDATE documents SET revision=4 WHERE id=?", (document_id,))
        inconsistent = live(call("cv_index"))[1]
        self.assertTrue(inconsistent["isError"])
        self.assertIn("REVISION_METADATA_CONFLICT", inconsistent["content"][0]["text"])
        with database:
            database.execute("UPDATE documents SET revision=3 WHERE id=?", (document_id,))

        with database:
            database.execute("DELETE FROM mcp_edit_grants")
        self.assertTrue(live(call("cv_index"))[1]["isError"])
        self.assertTrue(live(update(3, ("summary", "Revocado")))[1]["isError"])
        self.assertTrue(live(create(3, tags=["revoked"]))[1]["isError"])


if __name__ == "__main__":
    unittest.main()
