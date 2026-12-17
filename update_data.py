"""V10.1 data sync: official API, annual archive fallback, fail-visible diagnostics."""
import argparse, copy, hashlib, csv, io, json, os, re, time, urllib.request, urllib.parse, urllib.error, zipfile
from datetime import datetime, timezone, timedelta, date
from pathlib import Path
from html.parser import HTMLParser
from data_quality import add_evidence, appear_signature, record_order, assess, month_status, record_financials
from draw_calendar import latest_expected, month_pairs, period_successor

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
            row=bank_row(game,period,date(int(y)+1911,int(m),int(d)).isoformat(),n,special)
            seq=re.search(r'依開出順序排列\s*[:：]\s*((?:\d{1,2}\s+){'+str(k-1)+r'}\d{1,2})(?!\d)',section)
            if seq:
                row['drawNumberAppear']=list(map(int,seq.group(1).split()))+([special] if game!='daily539' else [])
                appear_signature(row,k,game!='daily539')
            result[game]=row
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
    evidence={'source':'CTBC issuer results','url':CTBC,'sha256':hashlib.sha256(raw).hexdigest(),
              'observed_at':datetime.now(TZ).isoformat(),'first_public_at':None}
    return {game:dict(r,_issuer_evidence=evidence) for game,r in result.items()}

def expected_day(game,now):
    return latest_expected(game,now).isoformat()

def month_verified_through(game,records,incoming,month,now):
    target=month_pairs(game,month,now)
    if not incoming or not target:
        return False
    got={}
    for r in incoming:
        d=signature(game,r)[0]
        if d in got or d[:7]!=month:
            return False
        got[d]=int(key(r))
    stored={int(key(r)) for r in records.values() if signature(game,r)[0][:7]==month}
    if got.keys()!=target.keys() or stored!=set(got.values()):
        return False
    if any(p is not None and p!=got[d] for d,p in target.items()):
        return False
    ids=[got[d] for d in sorted(got)]
    if any(not period_successor(a,b) for a,b in zip(ids,ids[1:])):
        return False
    previous=[(signature(game,r)[0],int(key(r))) for r in records.values() if signature(game,r)[0][:7]<month]
    if previous:
        prior_day,prior_id=max(previous)
        if not period_successor(prior_id,ids[0]):
            return False
    elif not all(p is not None for p in target.values()) and ids[0]%1000000!=1:
        return False
    return True

def compare_latest(game,public,bank,now):
    if public is None or bank is None: return 'unavailable'
    if key(public)==key(bank) and signature(game,public)!=signature(game,bank): return 'conflict'
    if signature(game,public)[0]!=expected_day(game,now) or signature(game,bank)[0]!=expected_day(game,now): return 'date_mismatch'
    if key(public)!=key(bank) or signature(game,public)!=signature(game,bank): return 'conflict'
    return 'matched'

def months(now):
    return [f'{y:04d}-{m+1:02d}' for y,m in (divmod(now.year*12+now.month-1-i,12) for i in range(HISTORY_MONTHS))]

def download(url, allowed_host=None):
    # No spoofing, proxy or bypass of a forbidden response.
    for attempt in range(2):
        try:
            req = urllib.request.Request(url, headers={'User-Agent':'LottoDataResearch/1.0','Accept':'*/*'})
            with urllib.request.urlopen(req, timeout=12) as r:
                if allowed_host and urllib.parse.urlparse(r.geturl()).hostname!=allowed_host:
                    raise ValueError('Unexpected archive redirect host')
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
    if len(p) not in (8,9) or int(p[:-6])!=d.year-1911 or int(p[-6:])<1: raise ValueError('Invalid period/date')
    if not isinstance(a,list) or len(a)!=k+bool(extra) or any(type(x)!=int for x in a): raise ValueError('Invalid number count')
    main=tuple(sorted(a[:k])); s=a[k] if extra else None
    if len(set(main))!=k or any(not 1<=n<=m for n in main): raise ValueError('Invalid main numbers')
    if game=='lotto649' and (s in main or not 1<=s<=49): raise ValueError('Invalid special number')
    if game=='super638' and not 1<=s<=8: raise ValueError('Invalid second zone')
    return d.isoformat(),main,s

def fetch(game,month,now=None):
    endpoint,field,*_=GAMES[game]
    params=urllib.parse.urlencode({'period':'','month':month,'pageNum':1,'pageSize':100})
    url=BASE+endpoint+'?'+params
    raw=download(url)
    rows=json.loads(raw)['content'][field]
    checked=(now or datetime.now(TZ)).isoformat()
    evidence={'source':'Taiwan Lottery monthly API','url':url,'sha256':hashlib.sha256(raw).hexdigest(),
              'observed_at':checked,'first_public_at':None}
    if not isinstance(rows,list) or len(rows)>100: raise ValueError('Invalid API result')
    for r in rows:
        if signature(game,r)[0][:7]!=month: raise ValueError('Unexpected month')
        if now and signature(game,r)[0]>now.date().isoformat(): raise ValueError('Future API draw')
        r['_operator_evidence']=evidence
    if len({key(r) for r in rows})!=len(rows): raise ValueError('Duplicate API periods')
    return rows

def archive_rows(raw,year):
    output={}
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        for game,(_,_,cn,k,m,extra) in GAMES.items():
            expected={f'{cn}_{year}.csv',f'{cn}_{year}01_{year}12.csv'}; matches=[]
            for info in z.infolist():
                name=info.filename
                variants=[name]
                try: variants.append(name.encode('cp437').decode('cp950'))
                except UnicodeError: pass
                if any(v.rsplit('/',1)[-1] in expected for v in variants): matches.append(info)
            if year==2007 and game=='super638' and not matches:
                output[game]=[]; continue # Official catalogue has no game before its 2008 launch.
            if len(matches)!=1 or matches[0].file_size>LIMIT: raise ValueError('Missing or oversized '+str(expected))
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
            if not data: raise ValueError('Empty archive '+str(expected))
            # Annual file starts at period 1 and should not have internal holes.
            ids=sorted(map(int,data)); start=(year-1911)*1000000+1
            if ids[0]!=start or ids!=list(range(start,ids[-1]+1)): raise ValueError('Archive period gaps '+str(expected))
            output[game]=list(data.values())
    return output

def archive_url(year):
    # Government catalog is a public index; accept only HTTPS links on listed official hosts.
    for row in csv.DictReader(io.StringIO(decode(download(CATALOG)))):
        label=str(row.get('資料所屬年度','')).strip()
        if not re.fullmatch(rf'(?:{year}|{year-1911})(?:年|年度)?',label): continue
        url=str(row.get('下載連結','')).strip(); parsed=urllib.parse.urlparse(url)
        host=parsed.hostname or ''
        if parsed.scheme=='https' and (host=='taiwanlottery.com' or host.endswith('.taiwanlottery.com') or host in {'smcampaign.megatime.com.tw','cdn.taiwanlottery.com.tw'} or host.endswith('.gov.tw')):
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

def merge_official(game,records,incoming):
    trial=records.copy()
    n=GAMES[game][3]; extra=bool(GAMES[game][5])
    for raw in incoming:
        r=copy.deepcopy(raw); evidence=r.pop('_operator_evidence')
        p=key(r); signature(game,r)
        if p in trial and signature(game,r)!=signature(game,trial[p]):
            raise ValueError('Conflicting official draw '+p+'; original preserved')
        target=copy.deepcopy(trial[p]) if p in trial else r
        add_evidence(target,'official_verification',evidence)
        if p in trial:
            record_financials(game,target,r,evidence)
        if r.get('drawNumberAppear') is not None:
            try: record_order(target,r,n,extra,evidence)
            except ValueError as e: raise ValueError(f'Order validation failed for {p}: {e}') from e
        trial[p]=target
    new=len(trial)-len(records)
    records.update(trial)
    return new

def merge_issuer(game,records,raw,now):
    r=copy.deepcopy(raw); evidence=r.pop('_issuer_evidence')
    p=key(r)
    if signature(game,r)[0]>expected_day(game,now):
        raise ValueError('Issuer draw after regular expected date; calendar review')
    # Never replace existing draw values, even when source is authoritative.
    trial=records.copy()
    status,n=append_contiguous(game,trial,r)
    target=copy.deepcopy(trial[p])
    add_evidence(target,'issuer_verification',evidence)
    record_order(target,r,GAMES[game][3],bool(GAMES[game][5]),evidence)
    trial[p]=target
    records.update(trial)
    return status,n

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

def run(folder,archive_path=None,offline=False,now=None,archive_origins=None):
    now=now or datetime.now(TZ); folder.mkdir(exist_ok=True,parents=True)
    ms=months(now); backup={}; archive_error=None; archives=[]
    def register_archive(raw,year,url):
        values=archive_rows(raw,year)
        evidence={'source':'Taiwan Lottery annual CSV','url':url,
                  'sha256':hashlib.sha256(raw).hexdigest(),'observed_at':now.isoformat(),
                  'first_public_at':None}
        for game in GAMES:
            for row in values[game]:
                if signature(game,row)[0]>now.date().isoformat():
                    raise ValueError('Future draw found in annual archive')
                row['_operator_evidence']=evidence
        archives.append((year,values))
        return values
    if archive_path:
        for local in ([archive_path] if isinstance(archive_path,Path) else archive_path):
            if not re.fullmatch(r'20\d{2}\.zip',local.name):
                raise ValueError('Archive filename must be YYYY.zip')
            year=int(local.stem)
            values=register_archive(local.read_bytes(),year,(archive_origins or {}).get(year,'local:'+local.name))
            if year==now.year: backup=values
    elif not offline:
        # Fetch annual archive only when needed, below.
        pass
    states={}; blocked=set(); any_failed=False; conflicts={g:[] for g in GAMES}; verified_to_date={g:None for g in GAMES}; reopened_months={}
    for game,(endpoint,*_) in GAMES.items():
        path=folder/(game+'.json'); old=json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
        records={}
        for r in old.get('records',[]):
            p=key(r); signature(game,r)
            if p in records: raise ValueError('Duplicate existing period '+game+' '+p)
            records[p]=r
        completed, failed, reopened_months[game] = month_status(old.get('completed_months',[]),old.get('failed_months',[]),now.strftime('%Y-%m'))
        errors={}; added=0; fetched=[]
        if not offline:
            for month in ms:
                if month in completed and month not in ms[:2] and month not in failed: continue
                try:
                    if game in blocked: raise ValueError('API returned 403; not retrying this game')
                    rows=fetch(game,month,now)
                    if not rows:
                        # A current month may legitimately have no draws yet.
                        raise ValueError('Empty month; current month may have no draws yet')
                    added+=merge_official(game,records,rows)
                    # The ongoing month is observations to date, not full archive coverage.
                    if month_verified_through(game,records,rows,month,now):
                        failed.discard(month)
                        if month==now.strftime('%Y-%m'):
                            verified_to_date[game]=max(signature(game,r)[0] for r in rows)
                        else: completed.add(month)
                    else:
                        completed.discard(month); failed.add(month)
                        errors[month]='Official API responded, but complete coverage to the expected date was not demonstrated'
                    fetched.append(month)
                except Exception as e:
                    if isinstance(e,urllib.error.HTTPError) and e.code==403: blocked.add(game)
                    if any(k in str(e).lower() for k in ('conflict','order validation')): conflicts[game].append(str(e))
                    completed.discard(month); failed.add(month); errors[month]=str(e); warning(f'{game} {month}: {e}')
                if game not in blocked: time.sleep(.25)
        states[game]=(path,old,records,completed,failed,errors,added,fetched)
    if not offline and not backup and any(s[5] for s in states.values()):
        try:
            url=archive_url(now.year)
            backup=register_archive(download(url,urllib.parse.urlparse(url).hostname),now.year,url)
        except Exception as e:
            archive_error=str(e); warning('Online annual archive unavailable: '+archive_error)
            local=Path(__file__).resolve().parent / f'{now.year}.zip'
            if local.exists():
                try:
                    backup=register_archive(local.read_bytes(),now.year,'local:'+local.name)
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
        for archive_year, current_archive in sorted(archives,key=lambda x:x[0]):
            try:
                incoming=current_archive[game]
                if not incoming: continue
                added+=merge_official(game,records,incoming); verified+=len(incoming)
                archive_through=max(signature(game,r)[0] for r in incoming)
                # The latest month of the archive is not assumed complete until the fifth of the next month.
                for month in {r['lotteryDate'][:7] for r in incoming}:
                    y,m=map(int,month.split('-')); next_y,next_m=(y+1,1) if m==12 else (y,m+1)
                    if now.date()>=date(next_y,next_m,1):
                        month_rows=[r for r in incoming if r['lotteryDate'][:7]==month]
                        if month_verified_through(game,records,month_rows,month,now):
                            completed.add(month); failed.discard(month)
                        elif month in failed:
                            warning(game+' annual month cannot clear missing coverage: '+month)
            except Exception as e:
                archive_error=str(e); warning(game+' archive rejected: '+str(e)); any_failed=True
                if any(k in str(e).lower() for k in ('conflict','order validation')): conflicts[game].append(str(e))
        backfill_added=0; public_added=0; public_status='not_checked'; public_game_error=public_error
        comparison='not_checked' if offline else compare_latest(game,public.get(game),bank.get(game),now)
        issuer_status='not_checked' if offline else 'unavailable'
        if game in bank:
            try:
                if comparison=='conflict': raise ValueError('Issuer and public source conflict')
                issuer_status,amount=merge_issuer(game,records,bank[game],now)
                added+=amount
            except Exception as e:
                issuer_status='conflict' if 'conflict' in str(e).lower() else 'rejected'
                if issuer_status=='conflict': conflicts[game].append(str(e))
                warning(game+' issuer sync: '+str(e))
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
        if offline:
            # Preserve prior online transport evidence; offline verification is not a fresh check.
            for name in ('api_months','api_errors','annual_error','cross_verification_status','cross_verification_error',
                         'cross_verification_expected','public_latest_status','public_latest_error','public_latest_date'):
                if name in old.get('update_status',{}):
                    out['update_status'][name]=old['update_status'][name]
            if not archive_through:
                out['update_status']['annual_through']=old.get('update_status',{}).get('annual_through')
        out['update_status'].update(assess(rows,GAMES[game][3],bool(GAMES[game][5]),gaps,failed,
            expected_day(game,now),now,api_state='not_checked' if offline else 'partial' if errors and fetched else
            'unavailable' if errors else 'responded' if fetched else 'not_needed',
            archive_state='verified' if verified else 'unavailable' if archive_error else 'not_checked',
            issuer_state=issuer_status,offline=offline,conflicts=conflicts[game]))
        prior_reopened=old.get('update_status',{}).get('integrity',{}).get('legacy_months_reopened',[])
        if reopened_months[game] or prior_reopened:
            out['update_status']['integrity']['legacy_months_reopened']=sorted(set(prior_reopened) | set(reopened_months[game]))
        if verified_to_date[game]:
            out['update_status']['integrity']['current_month_verified_through']=verified_to_date[game]
        if fetched: out['last_api_success_at']=now.isoformat()
        tmp=path.with_suffix('.tmp'); tmp.write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8'); tmp.replace(path)
        print(f'{game} TOTAL: {len(rows)}; ADDED: {added}; ANNUAL CHECK: {verified}; LATEST: {latest}; FAILED: {sorted(failed)}')
        if failed or not rows: any_failed=True
    return 2 if any_failed else 0

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--data-dir',type=Path,default=Path('data'));p.add_argument('--archive',type=Path,action='append',help='Verified YYYY.zip annual file; repeat for multiple years');p.add_argument('--offline',action='store_true');p.add_argument('--strict',action='store_true',help='Return nonzero if sync incomplete (use with always-save workflow)');args=p.parse_args()
    # Existing workflow saves diagnostics only on success; strict mode is enabled after workflow is upgraded.
    code=run(args.data_dir,args.archive,args.offline)
    if code: warning('Data sync incomplete; existing records retained. See failed_months and update_status.')
    raise SystemExit(code if args.strict else 0)
