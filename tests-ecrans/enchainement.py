import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from banc import sync_playwright, ouvrir

# Circuit : après la première série du premier exercice, on passe au
# deuxième exercice sans repos, et l'étiquette annonce le tour.
with sync_playwright() as p:
    b, pg, erreurs = ouvrir(p)
    pg.goto('http://localhost:5199/'); pg.wait_for_timeout(3000)
    pg.click('nav[aria-label="Navigation rapide"] >> text=Séance'); pg.wait_for_timeout(1500)
    for c in ['Bien dormi', 'Aucune', 'En forme']:
        pg.click(f'text={c}')
    pg.get_by_role('radio', name='Circuit').click()
    pg.locator('label:has-text("Échauffement") input').uncheck() if pg.locator('label:has-text("Échauffement") input').count() else None
    pg.screenshot(path='/tmp/e2e/enchainement_choix.png', full_page=True)
    pg.get_by_role('button', name="Entrer dans l'arène").click(); pg.wait_for_timeout(1200)
    if 'circuit, tour 1' not in pg.inner_text('main'): erreurs.append('étiquette du circuit absente')
    premier = pg.locator('main h1, main h2').filter(has_not_text='Spartan').first.inner_text()
    pg.get_by_role('button', name='Série terminée').click(); pg.wait_for_timeout(800)
    second = pg.locator('main h1, main h2').filter(has_not_text='Spartan').first.inner_text()
    if premier == second: erreurs.append(f'pas d\'enchaînement : toujours {premier}')
    print(premier, '->', second)
    print('erreurs :', erreurs or 'aucune')
    b.close()

sys.exit(1 if erreurs else 0)
