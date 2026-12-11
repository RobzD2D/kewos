// Dates des pages /sousbock et /promo, modifiables depuis /admin sans redéployer le site.
// GET  /api/sousbock.js : les données sous forme de script (window.SOUSBOCK), gardées en cache par le CDN.
// POST /api/sousbock    : vérifie le mot de passe (variable d'environnement Netlify ADMIN_PASSWORD).
// PUT  /api/sousbock    : enregistre les données (mot de passe requis), puis vide le cache.
import { getStore } from '@netlify/blobs';
import { purgeCache } from '@netlify/cache';
import { createHash, timingSafeEqual } from 'node:crypto';

export const config = { path: ['/api/sousbock', '/api/sousbock.js'] };

// Contenu servi tant que rien n'a été enregistré depuis /admin (celui des pages au moment de la mise en place).
export const DEFAUT = {
  dates: [
    { quand: '2026-12-09T21:00', ville: 'Lille', dep: '59', salle: 'Le Spotlight', adresse: '100 rue Léon Gambetta', billetterie: 'https://billetterie-spotlight.mapado.com/event/693629-kewos-employe-modele?eventDate=2679991', tarif: '20 €, étudiants 16 €', complet: false },
    { quand: '2027-01-29T20:30', ville: 'Ribeauvillé', dep: '68', salle: 'Casino Barrière', adresse: '', billetterie: '', tarif: '', complet: true },
    { quand: '2027-01-30T20:30', ville: 'Ribeauvillé', dep: '68', salle: 'Casino Barrière', adresse: '', billetterie: '', tarif: '', complet: true },
  ],
  duree: '1 h 10',
  accroche: 'Ribeauvillé affiche déjà complet : prochain arrêt, le Nord.',
  convocTitre: 'On vous attend au Spotlight',
  convocTexte: "Ribeauvillé, c'est complet deux soirs de suite. Il reste des places à Lille.",
};

// [longueur maximale, nom dans les messages d'erreur]
const CHAMPS_DATE = { ville: [60, 'la ville'], dep: [5, 'le département'], salle: [80, 'la salle'], adresse: [150, "l'adresse"], billetterie: [500, 'le lien billetterie'], tarif: [100, 'le tarif'] };
const TEXTES = { duree: [40, 'la durée'], accroche: [300, 'la phrase sous le titre'], convocTitre: [120, 'le titre de la convocation'], convocTexte: [300, 'le texte de la convocation'] };

const texte = (valeur, [max, nom], ou) => {
  if (valeur == null) return '';
  if (typeof valeur !== 'string' || valeur.length > max) throw new Error(`${ou}${nom} : ${max} caractères maximum.`);
  return valeur.trim();
};

const estHttps = (s) => {
  try {
    return new URL(s).protocol === 'https:';
  } catch {
    return false;
  }
};

// Ne garde que les champs attendus, vérifiés ; lève une Error au message lisible par Kéwos sinon.
export function nettoyer(entree) {
  if (!entree || !Array.isArray(entree.dates) || entree.dates.length > 50) throw new Error('Liste de dates invalide (50 au maximum).');
  const dates = entree.dates.map((d, i) => {
    const ou = `Date n° ${i + 1}, `;
    if (typeof d?.quand !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.quand) || Number.isNaN(Date.parse(d.quand))) {
      throw new Error(`${ou}la date et l'heure sont invalides.`);
    }
    const propre = { quand: d.quand, complet: d.complet === true };
    for (const [cle, regle] of Object.entries(CHAMPS_DATE)) propre[cle] = texte(d[cle], regle, ou);
    if (!propre.ville || !propre.salle) throw new Error(`${ou}la ville et la salle sont obligatoires.`);
    if (propre.billetterie && !estHttps(propre.billetterie)) {
      throw new Error(`${ou}le lien billetterie doit commencer par https://`);
    }
    return propre;
  });
  dates.sort((a, b) => a.quand.localeCompare(b.quand));
  const propre = { dates };
  for (const [cle, regle] of Object.entries(TEXTES)) propre[cle] = texte(entree[cle], regle, '');
  return propre;
}

const empreinte = (s) => createHash('sha256').update(String(s)).digest();
// Refuse tout si le mot de passe configuré manque ou fait moins de 12 caractères.
export const motDePasseOk = (recu, attendu) =>
  typeof attendu === 'string' && attendu.length >= 12 && timingSafeEqual(empreinte(recu), empreinte(attendu));

export default async (req) => {
  const store = getStore({ name: 'sousbock', consistency: 'strong' });

  if (req.method === 'GET') {
    const donnees = (await store.get('donnees', { type: 'json' })) ?? DEFAUT;
    return new Response(`window.SOUSBOCK = ${JSON.stringify(donnees)};\n`, {
      headers: {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': 'public, max-age=0, must-revalidate',
        // Une heure au plus si le vidage du cache échouait ; sinon le cache est vidé à chaque enregistrement.
        'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=3600',
        'Netlify-Cache-Tag': 'sousbock',
      },
    });
  }
  if (req.method !== 'POST' && req.method !== 'PUT') return new Response(null, { status: 405 });

  const corps = await req.json().catch(() => null);
  if (!motDePasseOk(corps?.password, process.env.ADMIN_PASSWORD)) {
    return Response.json({ erreur: 'Mot de passe incorrect.' }, { status: 401 });
  }
  if (req.method === 'POST') return new Response(null, { status: 204 });

  let donnees;
  try {
    donnees = nettoyer(corps.donnees);
  } catch (e) {
    return Response.json({ erreur: e.message }, { status: 400 });
  }
  await store.setJSON('donnees', donnees);
  try {
    await purgeCache({ tags: ['sousbock'] });
  } catch {
    return Response.json({ ok: true, attention: "Enregistré, mais les pages peuvent mettre jusqu'à une heure à se mettre à jour." });
  }
  return Response.json({ ok: true });
};
