"""dupes.py: functions, consts and methods that are defined twice in one file: the later one silently replaces the earlier."""
import re, glob
for f in sorted(glob.glob('*.js')):
    s = open(f, encoding='utf8').read(); seen = {}
    for i, l in enumerate(s.split('\n'), 1):
        m = re.match(r'(\s*)(?:async )?function (\w+)', l) or re.match(r'(  )(?:get |async )?(\w+)\([^()]*(?:\([^()]*\)[^()]*)*\) \{', l)
        if not m or m.group(2) in ('if', 'for', 'while', 'switch', 'constructor'): continue
        seen.setdefault((len(m.group(1)), m.group(2)), []).append(i)
    for (d, n), L in seen.items():
        if len(L) > 1: print(f, n, L)
