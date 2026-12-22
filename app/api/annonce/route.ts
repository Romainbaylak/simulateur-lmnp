import { NextRequest, NextResponse } from "next/server";
import { parseAnnonce, portailDe, urlValide, annonceExploitable } from "@/lib/parseAnnonce";
import { completerAnnonce } from "@/lib/estimations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIMEOUT_MS = 12000;
const TAILLE_MAX = 3_000_000;   // 3 Mo de HTML suffisent largement

// Les portails servent une page différente aux robots : on se présente comme
// un navigateur courant, ce qui est nécessaire pour obtenir le HTML complet.
const ENTETES = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
  "Cache-Control": "no-cache",
  "Upgrade-Insecure-Requests": "1",
};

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

export async function POST(req: NextRequest) {
  let url: string;
  try {
    const body = await req.json();
    url = String(body?.url ?? "").trim();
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

  let html = "";
  try {
    const ctrl = new AbortController();
    const minuteur = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    const rep = await fetch(cible.toString(), {
      headers: ENTETES,
      redirect: "follow",
      signal: ctrl.signal,
      cache: "no-store",
    });
    clearTimeout(minuteur);

    if (!rep.ok) {
      return NextResponse.json({
        ok: false, motif: rep.status === 403 || rep.status === 429 ? "bloque" : "http",
        portail,
        message: rep.status === 403 || rep.status === 429
          ? `${portail ?? "Ce site"} a refusé la lecture automatique de l'annonce.`
          : `L'annonce n'a pas pu être ouverte (erreur ${rep.status}).`,
      }, { status: 200 });
    }

    const type = rep.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml/i.test(type)) {
      return NextResponse.json({
        ok: false, motif: "contenu", portail,
        message: "Ce lien ne pointe pas vers une page d'annonce.",
      }, { status: 200 });
    }

    const brut = await rep.text();
    html = brut.length > TAILLE_MAX ? brut.slice(0, TAILLE_MAX) : brut;
  } catch (e) {
    const avorte = e instanceof Error && e.name === "AbortError";
    return NextResponse.json({
      ok: false, motif: avorte ? "delai" : "reseau", portail,
      message: avorte
        ? "L'annonce met trop de temps à répondre."
        : "L'annonce n'a pas pu être jointe.",
    }, { status: 200 });
  }

  const annonce = parseAnnonce(html, url);

  if (!annonceExploitable(annonce)) {
    return NextResponse.json({
      ok: false, motif: "illisible", portail,
      message: `${portail ?? "Cette page"} n'a pas livré le prix du bien.`,
      annonce,
    }, { status: 200 });
  }

  const { champs, estimations } = completerAnnonce(annonce);

  return NextResponse.json({ ok: true, portail, annonce, champs, estimations });
}
