"""V10.5: independent transport, coverage, verification and draw-order diagnostics."""
from collections import Counter
from datetime import date

def appear_signature(row, count, has_extra):
    a = row.get('drawNumberAppear')
    if a is None:
        return None
    b = row['drawNumberSize']
    if (not isinstance(a, list) or len(a) != count + has_extra
            or any(type(x) is not int for x in a)
            or sorted(a[:count]) != sorted(b[:count])
            or (has_extra and a[count] != b[count])):
        raise ValueError('Draw order is not a permutation of the verified main numbers and extra number')
    return tuple(a)

def add_evidence(row, field, evidence):
    prior = row.get(field, [])
    if not isinstance(prior, list):
        raise ValueError('Malformed evidence: '+field)
    # Do not overwrite or grow a list on repeated reads of the same publication.
    ident = ('source', 'url', 'sha256', 'values')
    if not any(all(x.get(k) == evidence.get(k) for k in ident) for x in prior):
        row[field] = prior + [evidence]

def record_order(row, incoming, n, extra, evidence):
    new = appear_signature(incoming, n, extra)
    if new is None:
        return
    old = appear_signature(row, n, extra)
    if old is not None and old != new:
        raise ValueError('Draw order conflict; original retained')
    row['drawNumberAppear'] = list(new)
    add_evidence(row, 'draw_order_verification', dict(evidence, values=list(new)))

def assess(rows, n, extra, gaps, failed, expected, now, *, api_state, archive_state, issuer_state, offline, conflicts):
    last = rows[-1] if rows else {}
    latest = last.get('lotteryDate', '')[:10]
    dates = Counter(r['lotteryDate'][:10] for r in rows)
    duplicates = sorted(d for d,c in dates.items() if c>1)
    future_dates = sorted(d for d in dates if d>now.date().isoformat())
    order = Counter()
    bad = []
    for r in rows:
        try:
            v = appear_signature(r, n, extra)
            order['missing' if v is None else 'source_verified' if r.get('draw_order_verification') else 'consistent_unverified'] += 1
        except ValueError:
            order['invalid'] += 1
            bad.append(str(r['period']))
    operator_count = sum(bool(r.get('official_verification')) for r in rows)
    official = bool(last.get('official_verification'))
    issuer = bool(last.get('issuer_verification'))
    dual = last.get('cross_verification', {}).get('status') == 'matched'
    latest_conflict=any(str(last.get('period')) in msg for msg in conflicts) if last else False
    verification = ('conflict' if latest_conflict or issuer_state == 'conflict' else 'operator_verified' if official else
                    'issuer_verified' if issuer else 'dual_source_matched' if dual else 'unverified')
    freshness = 'unknown' if not latest else 'current_for_regular_schedule' if latest == expected else 'behind_regular_schedule' if latest < expected else 'calendar_review'
    structural = 'missing_periods' if gaps else 'review_required' if duplicates or future_dates or conflicts else 'no_internal_period_gaps' if rows else 'unavailable'
    return {
       'refresh': {'mode':'offline' if offline else 'online','monthly_api':api_state,'annual_archive':archive_state,'issuer_page':issuer_state,'freshness':freshness},
       'integrity': {'period_coverage':structural,'months_pending_official_coverage':sorted(failed),
          'latest_official_verified':official,'official_verified_count':operator_count,
          'duplicate_dates':duplicates,'future_dates':future_dates,'conflicts':conflicts,
          'checked_through':latest or None},
       'verification': {'latest':verification,'operator_rows':operator_count,'issuer_rows':sum(bool(r.get('issuer_verification')) for r in rows)},
       'draw_order': {k:order[k] for k in ('source_verified','consistent_unverified','missing','invalid')} | {'invalid_periods':bad},
    }


PRIZE_TIERS = {
    'daily539': ('d539JackpotAssign','d539SecondAssign','d539ThirdAssign','d539FourthAssign'),
    'lotto649': ('jackpotAssign','secondAssign','thirdAssign','fourthAssign','fifthAssign','sixthAssign','seventhAssign','normalAssign'),
    'super638': tuple('super638'+name+'Assign' for name in
        ('Jackpot','Second','Third','Fourth','Fifth','Sixth','Seventh','Eighth','Ninth','Normal')),
}

def money(value):
    return type(value) is int and value >= 0

def prize_tier(value):
    return isinstance(value,dict) and all(money(value.get(k)) for k in ('winnerCount','perPrize'))

def month_status(completed, failed, current_month):
    """Legacy overlaps or open-month completions default to pending, never verified."""
    completed, failed = set(completed), set(failed)
    reopened = sorted((completed & failed) | {m for m in completed if m >= current_month})
    return completed.difference(reopened), failed.union(reopened), reopened

def record_financials(game, target, incoming, evidence):
    """Missing-only on official rows; never replace or fill invalid existing values."""
    filled, conflicts = [], []
    for field in ('sellAmount','totalAmount',*PRIZE_TIERS[game]):
        check = money if field in ('sellAmount','totalAmount') else prize_tier
        val = incoming.get(field)
        if not check(val):
            continue
        prior = target.get(field)
        if prior is None:
            target[field] = val
            filled.append(field)
        elif prior != val:
            conflicts.append(field)
    if filled:
        add_evidence(target,'financial_verification',dict(evidence,values=filled))
    if conflicts:
        add_evidence(target,'financial_conflicts',dict(evidence,values=conflicts))
    return filled, conflicts

def audit_snapshot(game, doc, current_month=None):
    """Count field availability separately from eligibility and source status."""
    b = {'daily539':(5,39,0),'lotto649':(6,49,49),'super638':(6,38,8)}[game]
    from draw_calendar import period_successor
    n, maximum, extra = b
    rows = doc['records']
    periods, dates, missing, counts = Counter(), Counter(), {}, Counter()
    year_periods = set()
    sources = Counter()
    for row in rows:
        rawdate = str(row.get('lotteryDate',''))[:10]
        period = str(row.get('period',''))
        try:
            dt = date.fromisoformat(rawdate)
            if rawdate != dt.isoformat():
                raise ValueError
            dates[rawdate] += 1
        except ValueError:
            dt = None
            counts['invalid_date'] += 1
        if period.isascii() and period.isdigit() and len(period) in (8,9):
            periods[period] += 1
        if (not (period.isascii() and period.isdigit() and len(period) in (8,9)) or
                not (1 <= int(period[-6:]) <= 366) or
                (dt is not None and dt.year != 1911+int(period[:-6]))):
            counts['invalid_period'] += 1
        else:
            year_periods.add(int(period))
        a = row.get('drawNumberSize')
        valid_main = (isinstance(a,list) and len(a)==n+bool(extra) and
            all(type(x) is int and 1<=x<=maximum for x in a[:n]) and len(set(a[:n]))==n)
        if not valid_main:
            counts['invalid_main'] += 1
        if extra and (not isinstance(a,list) or len(a)!=n+1 or type(a[n]) is not int or
                      not 1<=a[n]<=extra or (game=='lotto649' and a[n] in a[:n])):
            counts['invalid_extra'] += 1
        gaps = []
        if row.get('drawNumberAppear') is None:
            gaps.append('order')
        elif valid_main:
            try: appear_signature(row,n,bool(extra))
            except ValueError: counts['invalid_order'] += 1
        for key in ('sellAmount','totalAmount'):
            if not money(row.get(key)): gaps.append(key)
        bad_tiers = [key for key in PRIZE_TIERS[game] if not prize_tier(row.get(key))]
        if bad_tiers: gaps.append('prize_tiers')
        if gaps: missing.setdefault(period,[]).append(gaps)
        counts.update(gaps)
        sources['operator_verified' if row.get('official_verification') else
                'issuer_verified' if row.get('issuer_verification') else
                'cross_source_matched' if (row.get('cross_verification') or {}).get('status')=='matched' else
                'not_attested_in_snapshot'] += 1
    ordered = sorted(year_periods)
    ranges = [[a+1,b-1] for a,b in zip(ordered,ordered[1:]) if a//1000000==b//1000000 and not period_successor(a,b)]
    c,f = map(set,(doc.get('completed_months',[]),doc.get('failed_months',[])))
    keys = ('invalid_date','invalid_period','invalid_main','invalid_extra','invalid_order',
            'order','sellAmount','totalAmount','prize_tiers')
    return {'rows':len(rows),'date_range':[min(dates,default=None),max(dates,default=None)],
            'counts':{k:counts[k] for k in keys},
            'duplicate_dates':{k:v for k,v in sorted(dates.items()) if v>1},
            'duplicate_periods':{k:v for k,v in sorted(periods.items()) if v>1},
            'internal_period_gaps':ranges,'month_overlap':sorted(c&f),
            'open_month_marked_complete':sorted(m for m in c if current_month and m>=current_month),
            'sources':dict(sorted(sources.items())), 'missing_by_period':missing}
