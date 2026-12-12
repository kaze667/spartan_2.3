import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from banc import sync_playwright, ouvrir

# Liste de courses : générée depuis le planning, cochée, puis toujours là
# (avec la case cochée) après un rechargement de la page. Taille du texte
# changée dans Paramètres : la page est zoomée.
with sync_playwright() as p:
    b, pg, erreurs = ouvrir(p)
    pg.goto('http://localhost:5199/?view=nutrition'); pg.wait_for_timeout(3000)
    pg.get_by_role('button', name='Générateur de recettes').click(); pg.wait_for_timeout(1500)
    if pg.get_by_role('button', name='Enregistrer mes préférences').count():
        pg.get_by_role('button', name='Enregistrer mes préférences').click(); pg.wait_for_timeout(800)
    pg.get_by_role('button', name='Planning').first.click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Générer le planning').click(); pg.wait_for_timeout(800)
    pg.get_by_role('button', name='Générer la liste de courses').click(); pg.wait_for_timeout(500)
    cases = pg.locator('label:has(input[type=checkbox])').filter(has_text=' - ')
    if cases.count() < 3: erreurs.append(f'liste trop courte : {cases.count()} articles')
    premier = cases.first.inner_text()
    cases.first.locator('input').check(); pg.wait_for_timeout(300)
    pg.goto('http://localhost:5199/?view=nutrition'); pg.wait_for_timeout(3000)
    # Le générateur peut rester ouvert d'une visite à l'autre : ne pas le refermer.
    if not pg.get_by_role('button', name='Planning').count() and not pg.get_by_role('button', name='Enregistrer mes préférences').count():
        pg.get_by_role('button', name='Générateur de recettes').click(); pg.wait_for_timeout(1500)
    if pg.get_by_role('button', name='Enregistrer mes préférences').count():
        pg.get_by_role('button', name='Enregistrer mes préférences').click(); pg.wait_for_timeout(800)
    if not pg.get_by_text('à prendre sur').count(): erreurs.append('liste perdue au rechargement')
    elif not pg.locator('label', has_text=premier).locator('input').is_checked(): erreurs.append('case cochée perdue au rechargement')
    pg.screenshot(path='/tmp/e2e/courses.png', full_page=True)

    pg.goto('http://localhost:5199/?view=settings'); pg.wait_for_timeout(2500)
    pg.get_by_role('radio', name='Très grande').click(); pg.wait_for_timeout(300)
    if pg.evaluate("getComputedStyle(document.body).zoom") not in ('1.3',): erreurs.append('zoom pas appliqué')
    pg.goto('http://localhost:5199/?view=settings'); pg.wait_for_timeout(2500)
    if pg.evaluate("getComputedStyle(document.body).zoom") != '1.3': erreurs.append('zoom perdu au rechargement')
    # Photos de recettes hébergées ailleurs : leur chargement ne dépend pas de l'appli.
    erreurs = [x for x in erreurs if 'Failed to load resource' not in x]
    print('erreurs :', erreurs or 'aucune')
    b.close()

sys.exit(1 if erreurs else 0)
