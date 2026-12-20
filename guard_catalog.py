"""APK guard presets stored separately from recruitable heroes."""
import json
from pathlib import Path
from psycopg.types.json import Jsonb

def install(db):
    db.execute('CREATE TABLE IF NOT EXISTS npc_units(id integer PRIMARY KEY,body jsonb NOT NULL)')
    db.execute('CREATE TABLE IF NOT EXISTS npc_teams(id integer PRIMARY KEY,body jsonb NOT NULL)')
    db.execute('CREATE TABLE IF NOT EXISTS npc_versions(version text PRIMARY KEY)')
    path=Path(__file__).resolve().parent/'apk-1.0.7.0'/'npc-guards.json'
    version='1.0.7.0:'+str(path.stat().st_size)+':'+str(path.stat().st_mtime_ns)
    if db.execute('SELECT 1 FROM npc_versions WHERE version=%s',(version,)).fetchone():return
    data=json.loads(path.read_bytes())
    assert len(data['units'])==2157 and len(data['teams'])==719
    for table,key in [('npc_units','units'),('npc_teams','teams')]:
        db.execute('DELETE FROM '+table)
        with db.cursor().copy('COPY '+table+'(id,body) FROM STDIN') as copy:
            for i,body in data[key].items():copy.write_row((int(i),Jsonb(body)))
    db.execute('DELETE FROM npc_versions')
    db.execute('INSERT INTO npc_versions VALUES (%s)',(version,))

def read(db):
    return {'units':dict(db.execute('SELECT id,body FROM npc_units')),'teams':dict(db.execute('SELECT id,body FROM npc_teams'))}
