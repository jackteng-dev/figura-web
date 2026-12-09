#!/usr/bin/env python3
"""List Chinese UI text in src/ that the runtime translator cannot reach.

A string is "covered" when it is a key of messageKeys (src/i18n/messages.ts), because
tr(source) looks the Chinese source up there. Reported:
  * raw CJK text in a Vue <template> (not inside {{ }} or a bound attribute) -> never translated
  * CJK string literals in script/TS whose text is not a messageKeys entry -> shown untranslated
    if they reach the UI (some are API values or comments-free constants; review by hand)
Exit 1 when uncovered template text exists, so CI can hold the line once it is clean.
"""
import json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC = ROOT / 'src'
CJK = re.compile(r'[぀-ヿ㐀-鿿！-｠]')
keys_src = (SRC / 'i18n/messages.ts').read_text(encoding='utf-8')
KEYS = set(json.loads('{' + keys_src.split('messageKeys: Record<string, string> = {', 1)[1].rsplit('}', 1)[0].rstrip().rstrip(',') + '}').keys())
SKIP_DIRS = {'i18n', 'assets', 'brand'}

def strip_comments(text):
    text = re.sub(r'<!--[\s\S]*?-->', '', text)
    return text

def template_text(vue):
    m = re.search(r'<template[^>]*>([\s\S]*)</template>', vue)
    if not m:
        return []
    t = strip_comments(m.group(1))
    t = re.sub(r'\{\{[\s\S]*?\}\}', ' ', t)                       # interpolations go through tr()
    t = re.sub(r'\s(?::|v-[\w:-]+|@)[\w.:-]*="[^"]*"', ' ', t)      # bound attributes are JS
    out = []
    for piece in re.findall(r'>([^<>]+)<', t):                       # element text
        s = piece.strip()
        if s and CJK.search(s):
            out.append(s)
    for attr, val in re.findall(r'\s(placeholder|title|aria-label|alt|label)="([^"]*)"', t):  # static attributes
        if CJK.search(val):
            out.append(f'{attr}="{val}"')
    return out

def script_literals(code):
    code = re.sub(r'//[^\n]*', '', code)
    code = re.sub(r'/\*[\s\S]*?\*/', '', code)
    return [s for s in re.findall(r"'([^'\n]*)'|\"([^\"\n]*)\"|`([^`]*)`", code) for s in s if s and CJK.search(s)]

raw, literal = {}, {}
for f in sorted(SRC.rglob('*')):
    if f.suffix not in ('.vue', '.ts') or SKIP_DIRS & set(p.name for p in f.parents):
        continue
    text = f.read_text(encoding='utf-8')
    rel = str(f.relative_to(ROOT)).replace('\\', '/')
    if f.suffix == '.vue':
        r = [s for s in template_text(text) if s not in KEYS]
        if r:
            raw[rel] = r
        script = '\n'.join(re.findall(r'<script[^>]*>([\s\S]*?)</script>', text))
    else:
        script = text
    lits = [s for s in script_literals(script) if s not in KEYS and not s.startswith('${')]
    if lits:
        literal[rel] = sorted(set(lits))

mode = sys.argv[1] if len(sys.argv) > 1 else 'summary'
if mode == 'json':
    print(json.dumps({'template': raw, 'script': literal}, ensure_ascii=False, indent=1))
else:
    print(f'messageKeys: {len(KEYS)}')
    print(f'raw template text not translatable: {sum(map(len, raw.values()))} in {len(raw)} files')
    print(f'script CJK literals not in messageKeys: {sum(map(len, literal.values()))} in {len(literal)} files')
    for f, items in list(raw.items())[:40]:
        print(' T', f, items[:4])
sys.exit(1 if raw else 0)
