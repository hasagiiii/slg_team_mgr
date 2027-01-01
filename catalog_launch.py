"""Require both the current equipment catalog and the drill archive API."""
import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from hero_kit import CATALOG
from team_slots import TEAM_COUNT

ROOT=Path(__file__).resolve().parent
URLS=['http://127.0.0.1:17891/','http://127.0.0.1:17892/']

def current(url):
    try:
        with urllib.request.urlopen(url+'api/catalog',timeout=4) as response:
            data=json.load(response)
            return (response.geturl()==url+'api/catalog' and data.get('heroGear')==CATALOG
                    and data.get('personalTeamCount')==TEAM_COUNT
                    and data.get('foeArchiveVersion')==2
                    and data.get('realReportVersion')==5
                    and data.get('consultSkillsVersion')==7
                    and data.get('formationCellsVersion')==1
                    and bool(data.get('armyRules',{}).get('treasureRules',{}).get('purpleLevels',{}).get('11511')))
    except (ValueError,AttributeError,urllib.error.HTTPError):return False
    except OSError:return None

def launch(mode):
    states=[current(url) for url in URLS]
    # Browser drafts and pending migrations belong to the original port.
    if True in states and states[0] is not None:
        url=URLS[states.index(True)]
    elif None not in states:
        print('Both ports are in use with incompatible catalogs. Close the old Dianjiang server.')
        return 2
    elif mode=='check':return 1
    else:
        index=states.index(None);url=URLS[index]
        args=[sys.executable,'slg_local.py','serve']+(['--alternate'] if index else [])
        proc=subprocess.Popen(args,cwd=ROOT,creationflags=subprocess.CREATE_NEW_CONSOLE)
        deadline=time.monotonic()+15
        while proc.poll() is None and time.monotonic()<deadline:
            if current(url):break
            time.sleep(.25)
        else:
            print('Unable to verify updated catalog at',url)
            return 2
    print('Verified current catalog:',url)
    if mode!='verify':os.startfile(str(ROOT/'index.html') if url==URLS[0] else url)
    return 0

if __name__=='__main__':sys.exit(launch(sys.argv[1]))
