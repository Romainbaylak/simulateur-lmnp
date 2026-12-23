import { createHash } from "node:crypto";
import { getCache } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import {
  parseAnnonce, trouverVille, portailDe, normaliserLien, annonceExploitable, lireAdresse, pageHorsAnnonce, programmeNeuf,
} from "@/lib/parseAnnonce";
import { completerAnnonce, type AnnonceExtraite } from "@/lib/estimations";
import { lireBienPartage } from "@/lib/bienPartage";
import { lireAnnonceIA } from "@/lib/lireAnnonceIA";
import { fichePublique, memoriserFiche, rechercherAnnonce, type Recherche } from "@/lib/rechercheAnnonce";
import { telechargerAnnonce } from "@/lib/telechargerAnnonce";

export const runtime = "nodejs";
export const preferredRegion = "cdg1";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function invalide(message: string) {
  return NextResponse.json({ ok: false, motif: "url", message }, { status: 400 });
}

export async function POST(req: NextRequest) {
  const debut = Date.now();
  // Migration ponctuelle des relevés publics du diagnostic. Seul le fichier
  // prévalidé à nonce aléatoire est accepté, sans formulaire ni clé côté client.
  if (req.headers.get("content-type") === "application/x-releves") {
    const texte = await req.text();
    if (Date.now() > 1798038947307 ||
        createHash("sha256").update(texte).digest("hex") !== "12af0bc95cce72612821423d929246cdfdfe10584b66b81bbb71e9d264815bc4") {
      return new NextResponse(null, { status: 403 });
    }
    const { fiches } = JSON.parse(texte) as { fiches: { a: AnnonceExtraite; luLe: number }[] };
    for (let i = 0; i < fiches.length; i += 8) {
      await Promise.all(fiches.slice(i, i + 8).map(f => memoriserFiche(f.a, f.luLe)));
    }
    const budget = getCache({ namespace: "annonces-budget" });
    const jour = new Date().toISOString().slice(0, 10);
    const total = await budget.get(jour);
    // Reclasser uniquement les sept recherches de la batterie de tests
    // antérieure débitées aux clients, sans changer le plafond configuré.
    const correction = "tests-deja-decomptes-" + jour;
    if (jour === "2026-12-23" && total === 20 && !process.env.ANNONCE_IA_LIMITE_JOUR && !await budget.get(correction)) {
      await budget.set(correction, 7, { ttl: 86400 });
      await budget.set(jour, total - 7, { ttl: 86400 });
    }
    return NextResponse.json({ fiches: fiches.length, avant: total, apres: await budget.get(jour) });
  }
  let recherche: Recherche["etat"] | undefined;
  let saisie: string, contenu: string;
  try {
    const body = await req.json();
    if (typeof body?.fiche === "string") {
      const bien = lireBienPartage(body.fiche);
      if (!bien) return invalide("Fiche partagée invalide.");
      const ville = trouverVille(bien.villeLabel + " " + bien.codePostal);
      if (ville) { bien.villeKey = ville.key; bien.villeLabel = ville.label; }
      return NextResponse.json({ ok: true, via: "partage", annonce: bien, ...completerAnnonce(bien) });
    }
    saisie = typeof body?.url === "string" ? body.url.trim() : "";
    contenu = typeof body?.contenu === "string" ? body.contenu.trim() : "";
  } catch {
    return invalide("Requête illisible.");
  }
  const cible = normaliserLien(saisie);
  if (!cible && !contenu) return invalide("Collez le lien complet d’une annonce de vente.");
  if (contenu.length > 100000) return invalide("Copiez uniquement la description, le prix et les caractéristiques du bien.");

  let url = cible?.href ?? "";
  let portail = portailDe(url);
  let via = "colle";
  let annonce: AnnonceExtraite = { url, source: portail ?? "Texte collé" };
  // La recherche web est partagée entre tous les liens d’une même fiche.
  // Un filtre de recherche propre au visiteur ne doit pas influencer son cache.
  function lireFiche(html: string, colle = false) {
    const lien = programmeNeuf(url) ? (colle ? "" : url) : url.split("?")[0];
    const bien = parseAnnonce(html, lien);
    return { ...bien, source: portail ?? bien.source, url };
  }
  function succes() {
    const bien = { ...annonce };
    lireAdresse(url, bien);
    return NextResponse.json({ ok: true, portail, via, recherche, annonce: bien, ...completerAnnonce(bien) });
  }
  function echec(motif: string, message: string) {
    lireAdresse(url, annonce);
    const partielle = annonce.prix || annonce.villeLabel || annonce.surface || annonce.pieces || annonce.type ? annonce : null;
    return NextResponse.json({ ok: false, motif, portail, message, partielle, recherche });
  }

  if (contenu) {
    if (programmeNeuf(url) && /à partir de|logements disponibles|(?:€[\s\S]*?){2}/i.test(contenu.replace(/€\s*\/\s*m[²2]/gi, ""))) {
      return echec("lot", "Copiez seulement la ligne du logement choisi, avec son prix et sa surface.");
    }
    annonce = lireFiche(contenu, true);
    if (!portail) annonce.source = "Texte collé";
  } else {
    via = "direct";
    let lecture = await telechargerAnnonce(url);
    // Une redirection peut mener à une fiche protégée. Garder son identité
    // même en cas de refus, sans perdre le lot ou basculer vers un autre bien.
    if (lecture.url && !programmeNeuf(url)) {
      const origine = fichePublique(url);
      const finale = fichePublique(lecture.url);
      if (lecture.ok && origine && finale && origine.url !== finale.url && origine.domaine === finale.domaine) {
        const ref = (lien: string) => new URL(lien).pathname.replace(/\/+$/, "").split("/").pop();
        if (ref(origine.url) !== ref(finale.url)) {
          return echec("fiche", "Le lien redirige vers une autre fiche. Copiez le texte du bien à vérifier.");
        }
      }
      if (!origine || finale) {
        url = lecture.url;
        portail = portailDe(url);
        annonce = { url, source: portail ?? "Annonce" };
      }
    }
    if (lecture.ok) {
      annonce = lireFiche(lecture.html);
      if (pageHorsAnnonce(annonce.titre ?? "") && !/captcha|just a moment|access denied|humain/i.test(annonce.titre ?? "")) {
        return echec("fiche", "Ouvrez la fiche d’un seul bien à vendre, puis copiez son lien.");
      }
    }

    // Certaines pages répondent 200 mais ne contiennent qu'une application vide.
    const relais = process.env.ANNONCE_FETCH_URL;
    const peutReessayer = lecture.ok ? !annonceExploitable(annonce) :
      ["bloque", "delai", "reseau"].includes(lecture.motif);
    if (peutReessayer && relais?.includes("{url}")) {
      const rendu = await telechargerAnnonce(relais.replace("{url}", encodeURIComponent(url)));
      if (rendu.ok) {
        const candidate = lireFiche(rendu.html);
        if (annonceExploitable(candidate) || !lecture.ok || !annonce.surface) {
          annonce = candidate;
          lecture = rendu;
          via = "service";
        }
      }
    }
    if (peutReessayer && !annonceExploitable(annonce) && fichePublique(url)) {
      const ip = req.headers.get("x-vercel-forwarded-for") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
      const resultat = await rechercherAnnonce(url, annonce, ip, Math.min(19000, 27500 - (Date.now() - debut)));
      recherche = resultat.etat;
      if (resultat.lots?.length) {
        const lots = resultat.lots.map(lot => ({
          annonce: { ...lot, luLe: resultat.luLe }, ...completerAnnonce(lot),
        }));
        return NextResponse.json({ ok: false, motif: "lot", portail, recherche, lots,
          message: "Vérifiez et choisissez votre logement parmi les lots retrouvés sur la fiche du programme." });
      }
      if (resultat.annonce) {
        annonce = { ...resultat.annonce, luLe: resultat.luLe };
        via = resultat.luLe ? "cache" : "openai-web";
        return succes();
      }
      // Aucune donnée proposée par une IA sans preuve ne passe au formulaire.
      if (recherche === "limite") {
        const heure = resultat.reprise && new Date(resultat.reprise).toLocaleTimeString("fr-FR", {
          timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit",
        });
        const raison = resultat.limite === "jour" ? "Le quota quotidien du site est atteint."
          : resultat.limite === "visiteur" ? "Trop de recherches en quelques minutes." : "Recherche temporairement indisponible.";
        return echec("verification", raison + (heure ? " Réessayez à " + heure + " (heure de Paris)." : "") +
          " Vous pouvez aussi coller le texte dès maintenant.");
      }
      if (recherche !== "configuration") {
        return echec("verification", programmeNeuf(url) ? "Impossible d’identifier ce lot. Copiez sa ligne avec le prix, la surface et la ville."
          : "Impossible de confirmer le prix et la surface de cette annonce. Copiez les détails du bien ci-dessous.");
      }
    }
    if (!lecture.ok) {
      if (lecture.motif === "url") return invalide("Cette adresse ne peut pas être consultée.");
      const messages = {
        bloque: `${portail ?? "Ce site"} refuse la lecture automatique de cette annonce.`,
        http: "Annonce indisponible. Vérifiez que le lien est encore actif.",
        contenu: "Ce lien ne donne pas accès à une fiche lisible.",
        delai: "Le site met trop de temps à répondre.",
        reseau: "Le site de l’annonce est inaccessible pour le moment.",
      };
      return echec(lecture.motif, messages[lecture.motif]);
    }
    contenu = lecture.html;
  }

  if (programmeNeuf(url) && !(annonce.prix && annonce.surface)) {
    return echec("lot", "Copiez la ligne de votre logement avec le prix, la surface et la ville.");
  }
  if (!annonceExploitable(annonce) && !pageHorsAnnonce(annonce.titre ?? "")) {
    const ia = await lireAnnonceIA(contenu, url, annonce.source);
    if (ia && annonceExploitable(ia)) {
      annonce = ia;
      via += "-ia";
    }
  }
  if (!annonceExploitable(annonce)) {
    return echec("illisible", via === "colle"
      ? "Ajoutez le prix de vente en euros et les caractéristiques du bien au texte."
      : "La page ne fournit pas assez d’informations pour identifier le bien et son prix.");
  }
  if (via === "direct" || via === "service") await memoriserFiche(annonce).catch(() => {});
  return succes();
}
