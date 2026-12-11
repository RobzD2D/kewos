// La date mise en avant par les pages /sousbock et /promo, modifiable depuis /admin sans redéployer le site.
// GET  /api/sousbock.js : les données sous forme de script (window.SOUSBOCK), gardées en cache par le CDN.
// POST /api/sousbock    : vérifie le mot de passe (variable d'environnement Netlify ADMIN_PASSWORD).
// PUT  /api/sousbock    : enregistre les données (mot de passe requis), puis vide le cache.
import { getStore } from '@netlify/blobs';
import { purgeCache } from '@netlify/cache';
import { createHash, timingSafeEqual } from 'node:crypto';

export const config = { path: ['/api/sousbock', '/api/sousbock.js'] };
const CLE = 'date'; // une seule date ; l'ancienne clé « donnees » (liste de dates) n'est plus lue

// Contenu servi tant que rien n'a été enregistré depuis /admin (celui des pages au moment de la mise en place).
export const DEFAUT = {
  quand: '2026-12-09T21:00',
  ville: 'Lille',
  dep: '59',
  salle: 'Le Spotlight',
  adresse: '100 rue Léon Gambetta',
  billetterie: 'https://billetterie-spotlight.mapado.com/event/693629-kewos-employe-modele?eventDate=2679991',
  tarif: '20 €, étudiants 16 €',
  duree: '1 h 10',
  accroche: 'Ribeauvillé affiche déjà complet : prochain arrêt, le Nord.',
  convocTitre: 'On vous attend au Spotlight',
  convocTexte: "Ribeauvillé, c'est complet deux soirs de suite. Il reste des places à Lille.",
};

// Champs texte : [longueur maximale, nom dans les messages d'erreur]
const CHAMPS = {
  ville: [60, 'La ville'], dep: [5, 'Le département'], salle: [80, 'La salle'], adresse: [150, "L'adresse"],
  billetterie: [500, 'Le lien billetterie'], tarif: [100, 'Le tarif'], duree: [40, 'La durée'],
  accroche: [300, 'La phrase sous le titre'], convocTitre: [120, 'Le titre de la convocation'], convocTexte: [300, 'Le texte de la convocation'],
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
  if (typeof entree?.quand !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(entree.quand) || Number.isNaN(Date.parse(entree.quand))) {
    throw new Error("La date et l'heure sont invalides.");
  }
  const propre = { quand: entree.quand };
  for (const [cle, [max, nom]] of Object.entries(CHAMPS)) {
    const valeur = entree[cle] ?? '';
    if (typeof valeur !== 'string' || valeur.length > max) throw new Error(`${nom} : ${max} caractères maximum.`);
    propre[cle] = valeur.trim();
  }
  if (!propre.ville || !propre.salle) throw new Error('La ville et la salle sont obligatoires.');
  if (propre.billetterie && !estHttps(propre.billetterie)) throw new Error('Le lien billetterie doit commencer par https://');
  return propre;
}

const empreinte = (s) => createHash('sha256').update(String(s)).digest();
// Refuse tout si le mot de passe configuré manque ou fait moins de 12 caractères.
export const motDePasseOk = (recu, attendu) =>
  typeof attendu === 'string' && attendu.length >= 12 && timingSafeEqual(empreinte(recu), empreinte(attendu));

export default async (req) => {
  const store = getStore({ name: 'sousbock', consistency: 'strong' });

  if (req.method === 'GET') {
    const donnees = (await store.get(CLE, { type: 'json' })) ?? DEFAUT;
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
  await store.setJSON(CLE, donnees);
  try {
    await purgeCache({ tags: ['sousbock'] });
  } catch {
    return Response.json({ ok: true, attention: "Enregistré, mais les pages peuvent mettre jusqu'à une heure à se mettre à jour." });
  }
  return Response.json({ ok: true });
};
