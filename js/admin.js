/* =====================================================================
   KEWOS — admin de la date mise en avant par les pages sous-bock et promo
   (admin.html). Lit les données dans window.SOUSBOCK (/api/sousbock.js)
   et les enregistre par PUT /api/sousbock avec le mot de passe.
   ===================================================================== */
(function () {
  'use strict';

  var API = '/api/sousbock';
  var CHAMPS = ['quand', 'ville', 'salle', 'dep', 'adresse', 'billetterie', 'tarif', 'duree', 'accroche', 'convocTitre', 'convocTexte'];
  var login = document.getElementById('login');
  var editeur = document.getElementById('editeur');
  var motDePasse = '';
  try { motDePasse = sessionStorage.getItem('kewos-admin') || ''; } catch (e) {}

  var message = function (form, texte, erreur) {
    var p = form.querySelector('.form-msg');
    p.textContent = texte;
    p.classList.toggle('is-error', !!erreur);
  };
  var envoyer = function (methode, corps) {
    corps.password = motDePasse;
    return fetch(API, { method: methode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  };

  var rempli = false;
  var ouvrir = function () {
    login.hidden = true;
    editeur.hidden = false;
    if (rempli) return; // retour après une reconnexion : on garde la saisie en cours
    rempli = true;
    CHAMPS.forEach(function (k) { editeur.elements[k].value = window.SOUSBOCK[k] || ''; });
  };
  var deconnecter = function (texte) {
    try { sessionStorage.removeItem('kewos-admin'); } catch (e) {}
    editeur.hidden = true;
    login.hidden = false;
    message(login, texte, true);
  };

  // Sans les données actuelles, un enregistrement effacerait les textes : on n'ouvre pas l'éditeur.
  if (!window.SOUSBOCK) {
    login.querySelector('button').disabled = true;
    message(login, 'La date actuelle n\'a pas pu être chargée. Rechargez la page dans un instant.', true);
    return;
  }
  if (motDePasse) ouvrir();

  login.addEventListener('submit', function (e) {
    e.preventDefault();
    motDePasse = login.elements.password.value;
    message(login, 'Vérification…');
    envoyer('POST', {}).then(function (rep) {
      if (rep.status === 401) throw new Error('Mot de passe incorrect.');
      if (!rep.ok) throw new Error('Erreur du serveur (' + rep.status + '), réessayez.');
      try { sessionStorage.setItem('kewos-admin', motDePasse); } catch (err) {}
      message(login, '');
      ouvrir();
    }).catch(function (err) { message(login, err.message, true); });
  });

  editeur.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!editeur.checkValidity()) { editeur.reportValidity(); return; }

    var donnees = {};
    CHAMPS.forEach(function (k) { donnees[k] = editeur.elements[k].value; });

    var bouton = editeur.querySelector('[type="submit"]');
    bouton.disabled = true;
    message(editeur, 'Enregistrement…');
    envoyer('PUT', { donnees: donnees })
      .then(function (rep) {
        return rep.json().catch(function () { return {}; }).then(function (corps) {
          if (rep.status === 401) return deconnecter('Mot de passe refusé : reconnectez-vous, votre saisie est gardée.');
          if (!rep.ok) throw new Error(corps.erreur || 'Erreur du serveur (' + rep.status + '), réessayez.');
          message(editeur, corps.attention || 'Enregistré : les pages /sousbock et /promo sont à jour.', !!corps.attention);
        });
      })
      .catch(function (err) { message(editeur, err.message, true); })
      .then(function () { bouton.disabled = false; });
  });
})();
