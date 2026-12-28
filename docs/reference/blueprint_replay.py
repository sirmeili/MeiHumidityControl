"""Replay recorded Home Assistant history through the bathroom fan BLUEPRINT.

Reference tool, not part of the integration. It renders the blueprint's own
trigger and loop templates with Jinja every 30 seconds against recorded states,
so you can see what the blueprint would have done, and compare the new engine
against it.

Usage:
    python blueprint_replay.py HISTORY.json bathroom_humidity_fan.yaml START END ALERT_AFTER_MIN

HISTORY.json: Home Assistant history in the shape {"data": {"entities": [
    {"entity_id": ..., "states": [{"state": ..., "last_changed": ISO}, ...]}]}}
START/END: local ISO times, e.g. 2026-12-27T11:30
Entity ids and input values are the master bath's, set below.

Approximations: triggers are re-implemented in Python (numeric_state "for"
with arming, the template trigger rendered); the fan is assumed to stay on
during a run; manual triggers and restarts are not simulated.
"""
import json, sys, yaml, jinja2, datetime as dt
H, BP, start, end, maxrt = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], float(sys.argv[5])
d = json.load(open(H))['data']['entities']
S = {e['entity_id']: [(dt.datetime.fromisoformat(s['last_changed']), s['state']) for s in e['states']] for e in d}
HUM='sensor.master_bathroom_environmental_sensor_humidity'; REF='sensor.master_bedroom_environmental_sensor_humidity'
RATE='sensor.master_bathroom_master_bathroom_environmental_sensor_master_bathroom_humidity_rate'; WHF='switch.whole_house_fan'; FAN='fan.x'
def st(e, t):
    if e == FAN: return 'on'
    v = 'unknown'
    for ts, s in S.get(e, []):
        if ts <= t: v = s
        else: break
    return v
class L(yaml.SafeLoader): pass
L.add_constructor('!input', lambda l, n: ('INPUT', l.construct_scalar(n)))
bp = yaml.load(open(BP), Loader=L)
inputs = dict(humidity_sensor=HUM, reference_sensor=REF, rate_sensor=RATE, fan=FAN, pause_entities=[WHF],
              on_offset=10, reference_rise_rate=0.3, rise_rate=1.0, high_humidity=80, drop_margin=5, settled_rate=0.15, settled_hold=3,
              off_offset=5, min_runtime=10, max_runtime=maxrt, extra_runtime=60, hard_cap=180, no_help_minutes=20, no_help_drop=2, manual_timer='timer.x', alert_actions=[])
res = lambda v: inputs[v[1]] if isinstance(v, tuple) and v[0] == 'INPUT' else v
env = jinja2.Environment()
def flt(x, dd=0.0):
    try: return float(x)
    except: return dd
env.filters['float'] = flt
class N:
    def __init__(s, t): s.t = t
    def timestamp(s): return s.t.timestamp()
def render(tpl, t, v):
    env.tests['is_state'] = lambda e, s: st(e, t) == s
    out = env.from_string(str(tpl)).render(states=lambda e: st(e, t), has_value=lambda e: st(e, t) not in ('unknown','unavailable',''),
        is_state=lambda e, s: st(e, t) == s, now=lambda: N(t), **v).strip()
    try: return float(out)
    except: return {'True': True, 'False': False}.get(out, out)
def ev(x, t, v):
    x = res(x); return render(x, t, v) if isinstance(x, str) and '{' in x else x
def tv(t):
    v = {}
    for k, x in bp['trigger_variables'].items(): v[k] = res(x)
    for k, x in bp['variables'].items(): v[k] = ev(x, t, v)
    return v
acts = bp['actions']
runvars = [a for a in acts if 'variables' in a and 'start_humidity' in a['variables']][0]['variables']
loop = [a for a in acts if 'repeat' in a][0]['repeat']
alert_if = [a for a in acts if 'if' in a and 'shower_run' in str(a['if'])][-1]
extra = [x for x in alert_if['then'] if 'repeat' in x][0]['repeat']
trig_tpl = [x for x in bp['triggers'] if x['trigger'] == 'template'][0]['value_template']
tz = S[HUM][0][0].tzinfo
t = dt.datetime.fromisoformat(start).replace(tzinfo=tz); tend = dt.datetime.fromisoformat(end).replace(tzinfo=tz)
step = dt.timedelta(seconds=30)
since = {k: None for k in ('rising','high','ref')}; armed = {k: False for k in since}
run = None; phase = None
fmt = lambda x: x.strftime('%H:%M')
while t <= tend:
    if run is None:
        v = tv(t)
        conds = {'rising': flt(st(RATE,t),0) > 1.0, 'high': flt(st(HUM,t),0) > 80, 'ref': render(trig_tpl, t, v) is True}
        fired = None
        for k, c in conds.items():
            if not c: armed[k] = True; since[k] = None
            elif armed[k]:
                since[k] = since[k] or t
                if (t - since[k]).total_seconds() >= {'rising':60,'high':120,'ref':120}[k]: fired = fired or k
        if fired:
            v['trigger'] = {'id': {'rising':'rising','high':'high','ref':'above_reference'}[fired]}
            for k, x in runvars.items(): v[k] = ev(x, t, v)
            run = dict(v=v, start=t); phase = 'main'
            print(f"{fmt(t)} fan on [{fired}] bath {st(HUM,t)} bed {st(REF,t)}")
            for k in armed: armed[k] = False; since[k] = None
    else:
        v = run['v']
        if phase == 'main':
            for k, x in loop['sequence'][1]['variables'].items(): v[k] = ev(x, t, v)
            if v.get('falling_since') and not run.get('fell'): run['fell']=t; print(f"   {fmt(t)} shower over (2% below peak {v['peak_humidity']})")
            if render(loop['until'][0]['value_template'], t, v) is True:
                if v['fan_off'] or v.get('not_helping') or (v['room_is_clear']):
                    print(f"{fmt(t)} fan off: {'not helping' if v.get('not_helping') else 'clear'} ({(t-run['start']).seconds//60} min) bath {st(HUM,t)} bed {st(REF,t)}"); run=None
                elif v['shower_run']:
                    print(f"   {fmt(t)} ALERT (bath {st(HUM,t)}, peak {v['peak_humidity']})"); v['extra_started']=t.timestamp(); phase='extra'
                else:
                    print(f"{fmt(t)} fan off: timed out, no alert"); run=None
        else:
            for k, x in extra['sequence'][1]['variables'].items(): v[k] = ev(x, t, v)
            if render(extra['until'][0]['value_template'], t, v) is True:
                why = 'clear' if v['room_is_clear'] else 'overall limit' if v.get('capped') else 'extra time used'
                print(f"{fmt(t)} fan off: {why} ({(t-run['start']).seconds//60} min) bath {st(HUM,t)} bed {st(REF,t)}"); run=None
    t += step
if run: print('still running at end', st(HUM, tend))
