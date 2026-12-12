import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from banc import sync_playwright, ouvrir

# Bascule profil / face de l'animation pendant la séance guidée.
with sync_playwright() as p:
    b, pg, erreurs = ouvrir(p)
    pg.goto('http://localhost:5199/'); pg.wait_for_timeout(3000)
    pg.click('nav[aria-label="Navigation rapide"] >> text=Séance'); pg.wait_for_timeout(1500)
    for c in ['Bien dormi', 'Aucune', 'En forme']:
        pg.click(f'text={c}')
    pg.get_by_role('button', name="Entrer dans l'arène").click(); pg.wait_for_timeout(1200)
    pg.get_by_role('button', name='Face', exact=True).click(); pg.wait_for_timeout(800)
    pg.screenshot(path='/tmp/e2e/seance_face.png', clip={'x': 0, 'y': 60, 'width': 390, 'height': 560})
    print("erreurs :", erreurs or "aucune")
    b.close()

sys.exit(1 if erreurs else 0)
