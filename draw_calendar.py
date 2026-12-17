"""Taipei day/period checks against the issuer schedule, extra draws, and frozen official archive."""
import calendar,json
from pathlib import Path
from datetime import date,timedelta
from functools import lru_cache
ROOT=Path(__file__).resolve().parent/'research'
REGULAR={'lotto649':{1,4},'super638':{0,3},'daily539':set(range(6))}

@lru_cache
def evidence():
    raw=json.loads((ROOT/'calendar-exceptions.json').read_text())
    frozen=json.loads((ROOT/'calendar-closed-months.json').read_text())
    return raw['notices'],frozen['games']

def special(game,day,asof):
    for n in evidence()[0]:
        # Date is known, exact hour is not. Do not assume it was known that morning.
        if n['published_date']<asof.isoformat():
            p=n['additions'].get(game,{}).get(day.isoformat())
            if p is not None: return p
    return None

def scheduled(game,d,asof):
    return d.weekday() in REGULAR[game] or special(game,d,asof) is not None

def latest_expected(game,now):
    day=now.date() if (now.hour,now.minute)>=(21,30) else now.date()-timedelta(days=1)
    while not scheduled(game,day,now.date()): day-=timedelta(days=1)
    return day

def month_pairs(game,month,now):
    """Returns date/period candidates and independent period information when available."""
    year,m=map(int,month.split('-'))
    prefix=year-1911
    last=date(year,m,calendar.monthrange(year,m)[1])
    if month>now.strftime('%Y-%m'): return None
    if month<now.strftime('%Y-%m'):
        frozen=evidence()[1].get(game,{}).get(month)
        if frozen is not None:
            return {date(year,m,d).isoformat():prefix*1000000+serial for d,serial in frozen}
        if month<'2026-12':
            # Never project modern weekdays onto missing old schedules.
            return None
    else:
        last=min(last,latest_expected(game,now))
    return {d.isoformat():special(game,d,now.date())
            for i in range(1,last.day+1)
            if (d:=date(year,m,i))<=last and scheduled(game,d,now.date())} if last.month==m else {}

def period_successor(last,next_period):
    return next_period==last+1 if next_period//1000000==last//1000000 else (
        next_period//1000000==last//1000000+1 and next_period%1000000==1)
