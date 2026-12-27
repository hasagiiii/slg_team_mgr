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
    if row is None:return
    if not isinstance(result, dict):result = {}
    usage = result.get('usage')
    if not isinstance(usage, dict):usage = {}

    def count(value):
        return value if type(value) is int and 0 <= value < 2**62 else None

    inputs = count(usage.get('input_tokens', usage.get('prompt_tokens')))
    outputs = count(usage.get('output_tokens', usage.get('completion_tokens')))
    total = count(usage.get('total_tokens'))
    if total is None and inputs is not None and outputs is not None:total = inputs + outputs
    details = usage.get('input_tokens_details') or usage.get('prompt_tokens_details')
    cached = count(details.get('cached_tokens')) if isinstance(details, dict) else None
    if cached is None:cached = count(usage.get('prompt_cache_hit_tokens'))
    if inputs is None or (cached is not None and cached > inputs):cached = None

    # Tool follow-ups resend earlier context. Only the final call measures the window.
    row['calls'] = row.get('calls', 0) + 1
    row['context'] = total
    window = count(result.get('context_window')) or count(usage.get('context_window'))
    if window:row['window'] = window
    for key, value in (('input', inputs), ('output', outputs), ('total', total), ('cached', cached)):
        if key in row:
            value = row[key] + value if row[key] is not None and value is not None else None
        row[key] = value


def consult_stats(row):
    """Expose only numeric metrics, never provider configuration or raw usage."""
    stats = {key: row.get(key) for key in ('input', 'output', 'total', 'cached', 'calls', 'context', 'window')}
    stats['elapsedMs'] = round((time.monotonic() - row['start']) * 1000)
    if not stats['window']:
        model = row['model'].removesuffix('-2025-04-14')
        if model in ('gpt-4.1', 'gpt-4.1-mini', 'gpt-4.1-nano'):stats['window'] = 1_047_576
        elif model in ('gpt-4o', 'gpt-4o-mini'):stats['window'] = 128_000
    return stats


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
