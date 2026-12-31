"""L'atelier d'entraînement de JARVIS, sur ce PC, sans réseau. Lancé par JARVIS seulement :

  python atelier.py <demande.json>

La demande dit quoi faire (« verifier », « entrainer », « fusionner »). Les nouvelles sortent une par ligne, en JSON :
  {"quoi": "vivant"}                      il est là, même quand un calcul est long
  {"quoi": "etape", "texte": "…"}         ce qu'il fait
  {"quoi": "pas", "pas": 12, "sur": 300, "perte": 1.2, "memoire_go": 9.8, "reste_s": 640}
  {"quoi": "pause", "pas": 12}            point de reprise écrit, il se ferme
  {"quoi": "fini", …}                     réussi
  {"quoi": "panne", "genre": "memoire", "texte": "…"}

Pause : le fichier « pause » apparaît dans le dossier de travail. Jamais l'entrée standard : sous Windows, un programme
qui attend sur elle peut rester figé au chargement d'une bibliothèque.
"""
import json
import math
import os
import random
import shutil
import struct
import sys
import threading
import time

DEBUT = time.time()
# Les bibliothèques bavardent : leurs textes vont dans le journal, seules nos lignes vont à JARVIS.
_sortie = os.fdopen(os.dup(1), "w", encoding="utf-8", newline="\n")
os.dup2(2, 1)
_verrou = threading.Lock()


def dire(quoi, **k):
    with _verrou:
        _sortie.write(json.dumps({"quoi": quoi, **k}, ensure_ascii=False) + "\n")
        _sortie.flush()


class Panne(Exception):
    def __init__(self, texte, genre="autre"):
        super().__init__(texte)
        self.genre = genre


class Veille(threading.Thread):
    """Dit que le programme est vivant, et ferme tout si la pause tarde ou si JARVIS est mort."""

    def __init__(self, travail):
        super().__init__(daemon=True)
        self.fichier, self.parent = os.path.join(travail, "pause"), os.getppid()
        self.point, self.entraine, self.vue = 0, False, None

    def demandee(self):
        return os.path.exists(self.fichier)

    def run(self):
        dernier = 0.0
        while True:
            time.sleep(0.2)
            # Sous Windows, JARVIS tient ce programme dans un enclos qui tombe avec lui ; ailleurs, on regarde le parent.
            if os.name != "nt" and os.getppid() != self.parent:
                os._exit(3)
            if time.time() - dernier > 5:
                dernier = time.time()
                dire("vivant")
            if self.demandee():
                self.vue = self.vue or time.time()
                # Pendant un chargement, rien à garder : on rend la carte tout de suite. Pendant un pas, 20 secondes au plus.
                if not self.entraine or time.time() - self.vue > 20:
                    dire("pause", pas=self.point)
                    os._exit(0)


def basse_priorite():
    if os.name != "nt":
        os.nice(10)


# ---------- Le dialogue avec le modèle ----------

class Dialogue:
    """Fabrique les exemples exactement comme Ollama les montrera au modèle : la même invite, puis la bonne réponse."""

    def __init__(self, outil, voit, longueur, image_max):
        self.outil, self.voit, self.longueur, self.image_max = outil, voit, longueur, image_max
        self.mots = getattr(outil, "tokenizer", outil)
        # Ce que le modèle écrit pour dire « j'ai fini » : lu dans son propre gabarit.
        t = self.rendre([{"role": "user", "content": "a"}, {"role": "assistant", "content": "ZQXZQ"}], False)
        self.fin = t[t.rindex("ZQXZQ") + 5:].rstrip()
        if not self.fin:
            raise Panne("Ce modèle ne dit pas comment il termine une réponse.")

    def rendre(self, messages, invite):
        if self.voit:
            messages = [{"role": m["role"], "content": [{"type": "image"} for _ in m.get("images") or []] + [{"type": "text", "text": m["content"]}]} for m in messages]
        else:
            messages = [{"role": m["role"], "content": m["content"]} for m in messages]
        return self.outil.apply_chat_template(messages, tokenize=False, add_generation_prompt=invite, enable_thinking=False)

    def images(self, messages):
        from PIL import Image
        r = []
        for m in messages:
            for f in m.get("images") or []:
                i = Image.open(f).convert("RGB")
                i.thumbnail((self.image_max, self.image_max))
                r.append(i)
        return r

    def exemple(self, messages):
        """Seule la dernière réponse de l'IA est apprise : tout ce qui la précède est masqué. None : trop long."""
        import torch
        if messages[-1]["role"] != "assistant" or not messages[-1]["content"].strip():
            raise ValueError("pas de réponse à apprendre")
        images = self.images(messages[:-1])
        if images and not self.voit:
            raise ValueError("ce modèle ne voit pas les images")
        invite = self.rendre(messages[:-1], True)
        # Un modèle qui réfléchit toujours : une réflexion vide, masquée elle aussi. On ne lui apprend pas à s'en passer.
        if invite.rstrip().endswith("<think>"):
            invite = invite.rstrip() + "\n\n</think>\n\n"
        reponse = self.mots(messages[-1]["content"].strip() + self.fin, add_special_tokens=False)["input_ids"]
        k = {"images": images} if images else {}
        e = dict((self.outil if self.voit else self.mots)(text=[invite], add_special_tokens=False, return_tensors="pt", **k))
        n = e["input_ids"].shape[1]
        if n + len(reponse) > self.longueur:
            return None
        suite = torch.tensor([reponse], dtype=torch.long)
        e = {c: (torch.cat([v, suite if c == "input_ids" else torch.full_like(suite, 1 if c == "attention_mask" else 0, dtype=v.dtype)], 1)
                 if torch.is_tensor(v) and v.shape == (1, n) else v) for c, v in e.items()}
        e["labels"] = e["input_ids"].clone()
        e["labels"][:, :n] = -100
        return e

    def assembler(self, lot):
        """Plusieurs exemples dans un lot : complétés à droite, sans rien apprendre du remplissage."""
        import torch
        if len(lot) == 1:
            return dict(lot[0])
        n, vide = max(e["input_ids"].shape[1] for e in lot), self.mots.pad_token_id or 0
        r = {}
        for c in lot[0]:
            plein = {"input_ids": vide, "labels": -100}.get(c, 0)
            if all(e[c].shape == e["input_ids"].shape for e in lot):
                r[c] = torch.cat([torch.nn.functional.pad(e[c], (0, n - e[c].shape[1]), value=plein) for e in lot])
            else:
                r[c] = torch.cat([e[c] for e in lot])
        return r


class Exemples:
    """Les exemples, dans un ordre décidé d'avance : le même après une pause. Le plus long d'abord : s'il manque de la
    mémoire, on le sait au premier pas. Un exemple de poids 3 passe trois fois plus souvent qu'un autre : répéter donne
    des pas tous semblables ; multiplier la perte ferait des à-coups, surtout avec si peu d'exemples."""

    def __init__(self, dialogue, lignes, total):
        self.dialogue, self.lignes, self.ecartes = dialogue, [], {"trop_longs": 0, "illisibles": 0}
        poids = []
        for l in lignes:
            try:
                e = dialogue.exemple(l["messages"])
            except Exception as x:
                print("exemple illisible :", type(x).__name__, file=sys.stderr)
                self.ecartes["illisibles"] += 1
                continue
            if e is None:
                self.ecartes["trop_longs"] += 1
                continue
            self.lignes.append((l["messages"], e["input_ids"].shape[1]))
            poids.append(min(max(float(l.get("poids") or 1), 0.1), 10))
        if not self.lignes:
            raise Panne("Aucun exemple ne peut servir : ils sont trop longs ou illisibles.")
        hasard, ordre = random.Random(3407), []
        while len(ordre) < total:
            tour = [i for i, p in enumerate(poids) for _ in range(int(p) + (hasard.random() < p % 1))]
            hasard.shuffle(tour)
            ordre += tour
        ordre = ordre[:total]
        long = max(range(len(self.lignes)), key=lambda i: self.lignes[i][1])
        self.ordre = [long] + ordre[1:]
        # À partir de quand chacun a été vu au moins une fois.
        restent, self.tous_vus = set(range(len(self.lignes))), len(self.ordre)
        for n, i in enumerate(self.ordre, 1):
            restent.discard(i)
            if not restent:
                self.tous_vus = n
                break

    def __len__(self):
        return len(self.ordre)

    def __getitem__(self, i):
        return self.dialogue.exemple(self.lignes[self.ordre[i]][0])


def lire_exemples(f):
    r = []
    with open(f, encoding="utf-8") as s:
        for l in s:
            if l.strip():
                try:
                    v = json.loads(l)
                    if isinstance(v.get("messages"), list) and v["messages"]:
                        r.append(v)
                except ValueError:
                    pass
    if not r:
        raise Panne("Le fichier d'exemples est vide.")
    return r


def exemples_essai(dialogue, travail):
    """L'essai de la carte : un texte aussi long que permis, avec une image si le modèle voit. Le pire cas, rien d'utile à apprendre."""
    images = []
    if dialogue.voit:
        from PIL import Image
        images = [os.path.join(travail, "essai.png")]
        Image.linear_gradient("L").resize((dialogue.image_max, dialogue.image_max)).save(images[0])

    def texte(n):
        t = " ".join(str(i) for i in range(n))
        return [{"role": "user", "content": t, "images": images}, {"role": "assistant", "content": t}]
    a, b = 1, dialogue.longueur
    while b - a > 1:
        m = (a + b) // 2
        a, b = (m, b) if dialogue.exemple(texte(m)) else (a, m)
    return [{"messages": texte(a)}]


# ---------- Quoi entraîner ----------

COUCHES = ("q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj")
AILLEURS = ("vision", "visual", "audio", "mtp")


def tenseurs(dossier):
    """Tous les tenseurs du modèle d'origine : nom → (fichier, début, taille, forme, genre)."""
    r = {}
    for f in sorted(os.listdir(dossier)):
        if not f.endswith(".safetensors"):
            continue
        with open(os.path.join(dossier, f), "rb") as s:
            n = struct.unpack("<Q", s.read(8))[0]
            t = json.loads(s.read(n))
        for nom, v in t.items():
            if nom != "__metadata__":
                a, b = v["data_offsets"]
                r[nom] = (f, 8 + n + a, b - a, tuple(v["shape"]), v["dtype"])
    if not r:
        raise Panne("Les poids d'origine sont introuvables.")
    return r


def origine_de(module, noms):
    """Le tenseur d'origine d'une couche : celui dont le nom finit pareil, le plus loin possible, sans hésitation."""
    m, mieux, qui = module.split("."), 0, []
    for nom in noms:
        if not nom.endswith("." + m[-1] + ".weight"):
            continue
        t = nom[:-7].split(".")
        k = 0
        while k < min(len(t), len(m)) and t[-1 - k] == m[-1 - k]:
            k += 1
        if k > mieux:
            mieux, qui = k, [nom]
        elif k == mieux:
            qui.append(nom)
    # « layers.12.mlp.up_proj » au moins : quatre morceaux.
    return qui[0] if mieux >= 4 and len(qui) == 1 else None


def cibles(modele, dossier, dernieres):
    """Les couches de texte à entraîner : jamais la vue. `dernieres` : seulement les N dernières, quand la mémoire manque."""
    import re
    noms, l = tenseurs(dossier), []
    for nom, _ in modele.named_modules():
        if nom.split(".")[-1] in COUCHES and not any(a in nom for a in AILLEURS) and origine_de(nom, noms):
            l.append((int(re.findall(r"\.(\d+)\.", nom)[0]), nom))
    if not l:
        raise Panne("Ce modèle n'a aucune couche que je sache entraîner.")
    total = max(i for i, _ in l) + 1
    return [n for i, n in l if not dernieres or i >= total - dernieres]


def voit(dossier):
    with open(os.path.join(dossier, "config.json"), encoding="utf-8") as f:
        return bool(json.load(f).get("vision_config"))


# ---------- Entraîner ----------

def pleine(e):
    return isinstance(e, MemoryError) or type(e).__name__ == "OutOfMemoryError" or "out of memory" in str(e).lower()


def dernier_point(dossier):
    """Le dernier point de reprise entier : l'état est écrit en dernier, un point sans état est jeté."""
    mieux = None
    for n in os.listdir(dossier) if os.path.isdir(dossier) else []:
        p = os.path.join(dossier, n)
        if not n.startswith("checkpoint-"):
            continue
        try:
            with open(os.path.join(p, "trainer_state.json"), encoding="utf-8") as f:
                pas = json.load(f)["global_step"]
        except (OSError, ValueError, KeyError):
            shutil.rmtree(p, ignore_errors=True)
            continue
        if mieux is None or pas > mieux[0]:
            mieux = (pas, p)
    return mieux


def charger(d, r, carte):
    import torch
    images = voit(d["poids"])
    if d["moteur"] == "unsloth":
        from unsloth import FastModel, FastVisionModel
        F = FastVisionModel if images else FastModel
        modele, outil = F.from_pretrained(model_name=d["poids"], max_seq_length=r["longueur"], load_in_4bit=bool(r["quatre_bits"]), use_gradient_checkpointing="unsloth")
        noms = cibles(modele, d["poids"], r.get("couches"))
        modele = F.get_peft_model(modele, r=r["rang"], lora_alpha=r["rang"], lora_dropout=0, bias="none", target_modules=regle(noms), use_gradient_checkpointing="unsloth", random_state=3407)
        return modele, outil, images, len(noms)
    import transformers as t
    from peft import LoraConfig, get_peft_model
    G = t.AutoModelForImageTextToText if images else t.AutoModelForCausalLM
    modele = G.from_pretrained(d["poids"], dtype=torch.bfloat16 if carte else torch.float32, device_map={"": 0} if carte else None)
    outil = (t.AutoProcessor if images else t.AutoTokenizer).from_pretrained(d["poids"])
    noms = cibles(modele, d["poids"], r.get("couches"))
    torch.manual_seed(3407)
    modele = get_peft_model(modele, LoraConfig(r=r["rang"], lora_alpha=r["rang"], target_modules=regle(noms), task_type="CAUSAL_LM"))
    return modele, outil, images, len(noms)


def regle(noms):
    """Les noms exacts, en une seule règle : rien d'autre ne peut être entraîné par ressemblance."""
    import re
    return "(?:" + "|".join(re.escape(n) for n in noms) + ")"


# En dessous de cette erreur moyenne, les exemples sont sus par cœur.
ASSEZ = 0.05


def entrainer(d, veille):
    travail, r, essai = d["travail"], d["reglages"], bool(d.get("essai"))
    points = os.path.join(travail, "points")
    if essai:
        shutil.rmtree(points, ignore_errors=True)
    point = dernier_point(points)
    veille.point = point[0] if point else 0
    if veille.demandee():
        return dire("pause", pas=veille.point)
    dire("etape", texte="Chargement du modèle")
    if d["moteur"] == "unsloth":
        import unsloth  # noqa: F401  avant transformers, comme sa notice le demande
    import torch
    import transformers
    from transformers import Trainer, TrainerCallback, TrainingArguments
    transformers.logging.set_verbosity_error()
    carte = torch.cuda.is_available()
    if carte:
        libre, total = torch.cuda.mem_get_info()
        # Windows déborde dans la mémoire du PC sans prévenir, et tout devient cent fois plus lent : on s'arrête avant.
        plafond = max(min(libre, d.get("libre_octets") or libre) - (400 << 20), 1 << 30)
        torch.cuda.set_per_process_memory_fraction(min(plafond / total, 1.0))
    modele, outil, images, couches = charger(d, r, carte)
    dialogue = Dialogue(outil, images, r["longueur"], r["image_max"])
    dire("etape", texte="Préparation des exemples")
    exemples = Exemples(dialogue, lire_exemples(d["exemples"]) if d.get("exemples") else exemples_essai(dialogue, travail), r["pas"] * r["lot"] * r["accumulation"])

    class Suivi(TrainerCallback):
        def __init__(self):
            self.depuis, self.pertes, self.assez = None, [], False

        def on_step_begin(self, a, s, c, **k):
            self.depuis = self.depuis or (time.time(), s.global_step)

        def arreter(self, c):
            if veille.demandee():
                c.should_training_stop = True
            return c

        def on_substep_end(self, a, s, c, **k):
            return self.arreter(c)

        def on_step_end(self, a, s, c, **k):
            return self.arreter(c)

        def on_save(self, a, s, c, **k):
            veille.point = s.global_step

        def on_log(self, a, s, c, logs=None, **k):
            if not logs or "loss" not in logs:
                return
            p = float(logs["loss"])
            self.pertes.append(p)
            if not math.isfinite(p):
                raise Panne("L'entraînement a déraillé (perte infinie) : rien n'est gardé.")
            duree = (time.time() - self.depuis[0]) / max(s.global_step - self.depuis[1], 1)
            dire("pas", pas=s.global_step, sur=r["pas"], perte=round(p, 4), memoire_go=memoire(), reste_s=round(duree * (r["pas"] - s.global_step)), s_par_pas=round(duree, 2))
            # Tout est su : continuer ferait seulement oublier le reste. « Tout » : chaque exemple vu, et la moyenne prise sur autant d'exemples qu'il y en a.
            par_pas = r["lot"] * r["accumulation"]
            derniers = max(5, math.ceil(len(exemples.lignes) / par_pas))
            if not essai and s.global_step * par_pas >= exemples.tous_vus and len(self.pertes) >= derniers and sum(self.pertes[-derniers:]) / derniers < ASSEZ:
                self.assez = c.should_training_stop = True
            return c

    def memoire():
        return round(torch.cuda.max_memory_reserved() / 2**30, 2) if carte else 0

    suivi = Suivi()
    args = TrainingArguments(
        output_dir=points, per_device_train_batch_size=r["lot"], gradient_accumulation_steps=r["accumulation"], max_steps=r["pas"],
        learning_rate=r["taux"], warmup_steps=min(5, r["pas"] // 10), lr_scheduler_type="linear", weight_decay=0.01, max_grad_norm=1.0,
        optim="adamw_8bit" if carte and d["moteur"] == "unsloth" else "adamw_torch", bf16=carte, use_cpu=not carte, seed=3407, train_sampling_strategy="sequential",
        logging_steps=1, save_strategy="no" if essai else "steps", save_steps=d.get("garder_tous", 25), save_total_limit=2,
        report_to="none", disable_tqdm=True, remove_unused_columns=False, dataloader_num_workers=0, dataloader_pin_memory=False, push_to_hub=False)
    ent = Trainer(model=modele, args=args, train_dataset=exemples, data_collator=dialogue.assembler, callbacks=[suivi])
    dire("etape", texte="Entraînement", exemples=len(exemples.lignes), couches=couches, **exemples.ecartes)
    veille.entraine = True
    ent.train(resume_from_checkpoint=point[1] if point else None)
    pas = ent.state.global_step
    if pas < r["pas"] and not suivi.assez:
        # Un pas à moitié calculé est abandonné, puis refait en entier à la reprise : rien n'est appris deux fois.
        if pas > veille.point and not essai:
            ent._save_checkpoint(ent.model, None)
        return dire("pause", pas=max(pas, veille.point) if not essai else 0)
    mesures = {"pas": pas, "perte_debut": suivi.pertes[0] if suivi.pertes else None, "perte_fin": suivi.pertes[-1] if suivi.pertes else None, "memoire_go": memoire(),
               "s_par_pas": round((time.time() - suivi.depuis[0]) / max(pas - suivi.depuis[1], 1), 2) if suivi.depuis else None, "exemples": len(exemples.lignes), **exemples.ecartes}
    if essai:
        return dire("fini", mesures=mesures)
    sortie = os.path.join(travail, "adaptateur")
    shutil.rmtree(sortie, ignore_errors=True)
    ent.model.save_pretrained(sortie)
    veille.entraine = False
    shutil.rmtree(points, ignore_errors=True)
    dire("fini", adaptateur=sortie, mesures=mesures)


# ---------- Fusionner ----------

GENRES = {"BF16": "bfloat16", "F16": "float16", "F32": "float32"}


def fusionner(d, veille):
    """Recopie le modèle d'origine, puis réécrit sur place les seules couches apprises, une par une : le modèle entier
    n'est jamais en mémoire. Une couche apprise qui ne retrouve pas la sienne arrête tout : rien n'est perdu en silence."""
    import torch
    from safetensors import safe_open
    base, ad, sortie = d["poids"], d["adaptateur"], d["sortie"]
    with open(os.path.join(ad, "adapter_config.json"), encoding="utf-8") as f:
        c = json.load(f)
    if c.get("use_dora") or c.get("use_rslora") or c.get("modules_to_save") or c.get("bias", "none") != "none" or c.get("rank_pattern") or c.get("alpha_pattern"):
        raise Panne("Cet entraînement n'est pas d'un genre que je sais fusionner.")
    echelle, noms = c["lora_alpha"] / c["r"], tenseurs(base)
    shutil.rmtree(sortie, ignore_errors=True)
    os.makedirs(sortie)
    fichiers = [f for f in sorted(os.listdir(base)) if os.path.isfile(os.path.join(base, f)) and not f.endswith(".partiel")]
    total, fait = sum(os.path.getsize(os.path.join(base, f)) for f in fichiers), 0
    for f in fichiers:
        with open(os.path.join(base, f), "rb") as a, open(os.path.join(sortie, f), "wb") as b:
            while bloc := a.read(16 << 20):
                b.write(bloc)
                fait += len(bloc)
                dire("copie", fait=fait, total=total)
    with safe_open(os.path.join(ad, "adapter_model.safetensors"), "pt") as s:
        cles = list(s.keys())
        paires = [k for k in cles if k.endswith(".lora_A.weight")]
        if not paires or len(cles) != 2 * len(paires):
            raise Panne("L'entraînement enregistré est incomplet.")
        pris = set()
        for i, k in enumerate(paires):
            nom = origine_de(k.removeprefix("base_model.model.").removesuffix(".lora_A.weight"), noms)
            a, b = s.get_tensor(k).float(), s.get_tensor(k.replace(".lora_A.", ".lora_B.")).float()
            if nom is None or nom in pris or noms[nom][3] != (b.shape[0], a.shape[1]) or noms[nom][4] not in GENRES:
                raise Panne("Une couche apprise ne retrouve pas sa place dans le modèle d'origine.")
            pris.add(nom)
            f, debut, taille, forme, genre = noms[nom]
            with open(os.path.join(sortie, f), "r+b") as x:
                x.seek(debut)
                w = torch.frombuffer(bytearray(x.read(taille)), dtype=getattr(torch, GENRES[genre])).reshape(forme)
                w = (w.float() + echelle * (b @ a)).to(w.dtype)
                if not torch.isfinite(w).all():
                    raise Panne("Le modèle fusionné est abîmé : rien n'est gardé.")
                x.seek(debut)
                x.write(w.contiguous().flatten().view(torch.uint8).numpy().tobytes())
            dire("fusion", fait=i + 1, total=len(paires))
    dire("fini", couches=len(paires), voit=voit(base))


def verifier(d, veille):
    import torch
    import transformers
    import peft
    v = {"python": sys.version.split()[0], "torch": torch.__version__, "transformers": transformers.__version__, "peft": peft.__version__}
    if d["moteur"] == "unsloth":
        import importlib.metadata
        v["unsloth"] = importlib.metadata.version("unsloth")
        if not torch.cuda.is_available():
            raise Panne("L'atelier est installé, mais il ne voit pas la carte graphique. Mets à jour le pilote NVIDIA, puis réessaie.")
        # Un vrai calcul : une carte trop récente pour ce torch répond « présente », puis échoue ici.
        x = torch.ones((64, 64), device="cuda", dtype=torch.bfloat16)
        if (x @ x).sum().item() <= 0:
            raise Panne("La carte graphique calcule mal.")
        v["carte"] = torch.cuda.get_device_name(0)
    dire("fini", versions=v)


def main():
    with open(sys.argv[1], encoding="utf-8") as f:
        d = json.load(f)
    basse_priorite()
    veille = Veille(d["travail"])
    veille.start()
    faire = {"verifier": verifier, "entrainer": entrainer, "fusionner": fusionner}[d["action"]]
    try:
        faire(d, veille)
    except Panne as e:
        dire("panne", genre=e.genre, texte=str(e))
    except Exception as e:
        import traceback
        traceback.print_exc()
        if pleine(e):
            dire("panne", genre="memoire", texte="La carte graphique n'a pas assez de mémoire.")
        else:
            dire("panne", genre="autre", texte="Le calcul s'est arrêté : " + type(e).__name__)
    print("fini en", round(time.time() - DEBUT), "s", file=sys.stderr)
    sys.stderr.flush()
    # Sans attendre les bibliothèques : la carte est rendue tout de suite.
    os._exit(0)


if __name__ == "__main__":
    main()
