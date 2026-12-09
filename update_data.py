"""V10.1 data sync: official API, annual archive fallback, fail-visible diagnostics."""
import argparse, csv, io, json, os, re, time, urllib.request, urllib.parse, urllib.error, zipfile
from datetime import datetime, timezone, timedelta, date
from pathlib import Path
from html.parser import HTMLParser

BASE = 'https://api.taiwanlottery.com/TLCAPIWeB/Lottery/'
CATALOG = 'https://gaze.nta.gov.tw/dntmb/OpenData/csvDw?ntaCode=D423F'
GAMES = {
    'lotto649': ('Lotto649Result', 'lotto649Res', '大樂透', 6, 49, '特別號'),
    'super638': ('SuperLotto638Result', 'superLotto638Res', '威力彩', 6, 38, '第二區'),
    'daily539': ('Daily539Result', 'daily539Res', '今彩539', 5, 39, None),
}
TZ = timezone(timedelta(hours=8))
NOVICE = 'https://lotto.novice.tw/api/latest.php'
# Independently compared historical records, 2026-12-03. No guessed sales or prize data.
VERIFIED_BACKFILL = {'daily539': [
    {'period':115000290,'lotteryDate':'2026-12-01T00:00:00','drawNumberSize':[12,13,16,28,35],
     'record_source':'cross-checked public historical results','source_urls':['https://lotto.novice.tw/game/daily539','https://playsport539.com/lottery/539/history/']},
    {'period':115000291,'lotteryDate':'2026-12-02T00:00:00','drawNumberSize':[17,19,30,38,39],
     'record_source':'cross-checked public historical results','source_urls':['https://lotto.novice.tw/game/daily539','https://playsport539.com/lottery/539/history/']},
]}
HISTORY_MONTHS = 36
LIMIT = 20 * 1024 * 1024

CTBC = 'https://lotto.ctbcbank.com/result_all.htm'
BANK_GAMES = {game: (v[2], v[3], v[4], None) for game,v in GAMES.items()}
REGULAR = {'lotto649': {1,4}, 'super638': {0,3}, 'daily539': set(range(6))}

class PageText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts=[]; self.skip=0
    def handle_starttag(self, tag, attrs):
        if tag in ('script','style'): self.skip+=1
    def handle_endtag(self, tag):
        if tag in ('script','style') and self.skip: self.skip-=1
    def handle_data(self, data):
        if not self.skip: self.parts.append(data)

def bank_row(game,period,day,numbers,special):
    if not re.fullmatch(r'\d{9}',period): raise ValueError('Invalid bank period')
    r={'period':int(period),'lotteryDate':day+'T00:00:00','drawNumberSize':sorted(numbers)+([special] if GAMES[game][5] else []),'record_source':'CTBC published results','source_urls':[CTBC]}
    signature(game,r)
    return r

def bank_parse(html):
    parser=PageText(); parser.feed(html); s=re.sub(r'\s+',' ',' '.join(parser.parts))
    result={}
    for game,(name,k,_,_) in BANK_GAMES.items():
        try:
            matches=list(re.finditer(r'遊\s*戲\s*'+re.escape(name)+r'\s*期\s*別\s*第\s*(\d{9})\s*期\s*開獎日期\s*民國\s*(\d+)\s*年\s*(\d+)\s*月\s*(\d+)\s*日',s))
            if len(matches)!=1: raise ValueError('Expected exactly one draw header')
            h=matches[0]; period,y,m,d=h.groups()
            section=s[h.end():]; section=re.split(r'遊\s*戲\s*|獎金分配表',section,maxsplit=1)[0]
            nums=re.search(r'依大小順序排列\s*[:：]\s*((?:\d{1,2}\s+){'+str(k-1)+r'}\d{1,2})(?!\d)',section)
            if not nums: raise ValueError('Missing sorted numbers')
            n=list(map(int,nums.group(1).split())); special=None
            if game!='daily539':
                label='特別號' if game=='lotto649' else r'第\s*2\s*區'
                sm=re.search(label+r'\s*[:：]\s*(\d{1,2})(?!\d)',section[nums.end():])
                if not sm: raise ValueError('Missing extra number')
                special=int(sm.group(1))
            result[game]=bank_row(game,period,date(int(y)+1911,int(m),int(d)).isoformat(),n,special)
        except Exception as e: print(game,'PARSE FAILED:',e)
    return result


def bank_latest():
    req=urllib.request.Request(CTBC,headers={'User-Agent':'LottoDataResearch/1.1','Accept':'text/html'})
    with urllib.request.urlopen(req,timeout=20) as resp:
        if urllib.parse.urlparse(resp.geturl()).hostname!=urllib.parse.urlparse(CTBC).hostname:
            raise ValueError('Unexpected redirect host')
        raw=resp.read(2*1024*1024+1)
        if len(raw)>2*1024*1024: raise ValueError('Oversized response')
        for enc in (resp.headers.get_content_charset(),'utf-8-sig','cp950','big5'):
            if enc:
                try: html=raw.decode(enc); break
                except (UnicodeError,LookupError): pass
        else: raise ValueError('Unknown page encoding')
    result=bank_parse(html)
    if not result: raise ValueError('No valid bank records')
    return result

def expected_day(game,now):
    d=now.date() if (now.hour,now.minute)>=(21,30) else now.date()-timedelta(days=1)
    while d.weekday() not in REGULAR[game]: d-=timedelta(days=1)
    return d.isoformat()

def compare_latest(game,public,bank,now):
    if public is None or bank is None: return 'unavailable'
    if key(public)==key(bank) and signature(game,public)!=signature(game,bank): return 'conflict'
    if signature(game,public)[0]!=expected_day(game,now) or signature(game,bank)[0]!=expected_day(game,now): return 'date_mismatch'
    if key(public)!=key(bank) or signature(game,public)!=signature(game,bank): return 'conflict'
    return 'matched'

def months(now):
    return [f'{y:04d}-{m+1:02d}' for y,m in (divmod(now.year*12+now.month-1-i,12) for i in range(HISTORY_MONTHS))]

def download(url):
    # No spoofing, proxy or bypass of a forbidden response.
    for attempt in range(2):
        try:
            req = urllib.request.Request(url, headers={'User-Agent':'LottoDataResearch/1.0','Accept':'*/*'})
            with urllib.request.urlopen(req, timeout=12) as r:
                data = r.read(LIMIT+1)
                if len(data)>LIMIT: raise ValueError('Download too large')
                return data
        except urllib.error.HTTPError as e:
            if e.code not in (408,429,500,502,503,504) or attempt: raise
            time.sleep(2)
        except (TimeoutError, urllib.error.URLError):
            if attempt: raise
            time.sleep(2)

def decode(data):
    for enc in ('utf-8-sig','cp950'):
        try: return data.decode(enc)
        except UnicodeError: pass
    raise ValueError('Unknown CSV encoding')

def key(row): return str(int(row['period']))

def signature(game,row):
    _,_,_,k,m,extra=GAMES[game]
    p=key(row); d=date.fromisoformat(str(row['lotteryDate'])[:10]); a=row['drawNumberSize']
    if len(p)!=9 or int(p[:3])!=d.year-1911 or int(p[3:])<1: raise ValueError('Invalid period/date')
    if not isinstance(a,list) or len(a)!=k+bool(extra) or any(type(x)!=int for x in a): raise ValueError('Invalid number count')
    main=tuple(sorted(a[:k])); s=a[k] if extra else None
    if len(set(main))!=k or any(not 1<=n<=m for n in main): raise ValueError('Invalid main numbers')
    if game=='lotto649' and (s in main or not 1<=s<=49): raise ValueError('Invalid special number')
    if game=='super638' and not 1<=s<=8: raise ValueError('Invalid second zone')
    return d.isoformat(),main,s

def fetch(game,month):
    endpoint,field,*_=GAMES[game]
    params=urllib.parse.urlencode({'period':'','month':month,'pageNum':1,'pageSize':100})
    rows=json.loads(download(BASE+endpoint+'?'+params))['content'][field]
    if not isinstance(rows,list) or len(rows)>100: raise ValueError('Invalid API result')
    for r in rows:
        if signature(game,r)[0][:7]!=month: raise ValueError('Unexpected month')
    if len({key(r) for r in rows})!=len(rows): raise ValueError('Duplicate API periods')
    return rows

def archive_rows(raw,year):
    output={}
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        for game,(_,_,cn,k,m,extra) in GAMES.items():
            expected=f'{cn}_{year}.csv'; matches=[]
            for info in z.infolist():
                name=info.filename
                variants=[name]
                try: variants.append(name.encode('cp437').decode('cp950'))
                except UnicodeError: pass
                if any(v.rsplit('/',1)[-1]==expected for v in variants): matches.append(info)
            if len(matches)!=1 or matches[0].file_size>LIMIT: raise ValueError('Missing or oversized '+expected)
            data={}
            for line in csv.DictReader(io.StringIO(decode(z.read(matches[0])))):
                p=int(line['期別']); d=datetime.strptime(line['開獎日期'],'%Y/%m/%d').date()
                if d.year!=year or line['遊戲名稱']!=cn: raise ValueError('Unexpected archive game/year')
                a=sorted(int(line[f'獎號{i}']) for i in range(1,k+1))
                if extra: a.append(int(line[extra]))
                r={'period':p,'lotteryDate':d.isoformat()+'T00:00:00','drawNumberSize':a,'sellAmount':int(line['銷售總額']),'totalAmount':int(line['總獎金']),'record_source':'Taiwan Lottery annual CSV'}
                signature(game,r)
                if key(r) in data: raise ValueError('Duplicate archive period')
                data[key(r)]=r
            if not data: raise ValueError('Empty archive '+expected)
            # Annual file starts at period 1 and should not have internal holes.
            ids=sorted(map(int,data)); start=(year-1911)*1000000+1
            if ids[0]!=start or ids!=list(range(start,ids[-1]+1)): raise ValueError('Archive period gaps '+expected)
            output[game]=list(data.values())
    return output

def archive_url(year):
    # Government catalog is a public index; accept only HTTPS links on listed official hosts.
    for row in csv.DictReader(io.StringIO(decode(download(CATALOG)))):
        label=str(row.get('資料所屬年度','')).strip()
        if not re.fullmatch(rf'(?:{year}|{year-1911})(?:年|年度)?',label): continue
        url=str(row.get('下載連結','')).strip(); parsed=urllib.parse.urlparse(url)
        host=parsed.hostname or ''
        if parsed.scheme=='https' and (host=='taiwanlottery.com' or host.endswith('.taiwanlottery.com') or host=='smcampaign.megatime.com.tw' or host.endswith('.gov.tw')):
            return url
    raise ValueError('Official archive link not found for '+str(year))

def merge(game,records,incoming):
    # Compare entire batch before modifying any existing data.
    pending={}
    for r in incoming:
        p=key(r); sig=signature(game,r)
        if p in records and signature(game,records[p])!=sig: raise ValueError('Conflicting draw '+p+'; original preserved')
        if p in pending and signature(game,pending[p])!=sig: raise ValueError('Conflicting incoming draw '+p)
        if p not in records: pending[p]=r
    records.update(pending)
    return len(pending)

def novice_latest(now):
    data=json.loads(download(NOVICE))
    if not isinstance(data,dict) or data.get('ok') is not True or not isinstance(data.get('data'),list):
        raise ValueError('Invalid public latest response')
    result={}
    for r in data['data']:
        game=r.get('game')
        if game not in GAMES: continue
        if game in result: raise ValueError('Duplicate public game')
        _,_,_,k,m,extra=GAMES[game]
        a=r['numbers']; d=date.fromisoformat(r['date']); p=r['period']
        if not isinstance(a,list) or len(a)!=k or any(type(n)!=int for n in a): raise ValueError('Invalid public main numbers')
        if d>now.date(): raise ValueError('Future public draw')
        a=sorted(a)+([r.get('special')] if extra else [])
        row={'period':int(p),'lotteryDate':d.isoformat()+'T00:00:00','drawNumberSize':a,'record_source':'novice public JSON (not official verification)','source_urls':[NOVICE]}
        if type(r.get('sales_amount')) is int and r['sales_amount']>=0: row['sellAmount']=r['sales_amount']
        if type(r.get('total_prize')) is int and r['total_prize']>=0: row['totalAmount']=r['total_prize']
        signature(game,row); result[game]=row
    if set(result)!=set(GAMES): raise ValueError('Public source missing games')
    return result

def append_contiguous(game,records,row):
    p=key(row); d=signature(game,row)[0]
    if p in records:
        merge(game,records,[row]); return 'matched',0
    if not records: raise ValueError('No existing baseline')
    last=max(records.values(),key=lambda r:(signature(game,r)[0],int(key(r))))
    ld=signature(game,last)[0]; lp=int(key(last)); n=int(p)
    if d<=ld or n<=lp: raise ValueError('Older or inconsistent public record; not appended')
    if n!=lp+1 and not (d[:4]>ld[:4] and n//1000000==lp//1000000+1 and n%1000000==1 and date.fromisoformat(d)-date.fromisoformat(ld)<=timedelta(days=7)):
        raise ValueError(f'Gap before public period {p}; latest stored {lp}; historical backfill required')
    return 'added',merge(game,records,[row])

def warning(msg):
    print('WARNING',msg)
    if os.environ.get('GITHUB_ACTIONS')=='true': print('::warning::'+str(msg).replace('%','%25').replace('\r','%0D').replace('\n','%0A'))

def run(folder,archive_path=None,offline=False,now=None):
    now=now or datetime.now(TZ); folder.mkdir(exist_ok=True,parents=True)
    ms=months(now); backup={}; archive_error=None
    if archive_path:
        backup=archive_rows(archive_path.read_bytes(),now.year)
    elif not offline:
        # Fetch annual archive only when needed, below.
        pass
    states={}; blocked=set(); any_failed=False
    for game,(endpoint,*_) in GAMES.items():
        path=folder/(game+'.json'); old=json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
        records={}
        for r in old.get('records',[]):
            p=key(r); signature(game,r)
            if p in records: raise ValueError('Duplicate existing period '+game+' '+p)
            records[p]=r
        completed=set(old.get('completed_months',[])); failed=set(old.get('failed_months',[])); errors={}; added=0; fetched=[]
        if not offline:
            for month in ms:
                if month in completed and month not in ms[:2] and month not in failed: continue
                try:
                    if game in blocked: raise ValueError('API returned 403; not retrying this game')
                    rows=fetch(game,month)
                    if not rows:
                        # A current month may legitimately have no draws yet.
                        raise ValueError('Empty month; current month may have no draws yet')
                    added+=merge(game,records,rows); completed.add(month); failed.discard(month); fetched.append(month)
                except Exception as e:
                    if isinstance(e,urllib.error.HTTPError) and e.code==403: blocked.add(game)
                    failed.add(month); errors[month]=str(e); warning(f'{game} {month}: {e}')
                if game not in blocked: time.sleep(.25)
        states[game]=(path,old,records,completed,failed,errors,added,fetched)
    if not offline and not backup and any(s[5] for s in states.values()):
        try: backup=archive_rows(download(archive_url(now.year)),now.year)
        except Exception as e:
            archive_error=str(e); warning('Online annual archive unavailable: '+archive_error)
            local=Path(__file__).resolve().parent / f'{now.year}.zip'
            if local.exists():
                try:
                    backup=archive_rows(local.read_bytes(),now.year)
                    print('Using local official annual archive:',local.name)
                except Exception as local_error:
                    warning('Local annual archive rejected: '+str(local_error))
    public={}; public_error=None
    if not offline:
        try:
            public=novice_latest(now)
            print('Public latest JSON: accessible')
        except Exception as e:
            public_error=str(e); warning('Public latest JSON unavailable: '+public_error)
    bank={}; bank_error=None
    if not offline:
        try:
            bank=bank_latest()
            print('CTBC published results: accessible')
        except Exception as e:
            bank_error=str(e); warning('CTBC unavailable: '+bank_error)
    for game,(path,old,records,completed,failed,errors,added,fetched) in states.items():
        verified=0; archive_through=None
        if backup:
            try:
                incoming=backup[game]; added+=merge(game,records,incoming); verified=len(incoming)
                archive_through=max(signature(game,r)[0] for r in incoming)
                # The latest month of the archive is not assumed complete until the fifth of the next month.
                for month in {r['lotteryDate'][:7] for r in incoming}:
                    y,m=map(int,month.split('-')); next_y,next_m=(y+1,1) if m==12 else (y,m+1)
                    if month<archive_through[:7] or (month==archive_through[:7] and now.date()>=date(next_y,next_m,5)):
                        completed.add(month); failed.discard(month)
            except Exception as e:
                archive_error=str(e); warning(game+' archive rejected: '+str(e)); any_failed=True
        backfill_added=0; public_added=0; public_status='not_checked'; public_game_error=public_error
        comparison='not_checked' if offline else compare_latest(game,public.get(game),bank.get(game),now)
        if not offline:
            try:
                for r in VERIFIED_BACKFILL.get(game,[]):
                    if signature(game,r)[0]<=now.date().isoformat():
                        if key(r) in records:
                            merge(game,records,[r])
                        else:
                            _,n=append_contiguous(game,records,r); backfill_added+=n; added+=n
                if game in public:
                    if comparison=='conflict': raise ValueError('CTBC/novice conflict; public record not appended')
                    if signature(game,public[game])[0]>expected_day(game,now): raise ValueError('Public draw newer than expected regular date; manual review')
                    public_status,public_added=append_contiguous(game,records,public[game]); added+=public_added
                    if comparison=='matched':
                        stored=records[key(public[game])]
                        stored['cross_verification']={'status':'matched','sources':[NOVICE,CTBC],'checked_at':now.isoformat()}
                elif public_error: public_status='unavailable'
            except Exception as e:
                public_status='rejected'; public_game_error=str(e); warning(game+' public sync: '+str(e))
            if public_status=='rejected' and comparison=='matched': comparison='storage_rejected'
            if comparison!='matched': warning(f'{game} CTBC / novice: {comparison}')
            print(f'{game} CTBC / novice: {comparison}')
            print(f'{game} PUBLIC: {public_status}; NEW: {public_added}; VERIFIED BACKFILL: {backfill_added}')
        # Retain failed official markers; latest-only data cannot certify a full month.
        rows=sorted(records.values(),key=lambda r:(str(r['lotteryDate'])[:10],int(key(r))))
        gaps=[]
        for a,b in zip(rows,rows[1:]):
            x,y=int(key(a)),int(key(b))
            if x//1000000==y//1000000 and y>x+1: gaps.append(f'{x+1}-{y-1}')
        if gaps: warning(game+' missing periods: '+', '.join(gaps)); any_failed=True
        latest=rows[-1]['lotteryDate'][:10] if rows else None
        out=dict(old,game=game,source=BASE+GAMES[game][0],updated_at=now.isoformat(),count=len(rows),completed_months=sorted(completed),failed_months=sorted(failed,reverse=True),records=rows,update_status={'status':'partial' if failed or gaps or not rows else 'ok','latest_draw':latest,'new_records':added,'api_months':fetched,'api_errors':errors,'annual_verified':verified,'annual_through':archive_through,'annual_error':archive_error,'period_gaps':gaps,'offline':offline,'cross_verification_status':comparison,'cross_verification_error':bank_error,'cross_verification_expected':expected_day(game,now),'public_latest_status':public_status,'public_latest_error':public_game_error,'public_latest_date':signature(game,public[game])[0] if game in public else None,'public_added':public_added,'verified_backfill_added':backfill_added})
        if fetched: out['last_api_success_at']=now.isoformat()
        tmp=path.with_suffix('.tmp'); tmp.write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8'); tmp.replace(path)
        print(f'{game} TOTAL: {len(rows)}; ADDED: {added}; ANNUAL CHECK: {verified}; LATEST: {latest}; FAILED: {sorted(failed)}')
        if failed or not rows: any_failed=True
    return 2 if any_failed else 0

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--data-dir',type=Path,default=Path('data'));p.add_argument('--archive',type=Path);p.add_argument('--offline',action='store_true');p.add_argument('--strict',action='store_true',help='Return nonzero if sync incomplete (use with always-save workflow)');args=p.parse_args()
    # Existing workflow saves diagnostics only on success; strict mode is enabled after workflow is upgraded.
    code=run(args.data_dir,args.archive,args.offline)
    if code: warning('Data sync incomplete; existing records retained. See failed_months and update_status.')
    raise SystemExit(code if args.strict else 0)
