"""Refresh the static NASA Exoplanet Archive PSCompPars snapshot."""
import csv, datetime, io, json, pathlib, urllib.parse, urllib.request

def query(fields):
    params=urllib.parse.urlencode(dict(query='select '+fields+' from pscomppars',format='csv'))
    url='https://exoplanetarchive.ipac.caltech.edu/TAP/sync?'+params
    with urllib.request.urlopen(url, timeout=120) as response:
        return list(csv.DictReader(io.TextIOWrapper(response,encoding='utf-8')))

def build(rows, refs):
    sources={r['pl_name']:r for r in refs}
    hosts={}
    for r in rows:
        name=r['pl_name']
        ref=sources[name]
        def num(k):
            return float(r[k]) if r[k] else None
        def value(k):
            return [num(k),int(r[k+'lim'] or 0),'CALCULATED_VALUE' in ref.get(k+'_reflink','')]
        host=hosts.setdefault(r['hostname'],dict(host=r['hostname'],ra=num('ra'),dec=num('dec'),
            pc=num('sy_dist'),plus=num('sy_disterr1'),minus=num('sy_disterr2'),planets=[]))
        assert host['pc']==num('sy_dist')
        host['planets'].append(dict(name=name,year=int(r['disc_year']),method=r['discoverymethod'],
            period=value('pl_orbper'),axis=value('pl_orbsmax'),radius=value('pl_rade'),
            mass=value('pl_bmasse'),source=r['pl_bmassprov']))
    assert len(rows)==len(set(r['pl_name'] for r in rows)) and len(rows)>6000
    for host in hosts.values():
        host['planets'].sort(key=lambda p:p['name'])
    ordered=sorted(hosts.values(),key=lambda h:h['pc'] or float('inf'))
    data=dict(date=datetime.datetime.now(datetime.timezone.utc).date().isoformat(),count=len(rows),systems=ordered)
    path=pathlib.Path(__file__).resolve().parents[1]/'site'/'catalog.json'
    path.write_text(json.dumps(data,separators=(',',':')))
    print(len(rows),len(hosts),sum(h['pc'] is not None for h in ordered))
if __name__=='__main__':
    build(query('pl_name,hostname,ra,dec,sy_dist,sy_disterr1,sy_disterr2,pl_orbper,pl_orbsmax,pl_rade,pl_radelim,disc_year,discoverymethod,pl_bmasse,pl_bmassprov,pl_bmasselim,pl_orbperlim,pl_orbsmaxlim'),query('pl_name,pl_rade_reflink,pl_orbsmax_reflink'))
