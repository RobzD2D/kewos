// Génère les variantes WebP responsives de images/ à partir des photos brutes de « Assets site/ »
// (hors dépôt). Les fichiers produits sont commités : Netlify n'a aucune étape de build.
// Lancement : cd scripts && npm install && node optim-images.js
const assert = require('assert');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const LADDER = [480, 800, 1200];

// [nom de sortie, photo brute dans « Assets site/ », largeur maxi]
// Largeur maxi = celle servie avant l'optimisation : aucune variante n'est plus grande qu'avant.
const IMAGES = [
  ['stand-up', 'stand-up.webp', 1132], // ancienne images/stand-up.webp : stand-up.jpg n'a pas le même cadrage
  ['acting', 'acting.jpg', 1100],
  ['scene', 'hero-section.JPG', 1600],
  ['affiche', 'affiche employé modèle (1).webp', 1400],
  ['portrait', 'parcours.jpg', 1100],
  ['contact', 'contact.jpg', 1080],
  ['scenes-de-menages', 'scenes-de-menages.webp', 848], // image tirée de la vidéo
  ['horoscope-dos', 'horoscope-fond.png', 900],
];

(async () => {
  for (const [name, src, max] of IMAGES) {
    for (const w of LADDER.filter((w) => w < max).concat(max)) {
      const info = await sharp(path.join(ROOT, 'Assets site', src))
        .rotate()
        .resize({ width: w, withoutEnlargement: true })
        .webp({ quality: 72, effort: 6 })
        .toFile(path.join(ROOT, 'images', `${name}-${w}.webp`));
      assert.strictEqual(info.width, w, `${src} est plus étroite que ${w} px`);
      console.log(`${name}-${w}.webp  ${info.width}×${info.height}  ${(info.size / 1024).toFixed(1)} Ko`);
    }
  }
})();
