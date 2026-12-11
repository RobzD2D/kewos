/* =====================================================================
   KEWOS — admin des dates des pages sous-bock et promo (admin.html)
   Lit les données dans window.SOUSBOCK (/api/sousbock.js) et les enregistre
   par PUT /api/sousbock avec le mot de passe.
   ===================================================================== */
(function () {
  'use strict';

  var API = '/api/sousbock';
  var TEXTES = ['duree', 'accroche', 'convocTitre', 'convocTexte'];
  var login = document.getElementById('login');
  var editeur = document.getElementById('editeur');
  var liste = document.getElementById('dates');
  var modele = document.getElementById('modeleDate');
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

  var ajouter = function (d) {
    var bloc = modele.content.firstElementChild.cloneNode(true);
    bloc.querySelectorAll('[data-k]').forEach(function (champ) {
      var valeur = d[champ.getAttribute('data-k')];
      if (champ.type === 'checkbox') champ.checked = !!valeur;
      else champ.value = valeur || '';
    });
    bloc.querySelector('[data-supprimer]').addEventListener('click', function () { bloc.remove(); });
    liste.appendChild(bloc);
    return bloc;
  };

  var rempli = false;
  var ouvrir = function () {
    login.hidden = true;
    editeur.hidden = false;
    if (rempli) return; // retour après une reconnexion : on garde la saisie en cours
    rempli = true;
    window.SOUSBOCK.dates.forEach(ajouter);
    TEXTES.forEach(function (k) { editeur.elements[k].value = window.SOUSBOCK[k] || ''; });
  };
  var deconnecter = function (texte) {
    try { sessionStorage.removeItem('kewos-admin'); } catch (e) {}
    editeur.hidden = true;
    login.hidden = false;
    message(login, texte, true);
  };

  // Sans les données actuelles, un enregistrement effacerait tout : on n'ouvre pas l'éditeur.
  if (!window.SOUSBOCK) {
    login.querySelector('button').disabled = true;
    message(login, 'Les dates actuelles n\'ont pas pu être chargées. Rechargez la page dans un instant.', true);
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

  document.getElementById('ajouter').addEventListener('click', function () {
    ajouter({}).querySelector('input').focus();
  });

  editeur.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!editeur.checkValidity()) { editeur.reportValidity(); return; }

    var donnees = { dates: [] };
    liste.querySelectorAll('.admin-date').forEach(function (bloc) {
      var d = {};
      bloc.querySelectorAll('[data-k]').forEach(function (champ) {
        d[champ.getAttribute('data-k')] = champ.type === 'checkbox' ? champ.checked : champ.value;
      });
      donnees.dates.push(d);
    });
    TEXTES.forEach(function (k) { donnees[k] = editeur.elements[k].value; });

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
