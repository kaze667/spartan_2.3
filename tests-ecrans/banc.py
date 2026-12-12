# Banc d'essai des écrans connectés, avec des données fictives.
#
# Les requêtes vers Supabase sont interceptées et reçoivent un faux profil,
# un programme et un historique (rien ne part vers la vraie base). Sert à
# voir et vérifier les écrans qui demandent d'être connecté.
#
# Utilisation (Python + Playwright) :
#   npx tsx tests-ecrans/programme.ts      # régénère programme.json
#   npx vite --port 5199 &                 # lance l'appli
#   python3 tests-ecrans/verifier.py       # parcourt les écrans
import json, re, time, base64, subprocess, os, sys, datetime
from playwright.sync_api import sync_playwright
PROJ=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Adresse Supabase : fichier .env en local, variable d'environnement sur GitHub Actions.
env=dict(l.split('=',1) for l in open(PROJ+'/.env').read().splitlines() if '=' in l) if os.path.exists(PROJ+'/.env') else {}
URL=(os.environ.get('VITE_SUPABASE_URL') or env['VITE_SUPABASE_URL']).strip(); REF=re.search(r'https://([a-z0-9]+)\.',URL).group(1)
prog=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'programme.json')))
UID='11111111-1111-1111-1111-111111111111'
# Date figée (un jeudi, jour de séance dans programme.json) : les écrans
# sont les mêmes quel que soit le jour où l'on lance les tests.
JOUR=datetime.date(2026,12,10)
def b64(o): return base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
exp=int(time.time())+3600*24
jwt=b64({'alg':'HS256','typ':'JWT'})+'.'+b64({'sub':UID,'exp':exp,'role':'authenticated','aud':'authenticated','email':'lucas@test.fr'})+'.sig'
user={'id':UID,'aud':'authenticated','role':'authenticated','email':'lucas@test.fr','app_metadata':{},'user_metadata':{},'created_at':'2026-09-01T00:00:00Z'}
session={'access_token':jwt,'refresh_token':'r','expires_at':exp,'expires_in':86400,'token_type':'bearer','user':user}
hautB=next(s for s in prog['weeks'][2]['sessions'] if s['day']=='Jeudi')
perfs=[]
for i,(d,f) in enumerate([('2026-12-03',1.0),('2026-11-26',0.95),('2026-11-19',0.9),('2026-11-12',0.85),('2026-11-05',0.8)]):
    for ex in hautB['exercises']:
        if ex['name'] in ('Étirements Poitrine','Rotation Thoracique','Cat-Cow','Gainage Planche','Dead Bug'): continue
        kg=round(40*f*2)/2
        perfs.append({'id':f'p{i}{ex["name"]}','user_id':UID,'exercise_name':ex['name'],'training_date':d,'weight_kg':kg,'sets_reps':f"{ex['sets']}×{ex['reps']}",'target_sets':ex['sets'],'target_reps':ex['reps'],
          'sets_data':{'completed':True,'series':[{'kg':kg,'reps':10-j,'ressenti':'correct'} for j in range(ex['sets'])],'reps_objectif':8,'reps_haut':10}})
TABLES={
 'profiles':[{'id':UID,'full_name':'Lucas','sleep_target_hours':8,'carb_cycling':True,'onboarding_completed':True,'tutorial_done_at':'2026-12-01T08:00:00Z','gender':'homme','weight_kg':72,'target_weight_kg':75,'height_cm':178,'age':20,'physical_goal':'Prise de masse','training_frequency':4,'sport_discipline':'musculation','fitness_level':'intermediaire'}],
 'training_programs':[{'id':'prog1','user_id':UID,'is_active':True,'version':1,'title':'Programme Hypertrophie','duration_weeks':8,'created_at':'2026-11-23T08:00:00Z','program_data':prog,'ai_notes':'','semaine1':prog['weeks'][0]['sessions']},
   {'id':'prog0','user_id':UID,'is_active':False,'version':0,'title':'Programme Force','duration_weeks':6,'created_at':'2026-10-12T08:00:00Z','program_data':{'weeks':[]},'ai_notes':'','semaine1':[{},{},{}]}],
 'exercise_performances':perfs,
 'progress_logs':[{'id':f'w{k}','user_id':UID,'logged_at':(JOUR-datetime.timedelta(days=k*2)).isoformat(),'weight_kg':round(72.4-k*0.04+(0.5 if k%3==0 else -0.2),1)} for k in range(15)],
 'calorie_plans':[{'id':'cp1','user_id':UID,'daily_calories':2600,'protein_g':150,'carbs_g':330,'fat_g':75,'notes':None,'is_active':True,'created_at':'2026-11-01T08:00:00Z'}],
 'meal_log_entries':[{'id':f'm{k}{s}','user_id':UID,'log_date':(JOUR-datetime.timedelta(days=k)).isoformat(),'meal_slot':s,'recipe_id':None,'recipe_name':'Repas','calories':c,'protein_g':pr,'carbs_g':80,'fat_g':20,'created_at':'2026-12-01T08:00:00Z'} for k in range(1,26) for s,c,pr in [('petit_dejeuner',600,12),('dejeuner',1000,45),('diner',1000,40)]],
 'sleep_log':[{'id':f's{k}','user_id':UID,'log_date':(JOUR-datetime.timedelta(days=k)).isoformat(),'hours':h,'quality':q,'bedtime':c,'wake_time':l,'energy':e,'soreness':cb} for k,(h,q,c,l,e,cb) in enumerate([(5.5,1,'01:30:00','07:00:00',1,1),(7,2,'00:00:00','07:00:00',0,0),(8,3,'23:00:00','07:00:00',0,0),(6.5,2,'00:30:00','07:00:00',1,0),(7.5,3,'23:30:00','07:00:00',0,1),(8.5,3,'01:00:00','09:30:00',None,None),(7,2,'00:00:00','07:00:00',None,None)])],
 'workout_streaks':[{'user_id':UID,'current_streak':3,'longest_streak':5,'last_workout_date':'2026-12-08'}],
}
from urllib.parse import urlparse, parse_qsl
def filtrer(rows, u):
    # Filtres simples de PostgREST : col=eq.valeur et limit.
    for k,v in parse_qsl(urlparse(u).query):
        if v.startswith('eq.'):
            val=v[3:]
            rows=[r for r in rows if str(r.get(k)).lower()==val.lower()]
    lim=dict(parse_qsl(urlparse(u).query)).get('limit')
    return rows[:int(lim)] if lim else rows

def handler(route, request):
    u=request.url
    if '/auth/v1/user' in u: return route.fulfill(status=200, content_type='application/json', body=json.dumps(user))
    if '/auth/v1/token' in u: return route.fulfill(status=200, content_type='application/json', body=json.dumps(session))
    m=re.search(r'/rest/v1/([a-z_]+)',u)
    if m:
        if request.method=='POST':
            # Ajout : renvoie les lignes envoyées (avec un id), une seule si
            # l'appli la demande (.single()).
            try: corps=json.loads(request.post_data or '[]')
            except Exception: corps=[]
            lignes=[dict(x, id=x.get('id', f'nouveau{i}'), created_at=x.get('created_at','2026-12-10T08:00:00Z')) for i,x in enumerate(corps if isinstance(corps,list) else [corps])]
            if 'vnd.pgrst.object' in request.headers.get('accept',''):
                return route.fulfill(status=201, content_type='application/json', body=json.dumps(lignes[0] if lignes else {}))
            return route.fulfill(status=201, content_type='application/json', body=json.dumps(lignes))
        if request.method!='GET': return route.fulfill(status=201, content_type='application/json', body='[]')
        rows=filtrer(TABLES.get(m.group(1),[]), u)
        acc=request.headers.get('accept','')
        if 'vnd.pgrst.object' in acc:
            if rows: return route.fulfill(status=200, content_type='application/json', body=json.dumps(rows[0]))
            return route.fulfill(status=406, content_type='application/json', body=json.dumps({'code':'PGRST116','message':'0 rows','details':'','hint':None}))
        return route.fulfill(status=200, content_type='application/json', body=json.dumps(rows), headers={'content-range':f'0-{max(len(rows)-1,0)}/{len(rows)}'})
    if '/functions/v1/' in u: return route.fulfill(status=202, body='{}')
    return route.fulfill(status=200, body='{}')

def ouvrir(p, w=390, h=844):
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':w,'height':h}, device_scale_factor=2, timezone_id='Indian/Reunion', locale='fr-FR')
    ctx.add_init_script(f"localStorage.setItem('sb-{REF}-auth-token', {json.dumps(json.dumps(session))});")
    ctx.route(re.compile(r'.*supabase\.co.*'), handler)
    pg=ctx.new_page(); errs=[]
    pg.clock.set_system_time(datetime.datetime(2026,12,10,10,0,tzinfo=datetime.timezone(datetime.timedelta(hours=4))))
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append('console '+m.text) if m.type=='error' else None)
    return b, pg, errs
