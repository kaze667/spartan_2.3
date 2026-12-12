import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import banc
from banc import sync_playwright, ouvrir

# Objectif daté : ajouté depuis l'accueil, avec une estimation d'arrivée.
# Calendrier de régularité sur la page Progrès. Carte de fin de cycle quand
# le programme se termine dans moins d'une semaine.
with sync_playwright() as p:
    b, pg, erreurs = ouvrir(p)
    pg.goto('http://localhost:5199/'); pg.wait_for_timeout(3000)
    carte = pg.locator('section[aria-labelledby="t-objectifs"]')
    if not carte.count(): erreurs.append('carte des objectifs absente')
    else:
        carte.get_by_role('button', name='Ajouter').click()
        carte.locator('select').select_option(label='Développé militaire haltères')
        carte.get_by_placeholder('100').fill('60')
        carte.get_by_role('button', name='Enregistrer').click(); pg.wait_for_timeout(600)
        t = carte.inner_text()
        if 'Développé militaire haltères : 60 kg' not in t: erreurs.append('objectif pas affiché : ' + t[:200])
        if 'tu y seras vers le' not in t: erreurs.append('pas d\'estimation d\'arrivée')
        carte.screenshot(path='/tmp/e2e/objectifs.png')
    if pg.locator('section[aria-labelledby="t-fin-cycle"]').count(): erreurs.append('fin de cycle affichée trop tôt')
    b.close()

    # Programme commencé il y a 8 semaines moins 3 jours.
    banc.TABLES['training_programs'][0]['created_at'] = '2026-10-16T08:00:00Z'
    b, pg, err2 = ouvrir(p)
    pg.goto('http://localhost:5199/'); pg.wait_for_timeout(3000)
    fin = pg.locator('section[aria-labelledby="t-fin-cycle"]')
    if not fin.count(): erreurs.append('carte de fin de cycle absente')
    else: fin.screenshot(path='/tmp/e2e/fin_cycle.png')
    pg.goto('http://localhost:5199/?view=progress'); pg.wait_for_timeout(2500)
    reg = pg.locator('section[aria-labelledby="t-regularite"]')
    if not reg.count(): erreurs.append('calendrier de régularité absent')
    else: reg.screenshot(path='/tmp/e2e/regularite.png')
    erreurs += err2
    print('erreurs :', erreurs or 'aucune')
    b.close()

sys.exit(1 if erreurs else 0)
