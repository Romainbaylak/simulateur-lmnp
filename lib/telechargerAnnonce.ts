import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { pipeline } from "node:stream/promises";
import ipaddr from "ipaddr.js";
import { normaliserLien } from "./parseAnnonce";

const MAX_OCTETS = 3_000_000;
type Lecture =
  | { ok: true; html: string; url: string }
  | { ok: false; motif: "bloque" | "http" | "contenu" | "delai" | "reseau" | "url"; statut?: number; url?: string };

export function adressePublique(ip: string) {
  return ipaddr.isValid(ip) && ipaddr.parse(ip).range() === "unicast";
}

// Vérifier les IP au moment de la connexion, sans seconde résolution DNS.
const resoudre: LookupFunction = (hote, options, callback) => {
  lookup(hote, { all: true, family: options.family }, (err, adresses) => {
    if (err) return callback(err, "", 0);
    if (!adresses.length || !adresses.every(a => adressePublique(a.address))) {
      return callback(Object.assign(new Error("Adresse non publique"), { code: "EPRIVATE" }), "", 0);
    }
    if (options.all) callback(null, adresses);
    else callback(null, adresses[0].address, adresses[0].family);
  });
};

function ouvrir(url: URL, signal: AbortSignal) {
  const client = url.protocol === "https:" ? https : http;
  return new Promise<http.IncomingMessage>((resolve, reject) => {
    client.get(url, {
      signal, lookup: resoudre,
      headers: {
        "User-Agent": "ToutLMNP/1.0 (+https://www.toutlmnp.fr/contact)",
        Accept: "text/html,application/xhtml+xml,text/plain",
        "Accept-Language": "fr-FR,fr;q=0.9",
        "Accept-Encoding": "gzip, deflate, br",
      },
    }, resolve).on("error", reject);
  });
}

async function lireCorps(rep: http.IncomingMessage, signal: AbortSignal) {
  const enc = rep.headers["content-encoding"];
  const decompress = enc === "gzip" ? createGunzip() : enc === "br" ? createBrotliDecompress() : enc === "deflate" ? createInflate() : null;
  const type = rep.headers["content-type"] ?? "";
  const decodeur = new TextDecoder(/charset=["']?(?:iso-8859-1|windows-1252)/i.test(type) ? "windows-1252" : "utf-8");
  let octets = 0;
  let html = "";
  async function lire(source: AsyncIterable<Buffer>) {
    for await (const bloc of source) {
      octets += bloc.length;
      if (octets > MAX_OCTETS) throw new RangeError("Page trop volumineuse");
      html += decodeur.decode(bloc, { stream: true });
    }
  }
  if (decompress) await pipeline(rep, decompress, lire, { signal });
  else await pipeline(rep, lire, { signal });
  return html + decodeur.decode();
}

export async function telechargerAnnonce(lien: string): Promise<Lecture> {
  const signal = AbortSignal.timeout(9000);
  let derniere: string | undefined;
  try {
    for (let i = 0; i <= 5; i++) {
      const url = normaliserLien(lien);
      if (!url) return { ok: false, motif: "url" };
      derniere = url.href;
      const rep = await ouvrir(url, signal);
      const statut = rep.statusCode ?? 0;
      if ([301, 302, 303, 307, 308].includes(statut) && rep.headers.location) {
        rep.destroy();
        lien = new URL(rep.headers.location, url).href;
        continue;
      }
      if (statut < 200 || statut >= 300) {
        rep.destroy();
        return { ok: false, url: derniere, motif: [401,403,406,429].includes(statut) ? "bloque" : "http", statut };
      }
      if (!/^(text\/(html|plain)|application\/xhtml\+xml)\b/i.test(rep.headers["content-type"] ?? "")) {
        rep.destroy();
        return { ok: false, motif: "contenu" };
      }
      return { ok: true, html: await lireCorps(rep, signal), url: url.href };
    }
    return { ok: false, motif: "http" };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EPRIVATE") return { ok: false, motif: "url" };
    return { ok: false, url: derniere, motif: signal.aborted ? "delai" : e instanceof RangeError ? "contenu" : "reseau" };
  }
}
