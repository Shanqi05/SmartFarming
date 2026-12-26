import json
import sqlite3
import sys
from pathlib import Path

request = json.load(sys.stdin)
with sqlite3.connect(Path(__file__).with_name("irrigation.sqlite3")) as db:
    db.execute("CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL)")
    db.execute("CREATE TABLE IF NOT EXISTS latest (id INTEGER PRIMARY KEY, data TEXT NOT NULL)")
    if "state" in request:
        db.execute("REPLACE INTO latest VALUES (1, ?)", (json.dumps(request["state"]),))
        for event in request["events"]:
            db.execute("INSERT INTO events(data) VALUES (?)", (json.dumps(event),))
    if "delete" in request:
        if request["delete"] == "all":
            db.execute("DELETE FROM events")
        else:
            db.execute("DELETE FROM events WHERE id=?", (request["delete"],))
    row = db.execute("SELECT data FROM latest WHERE id=1").fetchone()
    history = [dict(json.loads(data), id=i) for i, data in
               db.execute("SELECT id,data FROM events ORDER BY id DESC LIMIT 500")]
print(json.dumps({"state": json.loads(row[0]) if row else None, "history": history}))
