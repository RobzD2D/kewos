/* =====================================================================
   KEWOS — comportements propres à la page sous-bock (et à promo.html,
   qui la reprend sans horoscope : la partie 1 ne s'y lance pas)
   0. Dates (gérées depuis /admin)  1. Horoscope du jour  2. Barre de réservation
   ===================================================================== */
(function () {
  'use strict';

  var motionOff = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 0. Dates (gérées depuis /admin) ---------- */
  // window.SOUSBOCK vient de /api/sousbock.js (fonction Netlify). Sans lui (aperçu local, panne),
  // la page garde le contenu écrit dans le HTML. Ce script passe avant js/main.js, qui anime
  // ensuite le titre et les lignes de dates.
  var data = window.SOUSBOCK;
  if (data) {
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var at = function (d) { var p = d.quand.split(/\D/); return new Date(p[0], p[1] - 1, p[2], p[3], p[4]); };
    var dates = data.dates.filter(function (d) { return at(d) >= today; }); // déjà triées par la fonction
    var next = dates.filter(function (d) { return !d.complet; })[0];
    var resa = next && next.billetterie;

    var fr = function (d, opts) { return at(d).toLocaleDateString('fr-FR', opts); };
    var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
    var heure = function (d) { var t = d.quand.slice(11).split(':'); return +t[0] + 'h' + (t[1] === '00' ? '' : t[1]); };
    var nbsp = function (s) { return s.replace(/ ([:;!?€»])/g, ' $1').replace(/« /g, '« '); };
    var all = function (sel, fn) { document.querySelectorAll(sel).forEach(fn); };
    var set = function (key, text) { all('[data-sb="' + key + '"]', function (el) { el.textContent = text; }); };
    var el = function (tag, cls, text) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text) e.textContent = text;
      return e;
    };

    set('convocTitre', nbsp(data.convocTitre));
    set('convocTexte', nbsp(data.convocTexte));
    set('duree', nbsp(data.duree));

    // Lignes de la convocation : même balisage que celles écrites dans le HTML.
    var list = document.getElementById('sbDates');
    list.textContent = '';
    dates.forEach(function (d) {
      var li = el('li', 'date-row');
      li.setAttribute('data-reveal', '');
      var when = el('time', 'date-when');
      when.dateTime = d.quand;
      when.append(el('span', 'd', d.quand.slice(8, 10)), el('span', 'm', fr(d, { month: 'short' })), el('span', 'y', d.quand.slice(0, 4)));
      var where = el('span', 'date-where');
      where.append(el('strong', '', d.ville), el('em', '', d.salle + ' · ' + heure(d)));
      var status = el('span', 'date-status');
      if (d.complet) status.append(el('span', 'stamp', 'Complet'));
      else if (d.billetterie) {
        var a = el('a', d === next ? 'btn btn-solid' : 'btn btn-line', 'Réserver');
        a.href = d.billetterie;
        a.target = '_blank';
        a.rel = 'noopener';
        status.append(a);
      }
      li.append(when, where, status);
      list.append(li);
    });

    if (next) {
      var jour = cap(fr(next, { weekday: 'long' }));
      var jourMois = fr(next, { day: 'numeric', month: 'long' });
      var ou = next.salle + ', ' + next.ville;
      document.title = 'Kéwos – Employé Modèle · ' + ou;
      set('jour', jour);
      set('date', jourMois);
      set('accroche', nbsp(heure(next) + ' · ' + ou + '. ' + data.accroche).trim());
      set('ref', 'Réf. EM-' + next.quand.slice(0, 4) + '-' + next.ville.normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase());
      set('lieu', [next.salle, next.adresse, next.ville + (next.dep ? ' (' + next.dep + ')' : '')].filter(Boolean).join(', '));
      set('tarif', nbsp(next.tarif));
      all('[data-sb="tarif"]', function (dd) { dd.parentElement.style.display = next.tarif ? '' : 'none'; });
      all('[data-sb-maps]', function (a) {
        a.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([next.salle, next.adresse, next.ville].join(' '));
      });
      set('quandLong', jour + ' ' + jourMois + ' ' + next.quand.slice(0, 4) + ' · ' + heure(next) + ' · ' + ou);
      set('quandCourt', cap(fr(next, { weekday: 'short', day: 'numeric', month: 'short' })) + ' · ' + heure(next));
      set('ou', ou);
      set('bonus', 'un fou rire ' + jour.toLowerCase() + ' ' + jourMois + ' à ' + heure(next) + ' (' + ou + ').');
    } else {
      set('jour', 'Nouvelles');
      set('date', 'dates bientôt');
      set('accroche', nbsp(data.accroche));
      all('[data-sb-date]', function (e) { e.style.display = 'none'; });
    }
    all('[data-sb-lien]', function (a) { if (resa) a.href = resa; else a.style.display = 'none'; });
    all('[data-sb-resa]', function (e) { if (!resa) e.style.display = 'none'; });
    // Nombre de lettres pour la machine à écrire du titre (css/sousbock.css).
    all('.type-line[data-sb]', function (line) { line.style.setProperty('--n', line.textContent.length); });
  }

  // Le grand titre ne revient pas à la ligne (machine à écrire) : s'il dépasse, comme
  // « 30 septembre » sur un téléphone, on réduit sa taille juste ce qu'il faut (--fit).
  var l2 = document.querySelector('.sb-hero .l2');
  var ajuster = function () {
    l2.style.removeProperty('--fit');
    var place = l2.getBoundingClientRect().width;
    var large = Math.max.apply(null, [].map.call(l2.children, function (l) { return l.getBoundingClientRect().width; }));
    if (large > place) l2.style.setProperty('--fit', (place / large).toFixed(3));
  };
  if (l2) {
    ajuster();
    if (document.fonts) document.fonts.ready.then(ajuster);
    window.addEventListener('resize', ajuster);
  }

  /* ---------- 1. Horoscope du jour ---------- */
  // À chaque scan, un horoscope tiré au sort parmi ceux de la page, mais jamais
  // celui de la fois précédente : le dernier tiré est mémorisé dans le navigateur.
  var horo = document.getElementById('horoscope');

  if (horo && typeof horo.showModal === 'function') {
    var KEY = 'kewos-horoscope-precedent';
    var readings = horo.querySelectorAll('[data-horoscope]');

    var last = -1;
    try { last = parseInt(window.localStorage.getItem(KEY), 10); } catch (e) {}

    var choices = [];
    for (var i = 0; i < readings.length; i++) {
      if (i !== last) choices.push(i);
    }
    var pick = choices[Math.floor(Math.random() * choices.length)];
    readings[pick].hidden = false;
    try { window.localStorage.setItem(KEY, String(pick)); } catch (e) {}

    var dateEl = document.getElementById('horoDate');
    if (dateEl) {
      dateEl.textContent = 'Horoscope du ' + new Date().toLocaleDateString('fr-FR', {
        weekday: 'long', day: 'numeric', month: 'long'
      });
    }

    // La carte se retourne : demi-tour, on change de face, puis retour.
    var card = document.getElementById('horoCard');
    var back = horo.querySelector('.horo-back');
    var front = horo.querySelector('.horo-front');

    var showFront = function () {
      back.hidden = true;
      front.hidden = false;
      front.querySelector('.horo-title').focus();
    };

    document.getElementById('horoReveal').addEventListener('click', function () {
      if (motionOff) { showFront(); return; }
      card.classList.add('is-turning');
      window.setTimeout(function () {
        showFront();
        card.classList.remove('is-turning');
      }, 280);
    });

    horo.querySelectorAll('[data-horo-close]').forEach(function (btn) {
      btn.addEventListener('click', function () { horo.close(); });
    });
    // Un clic sur le fond assombri ferme aussi
    horo.addEventListener('click', function (e) {
      if (e.target === horo) horo.close();
    });

    var openBtn = document.getElementById('horoOpen');
    if (openBtn) {
      openBtn.hidden = false;
      openBtn.addEventListener('click', function () { horo.showModal(); });
    }

    // Laisse l'affiche apparaître avant d'ouvrir la carte
    window.setTimeout(function () {
      if (!horo.open) horo.showModal();
    }, motionOff ? 0 : 700);
  }

  /* ---------- 2. Barre de réservation ---------- */
  // Elle apparaît une fois les boutons du hero sortis de l'écran, et
  // s'efface dès que la convocation, le dernier appel ou le pied de page
  // est visible, pour ne jamais doubler un bouton déjà à l'écran.
  var bar = document.getElementById('sbBar');

  if (bar && 'IntersectionObserver' in window) {
    var watched = Array.prototype.slice.call(
      document.querySelectorAll('#sbHeroActions, .convoc, #reserver, .site-footer')
    );
    var inView = watched.map(function () { return true; });

    var update = function () {
      var on = inView.indexOf(true) === -1;
      bar.classList.toggle('is-on', on);
      bar.inert = !on;
    };

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        inView[watched.indexOf(entry.target)] = entry.isIntersecting;
      });
      update();
    });

    watched.forEach(function (el) { observer.observe(el); });
  }
})();
