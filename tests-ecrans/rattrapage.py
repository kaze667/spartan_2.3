import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from banc import sync_playwright, ouvrir

# Séance ratée (mardi, dans les fausses données) : l'ajouter à la séance du
# jour doit faire disparaître la carte et allonger la séance du jour.
with sync_playwright() as p:
    b, pg, erreurs = ouvrir(p)
    pg.goto('http://localhost:5199/'); pg.wait_for_timeout(3000)
    carte = pg.locator('section[aria-labelledby="t-manquee"]')
    if not carte.count(): erreurs.append('carte séance ratée absente')
    avant = pg.locator('section[aria-label="Séance du jour"] h2').first.inner_text()
    pg.get_by_role('button', name='L\'ajouter à la séance du jour').click(); pg.wait_for_timeout(800)
    if carte.count(): erreurs.append('carte toujours là après le choix')
    apres = pg.locator('section[aria-label="Séance du jour"] h2').first.inner_text()
    print('avant :', avant, '| après :', apres)
    if 'rattrapage' not in apres: erreurs.append('séance du jour pas fusionnée')
    print('erreurs :', erreurs or 'aucune')
    b.close()

sys.exit(1 if erreurs else 0)
