"""Pack HYG v4.1 local star coordinates, visual magnitude and B-V index.
Derived data: David Nash / Astronexus, CC BY-SA 4.0.
https://github.com/astronexus/HYG-Database/tree/main/hyg
"""
import csv
import math
import pathlib
import struct
import sys
import urllib.request

path=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else pathlib.Path('/tmp/hygdata_v41.csv')
if not path.exists():
    urllib.request.urlretrieve('https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv',path)
stars=[]
eps=math.radians(23.43929111)
with path.open() as stream:
    for row in csv.DictReader(stream):
        distance=float(row['dist'])
        if not 0<distance<99999:
            continue
        x,y,z=(float(row[k]) for k in 'xyz')
        north=y*math.cos(eps)+z*math.sin(eps)
        height=z*math.cos(eps)-y*math.sin(eps)
        # Ecliptic axes in pc, matching the screen's downward Y convention.
        # Float32 XYZ in pc, and two 8-bit photometric fields.
        pos=(x,-north,height)
        absolute=round((float(row['absmag'])+11)*8)
        bv=round((float(row['ci'] or '0.5')+.5)*80)
        stars.append((min(float(row['mag']),distance/4),struct.pack('<fffBB',*pos,
                     max(0,min(255,absolute)),max(0,min(255,bv)))))
out=pathlib.Path(__file__).resolve().parents[1]/'site'
stars.sort()
for name,subset in [('near',stars[:18000]),('deep',stars[18000:])]:
    (out/(name+'.bin')).write_bytes(b''.join(s[1] for s in subset))
    print(name,len(subset))
