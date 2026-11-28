"""
Module « machine » : la télémétrie du PC, au format standard des cortex sensoriels.

mesurer(mode) -> {"source", "cpu": {charge, nom, temperature}, "gpu": {nom, charge, vram_utilisee_go,
                  vram_totale_go, temperature} ou None, "ram": {utilisee_go, totale_go, pourcent}, "alertes"}

- DEMO : valeurs FICTIVES et déterministes du PC cible (Ryzen 7 5700X, RTX 5070 12 Go, 32 Go),
         qui ondulent doucement avec l'heure : aucune mesure réelle, rien d'installé.
- REEL : psutil (CPU, RAM, températures) et pynvml (GPU NVIDIA) s'ils sont installés — tous deux
         FACULTATIFS ; sans eux, les mesures de base de la bibliothèque standard, GPU inconnu.
Seuils d'alerte : GPU ≥ 83 °C, CPU ≥ 85 °C, VRAM ≥ 95 %. Lecture seule : ne change rien.
"""

import math
import time

PC_CIBLE = {"cpu": "AMD Ryzen 7 5700X", "gpu": "NVIDIA GeForce RTX 5070", "vram_go": 12.0, "ram_go": 32.0}
SEUILS = {"gpu_temp": 83, "cpu_temp": 85, "vram_pourcent": 95}


def _alertes(m):
    a = []
    g, c = m.get("gpu") or {}, m.get("cpu") or {}
    if (g.get("temperature") or 0) >= SEUILS["gpu_temp"]:
        a.append(f"GPU chaud : {g['temperature']} °C")
    if (c.get("temperature") or 0) >= SEUILS["cpu_temp"]:
        a.append(f"CPU chaud : {c['temperature']} °C")
    if g.get("vram_totale_go") and g["vram_utilisee_go"] / g["vram_totale_go"] * 100 >= SEUILS["vram_pourcent"]:
        a.append("VRAM presque pleine")
    return a


def mesure_demo(t=None, charge_ia=0.0):
    """Fausse mesure déterministe. charge_ia (0-1) : un modèle local qui tourne fait monter GPU et VRAM."""
    t = time.time() if t is None else t
    onde = (math.sin(t / 60.0) + 1) / 2                    # 0..1, période ~6 minutes
    cpu = round(8 + 14 * onde + 50 * charge_ia, 1)
    gpu = round(3 + 6 * onde + 85 * charge_ia, 1)
    vram = round(0.9 + 0.3 * onde + 8.6 * charge_ia, 2)
    m = {"source": "demo",
         "cpu": {"nom": PC_CIBLE["cpu"], "charge": cpu, "temperature": round(38 + 10 * onde + 30 * charge_ia)},
         "gpu": {"nom": PC_CIBLE["gpu"], "charge": gpu, "vram_utilisee_go": vram, "vram_totale_go": PC_CIBLE["vram_go"],
                 "temperature": round(34 + 6 * onde + 38 * charge_ia)},
         "ram": {"utilisee_go": round(9.5 + 2 * onde + 6 * charge_ia, 1), "totale_go": PC_CIBLE["ram_go"]}}
    m["ram"]["pourcent"] = round(m["ram"]["utilisee_go"] / m["ram"]["totale_go"] * 100, 1)
    m["alertes"] = _alertes(m)
    return m


def _gpu_nvidia():
    try:
        import pynvml
    except ImportError:
        return None
    try:
        pynvml.nvmlInit()
        h = pynvml.nvmlDeviceGetHandleByIndex(0)
        mem = pynvml.nvmlDeviceGetMemoryInfo(h)
        nom = pynvml.nvmlDeviceGetName(h)
        return {"nom": nom.decode() if isinstance(nom, bytes) else nom,
                "charge": float(pynvml.nvmlDeviceGetUtilizationRates(h).gpu),
                "vram_utilisee_go": round(mem.used / 1024 ** 3, 2), "vram_totale_go": round(mem.total / 1024 ** 3, 2),
                "temperature": int(pynvml.nvmlDeviceGetTemperature(h, pynvml.NVML_TEMPERATURE_GPU))}
    except Exception:          # pilote absent, pas de carte NVIDIA… : GPU inconnu
        return None
    finally:
        try:
            pynvml.nvmlShutdown()
        except Exception:
            pass


def mesure_reelle():
    gpu = _gpu_nvidia()
    try:
        import psutil
        vm = psutil.virtual_memory()
        temp = None
        try:
            capteurs = psutil.sensors_temperatures() if hasattr(psutil, "sensors_temperatures") else {}
            valeurs = [x.current for liste in capteurs.values() for x in liste if x.current]
            temp = round(max(valeurs)) if valeurs else None
        except Exception:
            temp = None                                  # Windows : psutil ne lit pas les températures
        m = {"source": "psutil" + ("+pynvml" if gpu else ""),
             "cpu": {"nom": None, "charge": psutil.cpu_percent(interval=0.2), "temperature": temp},
             "ram": {"utilisee_go": round(vm.used / 1024 ** 3, 1), "totale_go": round(vm.total / 1024 ** 3, 1),
                     "pourcent": vm.percent}}
    except ImportError:
        from interface import fournisseurs          # mesures de base, bibliothèque standard
        base = fournisseurs.machine()
        r = base.get("ram") or {}
        m = {"source": "standard" + ("+pynvml" if gpu else ""),
             "cpu": {"nom": None, "charge": base.get("cpu"), "temperature": None},
             "ram": {"utilisee_go": r.get("utilisee_go"), "totale_go": r.get("totale_go"), "pourcent": r.get("pourcent")}}
    m["gpu"] = gpu
    m["alertes"] = _alertes(m)
    return m


def mesurer(mode="DEMO", **kw):
    return mesure_demo(**kw) if str(mode).upper() == "DEMO" else mesure_reelle()


def recevoir(evenement, donnees, contexte):
    if evenement == "machine_mesurer":
        return mesurer(contexte.mode, **{k: v for k, v in (donnees or {}).items() if k in ("t", "charge_ia")})
    return None
