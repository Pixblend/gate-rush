import json
t=open('template.html').read()
cat=json.dumps(json.load(open('catalog.json')),ensure_ascii=False)
sc=json.dumps(json.load(open('scenarios.json')),ensure_ascii=False)
t=t.replace('/*__CATALOG__*/',cat).replace('/*__SCENARIOS__*/',sc)
assert '</script' not in cat+sc
open('index.html','w').write(t)
