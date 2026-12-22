import { NextRequest, NextResponse } from "next/server";
import { parseAnnonce, parseContenuColle, portailDe, urlValide, annonceExploitable, lireAdresse } from "@/lib/parseAnnonce";
import { completerAnnonce, type AnnonceExtraite } from "@/lib/estimations";
import { lireAnnonceIA, lectureIADisponible } from "@/lib/lireAnnonceIA";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIMEOUT_MS = 12000;
const TAILLE_MAX = 3_000_000;   // 3 Mo de HTML suffisent largement

// Les grands portails (SeLoger, Leboncoin, Bien'ici…) sont protégés par des
// services anti-robots qui refusent les requêtes venant d'un hébergeur. On se
// présente comme un navigateur courant : cela suffit pour les sites d'agences,
// pas pour ceux qui analysent l'adresse IP et l'empreinte TLS.
const ENTETES: Record<string, string> = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7",
  "Sec-Ch-Ua": '"Chromium";v="131", "Not_A Brand";v="24", "Google Chrome";v="131"',
  "Sec-Ch-Ua-Mobile": "?0",
  "Sec-Ch-Ua-Platform": '"macOS"',
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "cross-site",
  "Sec-Fetch-User": "?1",
  "Upgrade-Insecure-Requests": "1",
  "Referer": "https://www.google.com/",
};

/**
 * Service de rendu tiers, facultatif. Renseigner ANNONCE_FETCH_URL avec un
 * gabarit contenant {url}, par exemple :
 *   https://api.scraperapi.com/?api_key=XXX&url={url}
 *   https://app.scrapingbee.com/api/v1/?api_key=XXX&premium_proxy=true&url={url}
 * Il n'est sollicité que lorsque la lecture directe est refusée, afin de ne
 * consommer des crédits que sur les portails protégés.
 */
function urlViaService(cible: string): string | null {
  const gabarit = process.env.ANNONCE_FETCH_URL;
  if (!gabarit || !gabarit.includes("{url}")) return null;
  return gabarit.replace("{url}", encodeURIComponent(cible));
}

/** Bloque les adresses internes : l'URL vient du client. */
function hoteInterdit(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".internal") || h.endsWith(".local")) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
    const [a, b] = h.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254)) return true;
  }
  if (h.includes(":")) return true;   // IPv6 littérale
  return false;
}

type Lecture =
  | { ok: true; html: string; via: "direct" | "service" }
  | { ok: false; motif: "bloque" | "http" | "contenu" | "delai" | "reseau"; statut?: number };

async function telecharger(cible: string, entetes: Record<string, string>): Promise<Lecture> {
  try {
    const ctrl = new AbortController();
    const minuteur = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    const rep = await fetch(cible, { headers: entetes, redirect: "follow", signal: ctrl.signal, cache: "no-store" });
    clearTimeout(minuteur);

    if (!rep.ok) {
      const bloquant = rep.status === 403 || rep.status === 429 || rep.status === 401 || rep.status === 406;
      return { ok: false, motif: bloquant ? "bloque" : "http", statut: rep.status };
    }
    const type = rep.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml|text\/plain/i.test(type)) {
      return { ok: false, motif: "contenu", statut: rep.status };
    }
    const brut = await rep.text();
    return { ok: true, html: brut.length > TAILLE_MAX ? brut.slice(0, TAILLE_MAX) : brut, via: "direct" };
  } catch (e) {
    const avorte = e instanceof Error && e.name === "AbortError";
    return { ok: false, motif: avorte ? "delai" : "reseau" };
  }
}

/** Réponse d'échec : on rend quand même ce que l'adresse seule a révélé. */
function echec(
  url: string, portail: string | null, motif: string, message: string, statut?: number,
) {
  const partielle: AnnonceExtraite = { url, source: portail ?? "Annonce" };
  lireAdresse(url, partielle);
  const aDuContexte = !!(partielle.villeLabel || partielle.surface || partielle.pieces || partielle.type);
  return NextResponse.json({
    ok: false, motif, portail, statut, message,
    // Permet au client de poursuivre : le formulaire est déjà partiellement rempli
    partielle: aDuContexte ? partielle : null,
  }, { status: 200 });
}

export async function POST(req: NextRequest) {
  let url: string, contenuColle: string;
  try {
    const body = await req.json();
    url = String(body?.url ?? "").trim();
    contenuColle = String(body?.contenu ?? "").trim();
  } catch {
    return NextResponse.json({ ok: false, motif: "requete", message: "Requête illisible." }, { status: 400 });
  }

  if (!urlValide(url)) {
    return NextResponse.json({
      ok: false, motif: "url",
      message: "Ce lien ne semble pas valide. Collez l'adresse complète de l'annonce, en commençant par https://",
    }, { status: 400 });
  }

  const cible = new URL(url);
  if (hoteInterdit(cible.hostname)) {
    return NextResponse.json({ ok: false, motif: "url", message: "Ce lien ne peut pas être lu." }, { status: 400 });
  }

  const portail = portailDe(url);

  /* ── Voie 1 : le client a collé lui-même le contenu de l'annonce ──────── */
  if (contenuColle.length > 120) {
    // Un contenu collé n'a plus aucune structure : c'est le cas où un modèle
    // lit nettement mieux que des motifs. Repli sur les motifs s'il n'est pas
    // configuré, ou s'il n'aboutit pas.
    const parIA = await lireAnnonceIA(contenuColle, url, portail ?? "Annonce");
    const annonce = parIA ?? parseContenuColle(contenuColle, url);
    if (!annonceExploitable(annonce)) {
      return echec(url, portail, "colle-illisible",
        "Le texte collé ne contient pas de prix identifiable. Vérifiez d'avoir bien copié toute la page de l'annonce.");
    }
    const { champs, estimations } = completerAnnonce(annonce);
    return NextResponse.json({ ok: true, portail, via: parIA ? "colle-ia" : "colle", annonce, champs, estimations });
  }

  /* ── Voie 2 : lecture directe, puis service de rendu si elle est refusée ─ */
  const entetes = { ...ENTETES, Origin: cible.origin, Referer: `${cible.origin}/` };
  let lecture = await telecharger(cible.toString(), entetes);

  if (!lecture.ok && (lecture.motif === "bloque" || lecture.motif === "delai" || lecture.motif === "reseau")) {
    const relais = urlViaService(cible.toString());
    if (relais) {
      const viaService = await telecharger(relais, { "User-Agent": ENTETES["User-Agent"] });
      if (viaService.ok) lecture = { ...viaService, via: "service" };
    }
  }

  if (!lecture.ok) {
    const nom = portail ?? "Ce site";
    const messages: Record<string, string> = {
      bloque: `${nom} bloque la lecture automatique depuis un serveur. C'est une protection anti-robot du site, pas une erreur de votre lien.`,
      http: `L'annonce n'a pas pu être ouverte (erreur ${lecture.statut ?? "inconnue"}). Le lien a peut-être expiré.`,
      contenu: "Ce lien ne pointe pas vers une page d'annonce.",
      delai: `${nom} met trop de temps à répondre.`,
      reseau: `${nom} n'a pas pu être joint.`,
    };
    console.warn("[annonce] échec", { hote: cible.hostname, motif: lecture.motif, statut: lecture.statut });
    return echec(url, portail, lecture.motif, messages[lecture.motif], lecture.statut);
  }

  // Les motifs d'abord : sur un portail connu ils sont gratuits et sûrs.
  // Le modèle prend le relais quand ils ne trouvent pas le prix.
  let annonce = parseAnnonce(lecture.html, url);
  let viaIA = false;
  if (!annonceExploitable(annonce) && lectureIADisponible()) {
    const parIA = await lireAnnonceIA(lecture.html, url, portail ?? "Annonce");
    if (parIA) { annonce = parIA; viaIA = true; }
  }

  if (!annonceExploitable(annonce)) {
    return echec(url, portail, "illisible",
      `${portail ?? "Cette page"} n'a pas livré le prix du bien : l'annonce est peut-être retirée, ou son contenu est chargé après coup.`);
  }

  const { champs, estimations } = completerAnnonce(annonce);
  return NextResponse.json({ ok: true, portail, via: viaIA ? `${lecture.via}-ia` : lecture.via, annonce, champs, estimations });
}
