"""
La VOIX de JARVIS, 100 % locale sur le PC (rien n'est envoyé à un service cloud).

Trois briques, chacune avec une version FACTICE (tests, démo) et une version RÉELLE (PC) :
- MotReveil     : détecte « Jarvis » (réel : openWakeWord, modèle « hey_jarvis » ; factice : texte) ;
- Transcripteur : la parole en texte (réel : faster-whisper, modèle « small » sur la carte graphique, français) ;
- Synthese      : le texte en parole (réel : Piper, voix française locale).
Dans la démo web, le bouton micro utilise la reconnaissance vocale du navigateur (aucun serveur JARVIS).

Dépendances LOURDES (installées par pc/installer.ps1, notées dans ETAT.md) : faster-whisper, openwakeword, piper-tts.
Réglages : voix_active (False), voix_mot_reveil (True), voix_modele_whisper (small), voix_piper (fr_FR-siwis-medium).
"""

import re


class MotReveil:
    def entendu(self, morceau):
        raise NotImplementedError


class MotReveilFactice(MotReveil):
    """Le « son » est un texte : « jarvis » au début réveille JARVIS."""
    def entendu(self, morceau):
        return bool(re.match(r"\s*(hey\s+)?jarvis\b", str(morceau), re.I))


class MotReveilOpenWakeWord(MotReveil):
    """🔌 PC : openWakeWord (modèle « hey_jarvis »), seuil réglable. Non testé ici (pas de micro)."""
    def __init__(self, seuil=0.5):
        from openwakeword.model import Model             # dépendance lourde, importée seulement sur le PC
        self.modele, self.seuil = Model(wakeword_models=["hey_jarvis"]), seuil

    def entendu(self, morceau):
        return max(self.modele.predict(morceau).values()) >= self.seuil


class Transcripteur:
    def transcrire(self, audio):
        raise NotImplementedError


class TranscripteurFactice(Transcripteur):
    def transcrire(self, audio):
        return {"texte": str(audio).strip(), "confiance": 1.0}


class TranscripteurWhisper(Transcripteur):
    """🔌 PC : faster-whisper sur la carte graphique (RTX), en français."""
    def __init__(self, modele="small"):
        from faster_whisper import WhisperModel
        self.m = WhisperModel(modele, device="cuda", compute_type="int8_float16")

    def transcrire(self, audio):
        segments, info = self.m.transcribe(audio, language="fr", vad_filter=True)
        return {"texte": " ".join(s.text.strip() for s in segments), "confiance": round(info.language_probability, 2)}


class Synthese:
    def dire(self, texte):
        raise NotImplementedError


class SyntheseFactice(Synthese):
    def __init__(self):
        self.dits = []

    def dire(self, texte):
        self.dits.append(texte)
        return {"duree_s": round(len(texte) / 15, 1)}


class SynthesePiper(Synthese):
    """🔌 PC : Piper (voix française locale)."""
    def __init__(self, voix="fr_FR-siwis-medium"):
        from piper import PiperVoice
        self.v = PiperVoice.load(voix)

    def dire(self, texte):
        import io
        import wave
        tampon = io.BytesIO()
        with wave.open(tampon, "wb") as w:
            self.v.synthesize(texte, w)
        return {"wav": tampon.getvalue()}


class Voix:
    """La boucle : mot de réveil (ou bouton) → transcription → réponse de JARVIS → synthèse."""
    def __init__(self, reveil, transcripteur, synthese, repondre, mot_reveil=True):
        self.reveil, self.transcripteur, self.synthese, self.repondre = reveil, transcripteur, synthese, repondre
        self.mot_reveil = mot_reveil

    def ecouter(self, morceau, bouton=False):
        if not bouton and self.mot_reveil and not self.reveil.entendu(morceau):
            return None
        t = self.transcripteur.transcrire(morceau)
        texte = re.sub(r"^\s*(hey\s+)?jarvis[\s,]*", "", t["texte"], flags=re.I).strip()
        if not texte:
            reponse = "Monsieur ?"
        else:
            reponse = self.repondre(texte)
        self.synthese.dire(reponse)
        return {"entendu": texte, "reponse": reponse}

    def diagnostic(self):
        return {"ok": all(x is not None for x in (self.reveil, self.transcripteur, self.synthese)),
                "briques": [type(x).__name__ for x in (self.reveil, self.transcripteur, self.synthese)]}


def voix_factice(repondre):
    return Voix(MotReveilFactice(), TranscripteurFactice(), SyntheseFactice(), repondre)
