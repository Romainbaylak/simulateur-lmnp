import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  parseAnnonce, portailDe, normaliserLien, annonceExploitable, lireAdresse, pageHorsAnnonce,
} from "@/lib/parseAnnonce";
import { completerAnnonce, type AnnonceExtraite } from "@/lib/estimations";
import { lireAnnonceIA } from "@/lib/lireAnnonceIA";
import { fichePublique, rechercherAnnonce, type Recherche } from "@/lib/rechercheAnnonce";
import { telechargerAnnonce } from "@/lib/telechargerAnnonce";

// Comparaison ponctuelle réservée aux six fiches du test qui nécessitent
// la recherche web. Le profil de recherche des visiteurs reste inchangé.
function essaiNano(req: NextRequest, url: string) {
  const essai = req.headers.get("x-essai-annonce");
  if (!essai || Date.now() >= 1797963107437) return false;
  const empreinte = createHash("sha256").update(essai + "|" + url).digest("hex");
  return [
    "1c4fa91176735edb09d162f3e99952a7b93bc749f5864e626133b181151f8d2a",
    "1ad33b1d1be253083e084b14c48a425736ba7b627cfafc8ee1cd22af4d19e61e",
    "abea2ae2e9af3e6386c64e401311e2d62fbf4eb9e54f6e517d3c087a4b9cad4c",
    "f6949edf78a0b0a1094d7cab07a1cd2adad9a7231b4edaf8b0f39402cfeec78e",
    "b9fa91cb8b76d8cfe6533311d778ab2335f85544d1e580ffe153287cecade4c9",
    "3304cd5707fbc7f78c55369e38eb8da5bfa3cf78bc50da908591cecea3bac20e",
  ].includes(empreinte);
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function invalide(message: string) {
  return NextResponse.json({ ok: false, motif: "url", message }, { status: 400 });
}

export async function POST(req: NextRequest) {
  const debut = Date.now();
  let recherche: Recherche["etat"] | undefined;
  let saisie: string, contenu: string;
  try {
    const body = await req.json();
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
  function echec(motif: string, message: string) {
    lireAdresse(url, annonce);
    const partielle = annonce.prix || annonce.villeLabel || annonce.surface || annonce.pieces || annonce.type ? annonce : null;
    return NextResponse.json({ ok: false, motif, portail, message, partielle, recherche });
  }

  if (contenu) {
    annonce = parseAnnonce(contenu, url);
    if (!portail) annonce.source = "Texte collé";
  } else {
    via = "direct";
    let lecture = await telechargerAnnonce(url);
    if (lecture.ok) {
      url = lecture.url;
      portail = portailDe(url);
      annonce = parseAnnonce(lecture.html, url);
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
        const candidate = parseAnnonce(rendu.html, url);
        if (annonceExploitable(candidate) || !lecture.ok || !annonce.surface) {
          annonce = candidate;
          lecture = rendu;
          via = "service";
        }
      }
    }
    if (peutReessayer && !annonceExploitable(annonce) && fichePublique(url)) {
      const ip = req.headers.get("x-vercel-forwarded-for") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
      const essai = essaiNano(req, url);
      const resultat = await rechercherAnnonce(url, annonce, ip, Math.min(19000, 27500 - (Date.now() - debut)), essai);
      if (essai) {
        const a = resultat.annonce;
        return NextResponse.json({ ...resultat, ok: !!a, via: "essai-nano", ...(a && completerAnnonce(a)) });
      }
      recherche = resultat.etat;
      if (resultat.annonce) {
        annonce = resultat.annonce;
        return NextResponse.json({ ok: true, portail, via: "openai-web", recherche, annonce, ...completerAnnonce(annonce) });
      }
      // Aucune donnée proposée par une IA sans preuve ne passe au formulaire.
      if (recherche !== "configuration") {
        return echec("verification", recherche === "limite"
          ? "La limite de recherches automatiques est atteinte. Collez le texte de la fiche pour continuer."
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
  return NextResponse.json({ ok: true, portail, via, annonce, ...completerAnnonce(annonce) });
}
