// Tests de la fonction des dates sous-bock : node --test scripts/sousbock.test.mjs
// (à lancer après « npm install » à la racine du site).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BlobsServer } from '@netlify/blobs/server';
import handler, { DEFAUT, nettoyer, motDePasseOk } from '../netlify/functions/sousbock.mjs';

const date = (champs) => ({ quand: '2027-03-04T20:00', ville: 'Brive', salle: "L'Improviste", ...champs });

test('nettoyer : garde les champs attendus et trie par date', () => {
  assert.deepEqual(nettoyer(DEFAUT), DEFAUT);
  const propre = nettoyer({ dates: [date({ quand: '2027-05-01T20:00' }), date({ intrus: 'x', complet: 'oui' })], accroche: '  Salut  ' });
  assert.deepEqual(propre.dates.map((d) => d.quand), ['2027-03-04T20:00', '2027-05-01T20:00']);
  assert.equal(propre.dates[0].intrus, undefined);
  assert.equal(propre.dates[0].complet, false);
  assert.equal(propre.accroche, 'Salut');
});

test('nettoyer : refuse les données invalides', () => {
  for (const [entree, attendu] of [
    [null, /Liste de dates/],
    [{ dates: Array(51).fill(date()) }, /50 au maximum/],
    [{ dates: [date({ quand: '4 mars' })] }, /date et l'heure/],
    [{ dates: [date({ quand: '2027-13-40T20:00' })] }, /date et l'heure/],
    [{ dates: [date({ ville: '' })] }, /ville et la salle/],
    [{ dates: [date({ billetterie: 'http://exemple.fr' })] }, /https/],
    [{ dates: [date({ billetterie: 'javascript:alert(1)' })] }, /https/],
    [{ dates: [date({ tarif: 'x'.repeat(101) })] }, /tarif : 100 caractères/],
    [{ dates: [], accroche: 42 }, /phrase sous le titre/],
  ]) assert.throws(() => nettoyer(entree), attendu);
});

test('motDePasseOk : compare et refuse un mot de passe configuré trop court', () => {
  assert.equal(motDePasseOk('un-mot-de-passe-long', 'un-mot-de-passe-long'), true);
  assert.equal(motDePasseOk('mauvais', 'un-mot-de-passe-long'), false);
  assert.equal(motDePasseOk(undefined, 'un-mot-de-passe-long'), false);
  assert.equal(motDePasseOk('court', 'court'), false);
  assert.equal(motDePasseOk('', undefined), false);
});

test('fonction : lecture, refus et enregistrement avec un stockage Blobs local', async () => {
  const serveur = new BlobsServer({ directory: mkdtempSync(join(tmpdir(), 'blobs-')), token: 'jeton' });
  const { port } = await serveur.start();
  const url = `http://localhost:${port}`;
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ siteID: 'local', token: 'jeton', edgeURL: url, uncachedEdgeURL: url })).toString('base64');
  process.env.NETLIFY_LOCAL = 'true'; // purgeCache ne fait rien en local
  process.env.ADMIN_PASSWORD = 'un-mot-de-passe-long';
  const appel = (method, corps) => handler(new Request('https://lekewos.fr/api/sousbock', { method, body: corps && JSON.stringify(corps) }));
  const lire = async () => {
    const rep = await appel('GET');
    const window = {};
    new Function('window', await rep.text())(window);
    return { rep, donnees: window.SOUSBOCK };
  };
  try {
    const avant = await lire();
    assert.deepEqual(avant.donnees, DEFAUT);
    assert.equal(avant.rep.headers.get('netlify-cache-tag'), 'sousbock');

    assert.equal((await appel('POST', { password: 'faux' })).status, 401);
    assert.equal((await appel('POST', { password: 'un-mot-de-passe-long' })).status, 204);
    assert.equal((await appel('PUT', { password: 'faux', donnees: DEFAUT })).status, 401);
    assert.equal((await appel('PUT', { password: 'un-mot-de-passe-long', donnees: { dates: [date({ ville: '' })] } })).status, 400);
    assert.equal((await appel('DELETE')).status, 405);

    const nouvelles = { dates: [date({ billetterie: 'https://www.billetweb.fr/kewos' })], duree: '1 h 15', accroche: '', convocTitre: 'À Brive !', convocTexte: '' };
    assert.equal((await appel('PUT', { password: 'un-mot-de-passe-long', donnees: nouvelles })).status, 200);
    assert.deepEqual((await lire()).donnees, nettoyer(nouvelles));
  } finally {
    await serveur.stop();
  }
});
