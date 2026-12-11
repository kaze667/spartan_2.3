import os, sys, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from banc import sync_playwright, ouvrir

# Parcourt accueil, séance guidée (une série puis le repos), graphiques et
# export ; échoue si une erreur JavaScript apparaît. Captures dans captures/.
SORTIE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'captures')
os.makedirs(SORTIE, exist_ok=True)

with sync_playwright() as p:
    b, pg, erreurs = ouvrir(p)
    pg.goto('http://localhost:5199/'); pg.wait_for_timeout(3000)
    pg.screenshot(path=f'{SORTIE}/accueil.png', full_page=True)
    texte = pg.inner_text('main')
    for attendu in ['Ta forme ce matin', '/100', 'Ta semaine']:
        if attendu not in texte: erreurs.append(f'accueil : « {attendu} » absent')
    pg.click('nav[aria-label="Navigation rapide"] >> text=Séance'); pg.wait_for_timeout(1500)
    for choix in ['Bien dormi', 'Aucune', 'En forme']:
        pg.click(f'text={choix}')
    pg.get_by_role('button', name="Entrer dans l'arène").click(); pg.wait_for_timeout(1200)
    pg.screenshot(path=f'{SORTIE}/seance.png')
    pg.get_by_role('button', name='Série terminée').click(); pg.wait_for_timeout(1000)
    pg.screenshot(path=f'{SORTIE}/repos.png')
    pg.goto('http://localhost:5199/'); pg.wait_for_timeout(2500)
    pg.click('nav[aria-label="Navigation rapide"] >> text=Programme'); pg.wait_for_timeout(2000)
    pg.screenshot(path=f'{SORTIE}/programme.png', full_page=True)
    if 'Tes programmes' not in pg.inner_text('main'): erreurs.append('programme : historique absent')
    for page in ['Graphiques', 'Export', 'Mesures', 'Récupération', 'Nutrition', 'Paramètres']:
        pg.click('nav[aria-label="Navigation rapide"] >> text=Plus'); pg.wait_for_timeout(400)
        pg.locator('aside').get_by_text(page, exact=True).click(); pg.wait_for_timeout(2000)
        pg.screenshot(path=f'{SORTIE}/{page.lower()}.png', full_page=True)
        if page == 'Paramètres':
            texte = pg.inner_text('main')
            for attendu in ['Montres et applis santé', 'Charges plafonnées']:
                if attendu not in texte: erreurs.append(f'paramètres : « {attendu} » absent')
        if page == 'Nutrition':
            texte = pg.inner_text('main')
            for attendu in ['Ton poids et ta dépense', 'Poids lissé', 'Dépense réelle', 'Glucides selon le jour']:
                if attendu not in texte: erreurs.append(f'nutrition : « {attendu} » absent')
        if page == 'Récupération':
            texte = pg.inner_text('main')
            for attendu in ['Aujourd', 'Ton besoin de sommeil', 'Tes nuits sur 4 semaines', "Charge d'entraînement"]:
                if attendu not in texte: erreurs.append(f'récupération : « {attendu} » absent')
        if page == 'Graphiques':
            texte = pg.inner_text('main')
            for attendu in ['Sommeil', 'Voir les valeurs', 'par nuit en moyenne']:
                if attendu not in texte: erreurs.append(f'graphiques : « {attendu} » absent')
    b.close()
    if erreurs:
        print('Erreurs :', *erreurs, sep='\n'); sys.exit(1)
    print('OK, captures dans', SORTIE)
