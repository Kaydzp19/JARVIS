"""La voix de JARVIS, sur ce PC, sans réseau.
Une demande par ligne sur l'entrée : {"texte", "langue"}. Une réponse sur la sortie : une ligne {"taux", "octets"}, puis le son (16 bits, une voie).

Deux moteurs, le même dialogue :
  parole <dossier des modèles>                    Piper, une voix par langue
  python parole.py --clone <voix de référence>    Chatterbox, la même voix dans les deux langues
"""
import json
import os
import sys


def piper(dossier):
    from piper_tts import PiperVoice, SynthesisConfig

    # Posée et grave : un peu plus lente à dire, puis jouée un peu plus bas.
    reglages = {"fr": (1, 0.96, 0.88), "en": (None, 1.0, 0.97)}
    voix = {}

    def dire(texte, langue):
        if langue not in voix:
            voix[langue] = PiperVoice.load(os.path.join(dossier, langue + ".onnx"))
        qui, lenteur, grave = reglages[langue]
        v = voix[langue]
        son = b"".join(m.audio_int16_bytes for m in v.synthesize(texte, SynthesisConfig(speaker_id=qui, length_scale=lenteur)))
        return int(v.config.sample_rate * grave), son

    return dire


def clone(reference):
    import torch
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS

    m = ChatterboxMultilingualTTS.from_pretrained(device="cuda" if torch.cuda.is_available() else "cpu")
    m.prepare_conditionals(reference, exaggeration=0.3)

    def dire(texte, langue):
        x = m.generate(texte, language_id=langue, exaggeration=0.3, cfg_weight=0.5)
        return m.sr, (x.squeeze().clamp(-1, 1) * 32767).short().cpu().numpy().tobytes()

    return dire


def main():
    sortie = sys.stdout.buffer
    sys.stdout = sys.stderr  # rien d'autre ne doit se mêler au son
    dire = clone(sys.argv[2]) if sys.argv[1] == "--clone" else piper(sys.argv[1])
    sortie.write(b'{"pret": true}\n')
    sortie.flush()
    for ligne in sys.stdin.buffer:
        try:
            q = json.loads(ligne)
            taux, son = dire(q["texte"][:600], "en" if q["langue"] == "en" else "fr")
            sortie.write(json.dumps({"taux": taux, "octets": len(son)}).encode() + b"\n" + son)
        except Exception as e:  # une phrase ratée ne coupe pas la voix
            sortie.write(json.dumps({"panne": type(e).__name__}).encode() + b"\n")
        sortie.flush()


if __name__ == "__main__":
    main()
