import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from banc import sync_playwright, ouvrir

# Version sans matériel lancée depuis l'accueil : la séance guidée doit
# l'annoncer et ne plus proposer d'exercice à barre ou à machine.
with sync_playwright() as p:
    b, pg, erreurs = ouvrir(p)
    pg.goto('http://localhost:5199/'); pg.wait_for_timeout(3000)
    pg.get_by_role('button', name='Pas de salle aujourd\'hui ? Version sans matériel').click(); pg.wait_for_timeout(2000)
    texte = pg.inner_text('main')
    if 'sans matériel' not in texte: erreurs.append('séance pas annoncée sans matériel')
    if pg.get_by_role('switch', name='Sans matériel').get_attribute('aria-checked') != 'true': erreurs.append('interrupteur pas activé')
    for mot in ('Barre', 'Machine', 'Poulie', 'Haltère'):
        if mot.lower() in texte.lower().split('sans équivalent')[0].split('exercices')[-1]:
            erreurs.append(f'encore un exercice avec « {mot} »')
    pg.screenshot(path='/tmp/e2e/hotel.png', full_page=True)
    print('erreurs :', erreurs or 'aucune')
    b.close()

sys.exit(1 if erreurs else 0)
