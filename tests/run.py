"""Uso: python3 tests/run.py [filtro ...]   (esegue tutti i test o quelli il cui nome contiene un filtro)"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import harness
for m in ['t_core', 't_reader', 't_sync', 't_screens', 't_backend', 't_pwa', 't_ascolta', 't_memoria', 't_progressi', 't_parole', 't_guida', 't_capitolo', 't_introduzioni', 't_mondo', 't_ios', 't_visibilita', 't_accento', 't_v2', 't_v2_nav', 't_v2_quaderno', 't_v2_home', 't_v2_studio', 't_v2_trad', 't_dati', 't_v2_titoli', 't_v2_offline', 't_v2_google', 't_v2_a11y', 't_v2_cerca_filtri', 't_v2_riprendi', 't_v2_fase2', 't_v2_memoria', 't_v2_viaggi', 't_v2_chiudi']:
    try: __import__(m)
    except ModuleNotFoundError as e:
        if e.name != m: raise
sys.exit(harness.run(sys.argv[1:] or None))
