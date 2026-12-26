"""One row per model operation, including any compatibility retry. No prompt or reply storage."""
import logging
import time
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import datetime, timezone

from mail_config import Problem


_current = ContextVar('ai_operation', default=None)
PAGE_SIZE = 20


def install(db):
    db.execute('''CREATE TABLE IF NOT EXISTS ai_usage (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        player bigint REFERENCES players(id) ON DELETE SET NULL,
        started timestamptz NOT NULL, feature text NOT NULL, model text NOT NULL,
        ok boolean NOT NULL, elapsed_ms bigint NOT NULL,
        input_tokens bigint, output_tokens bigint, total_tokens bigint)''')


@contextmanager
def track(connect, uid, feature):
    row = {}
    token = _current.set(row)
    ok = False
    try:
        yield row
        ok = True
    finally:
        _current.reset(token)
        if 'start' in row:
            elapsed = round((time.monotonic() - row['start']) * 1000)
            try:
                with connect() as db:
                    db.execute('''INSERT INTO ai_usage
                        (player,started,feature,model,ok,elapsed_ms,input_tokens,output_tokens,total_tokens)
                        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)''',
                        (uid, row['date'], feature, row['model'], ok, elapsed,
                         row.get('input'), row.get('output'), row.get('total')))
            except Exception:
                # A logging failure must not change a completed operation or trigger a paid retry.
                logging.warning('AI usage record could not be saved')


def start(model):
    row = _current.get()
    if row is not None:
        row.update(start=time.monotonic(), date=datetime.now(timezone.utc), model=model)


def capture(result):
    row = _current.get()
    usage = result.get('usage') if isinstance(result, dict) else None
    if row is None or not isinstance(usage, dict):return

    def count(name, alias=''):
        value = usage.get(name, usage.get(alias))
        return value if type(value) is int and 0 <= value < 2**62 else None

    inputs = count('input_tokens', 'prompt_tokens')
    outputs = count('output_tokens', 'completion_tokens')
    total = count('total_tokens')
    if total is None and inputs is not None and outputs is not None:total = inputs + outputs
    row.update(input=inputs, output=outputs, total=total)


def page(db, data):
    before = data.get('before')
    if before is not None and (type(before) is not int or not 0 < before < 2**63):
        raise Problem('流水页码无效，请刷新。')
    total, failed, tokens, reported = db.execute('''SELECT count(*),count(*) FILTER (WHERE NOT ok),
        sum(total_tokens),count(total_tokens) FROM ai_usage''').fetchone()
    rows = db.execute('''SELECT a.id,a.started,coalesce(p.email,p.username),a.feature,a.model,a.ok,a.elapsed_ms,
        a.input_tokens,a.output_tokens,a.total_tokens FROM ai_usage a LEFT JOIN players p ON p.id=a.player
        WHERE a.id < %s ORDER BY a.id DESC LIMIT %s''',
        (before if before is not None else 2**63 - 1, PAGE_SIZE + 1)).fetchall()
    items = [dict(id=r[0], started=r[1].isoformat(), account=r[2], feature=r[3], model=r[4],
                  ok=r[5], elapsedMs=r[6], input=r[7], output=r[8], total=r[9]) for r in rows[:PAGE_SIZE]]
    return dict(items=items, hasMore=len(rows)>PAGE_SIZE, count=total, failed=failed,
                tokens=int(tokens) if tokens is not None else None, reported=reported)
