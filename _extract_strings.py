import re, pathlib
root = pathlib.Path('frontend/src')
pat = re.compile(r'''(?<![A-Za-z0-9_])(['"])((?:\\.|(?!\1).)+?)\1''')
for p in sorted(root.rglob('*')):
    if p.suffix not in {'.js','.jsx'} or p.name.endswith('.test.js'):
        continue
    for i,line in enumerate(p.read_text(encoding='utf-8').splitlines(),1):
        for m in pat.finditer(line):
            s=m.group(2)
            if len(s.strip())<2 or not re.search(r'[A-Za-z]',s):
                continue
            if any(x in s for x in ['className','/api','http','xmlns','rgba','stroke','viewBox','aria-','M ','L ','Z','0 0']):
                continue
            print(f'{p.as_posix()}:{i}:{s}')
