#!/usr/bin/env python3
"""Append UI messages to src/i18n (messages.ts, zh-Hant.ts, en.ts, ja.ts) with the next mNNNN keys.

  python scripts/i18n_add.py new.json      # [{"zh": "...", "en": "...", "ja": "..."}, ...]

Existing Chinese sources are skipped (already translatable). Keeps the four files' key sets equal.
"""
import json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parents[1] / 'src' / 'i18n'


def load(name):
    text = (ROOT / name).read_text(encoding='utf-8')
    return text


def main():
    items = json.load(open(sys.argv[1], encoding='utf-8'))
    msgs = load('messages.ts')
    body = msgs.split('messageKeys: Record<string, string> = {', 1)[1].rsplit('}', 1)[0]
    keys = json.loads('{' + body.rstrip().rstrip(',') + '}')
    n = max(int(v[1:]) for v in keys.values())
    added = []
    for it in items:
        if it['zh'] in keys:
            continue
        n += 1; key = f'm{n:04d}'; keys[it['zh']] = key; added.append((key, it))
    if not added:
        print('nothing to add'); return
    def append(name, pairs):
        text = load(name)
        head, tail = text.rsplit('}', 1)
        head = head.rstrip()
        add = ',\n'.join(f'  {json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}' for k, v in pairs)
        (ROOT / name).write_text(head + ',\n' + add + '\n}' + tail, encoding='utf-8')
    append('messages.ts', [(it['zh'], key) for key, it in added])
    for name, lang in (('zh-Hant.ts', 'zh'), ('en.ts', 'en'), ('ja.ts', 'ja')):
        append(name, [(key, it[lang]) for key, it in added])
    print('added', ', '.join(k for k, _ in added))


if __name__ == '__main__':
    main()
