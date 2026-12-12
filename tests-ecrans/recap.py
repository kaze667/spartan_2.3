import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from banc import sync_playwright, ouvrir

# Récap de fin de séance : une série de développé militaire à une répétition de plus
# que le meilleur d'avant (40 kg × 10 dans les fausses données), le reste passé. L'écran de fin doit annoncer le
# record et le total soulevé.
with sync_playwright() as p:
    b, pg, erreurs = ouvrir(p)
    pg.goto('http://localhost:5199/'); pg.wait_for_timeout(3000)
    pg.click('nav[aria-label="Navigation rapide"] >> text=Séance'); pg.wait_for_timeout(1500)
    for c in ['Bien dormi', 'Aucune', 'En forme']:
        pg.click(f'text={c}')
    case = pg.locator('label:has-text("Échauffement") input')
    if case.count() and case.is_checked(): case.uncheck()
    pg.get_by_role('button', name="Entrer dans l'arène").click(); pg.wait_for_timeout(1200)
    def passer():
        repos = pg.get_by_role('button', name='Passer le repos')
        (repos if repos.count() else pg.get_by_role('button', name="Passer à l'étape suivante sans la valider")).click(); pg.wait_for_timeout(80)
    # Les tractions se font au poids du corps : on passe au développé militaire.
    for _ in range(20):
        h = pg.locator('main h1, main h2').filter(has_not_text='Spartan')
        titre = h.first.inner_text() if h.count() else ''
        if titre.startswith('Développé militaire') and pg.get_by_role('button', name='Série terminée').count(): break
        passer()
    for _ in range(3): pg.get_by_role('button', name='Une répétition de plus').click()
    pg.get_by_role('button', name='Série terminée').click(); pg.wait_for_timeout(400)
    for _ in range(80):
        if pg.get_by_text('Séance terminée').count(): break
        passer()
    texte = pg.inner_text('main')
    if 'Séance terminée' not in texte: erreurs.append('écran de fin pas atteint')
    if 'record' not in texte: erreurs.append('record du jour absent')
    if 'soulevés au total' not in texte: erreurs.append('total soulevé absent')
    pg.screenshot(path='/tmp/e2e/recap.png', full_page=True)
    # Image du record à partager : téléchargée quand le partage de fichiers n'existe pas.
    bouton = pg.get_by_role('button', name='Partager le record de Développé militaire haltères en image')
    if not bouton.count(): erreurs.append('bouton de partage du record absent')
    else:
        with pg.expect_download(timeout=15000) as dl:
            bouton.click()
        dl.value.save_as('/tmp/e2e/record.png')
    # Sans toucher au bouton, la séance s'enregistre seule au bout de 15 s.
    pg.wait_for_timeout(16500)
    if 'Séance enregistrée dans ton journal' not in pg.inner_text('main'): erreurs.append('pas d\'enregistrement automatique')
    print('erreurs :', erreurs or 'aucune')
    b.close()

sys.exit(1 if erreurs else 0)
