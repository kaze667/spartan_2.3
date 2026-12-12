import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import banc
from banc import sync_playwright, ouvrir

# Visite de première connexion : profil sans tutorial_done_at. Parcourt
# toutes les étapes et signale celles dont la cible n'a pas été trouvée
# (bulle centrée au lieu d'un cadre). Captures dans captures/visite-*.png.
SORTIE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'captures')
os.makedirs(SORTIE, exist_ok=True)
banc.TABLES['profiles'][0]['tutorial_done_at'] = None
largeur = int(sys.argv[1]) if len(sys.argv) > 1 else 390
# Second argument « grand » : visite avec la taille du texte très grande.
grand = len(sys.argv) > 2 and sys.argv[2] == 'grand'

with sync_playwright() as p:
    b, pg, erreurs = ouvrir(p, w=largeur, h=844 if largeur < 700 else 900)
    if grand: pg.add_init_script("localStorage.setItem('spartan_taille_texte', 'tres_grande')")
    pg.goto('http://localhost:5199/'); pg.wait_for_timeout(3500)
    if not pg.locator('[data-visite-guidee]').count(): erreurs.append('visite : pas lancée')
    n = 0
    while pg.locator('[data-visite-guidee]').count() and n < 40:
        pg.wait_for_timeout(500)
        pg.locator('[role="dialog"][aria-labelledby="visite-titre"]').wait_for(state='visible', timeout=6000)
        pg.wait_for_timeout(400)
        titre = pg.inner_text('#visite-titre')
        cadre = pg.locator('[data-visite-guidee] > div[aria-hidden="true"]').count() > 0
        print(f'{n+1:2d} {"cadre " if cadre else "CENTRE"} {titre}')
        pg.screenshot(path=f'{SORTIE}/visite-{largeur}{"-grand" if grand else ""}-{n+1:02d}.png')
        bouton = pg.locator('[data-visite-guidee] button').filter(has_text='Suivant')
        if not bouton.count(): bouton = pg.locator('[data-visite-guidee] button').filter(has_text='Terminer')
        bouton.click(); n += 1
    print('erreurs :', erreurs or 'aucune')
    b.close()

sys.exit(1 if erreurs else 0)
