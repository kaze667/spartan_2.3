import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import banc
from banc import sync_playwright, ouvrir

# Bilan pour coach ou kiné : clique sur le bouton de la page Export et
# garde le PDF téléchargé dans captures/bilan.pdf.
SORTIE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'captures')
os.makedirs(SORTIE, exist_ok=True)
banc.TABLES['load_caps'] = [
    {'user_id': banc.UID, 'scope': 'exercice', 'key': 'Développé Couché', 'max_kg': 60, 'reason': 'douleur'},
    {'user_id': banc.UID, 'scope': 'materiel', 'key': 'halteres', 'max_kg': 24, 'reason': 'materiel'},
]
banc.TABLES['excluded_exercises'] = [{'user_id': banc.UID, 'exercise_name': 'Dips', 'reason': 'épaule droite'}]
banc.TABLES['profiles'][0]['health_notes'] = 'Tendinite à l\'épaule droite en 2025.'

with sync_playwright() as p:
    b, pg, erreurs = ouvrir(p)
    pg.goto('http://localhost:5199/?view=export'); pg.wait_for_timeout(3000)
    with pg.expect_download(timeout=20000) as dl:
        pg.get_by_role('button', name='Télécharger le bilan (PDF)').click()
    dl.value.save_as(f'{SORTIE}/bilan.pdf')
    print('erreurs :', erreurs or 'aucune')
    b.close()

sys.exit(1 if erreurs else 0)
