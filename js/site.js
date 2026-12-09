import { charger, Vue3D } from './vue3d.js'
import { FR, TEXTES } from './langues.js'

const $ = s => document.querySelector(s)
const $$ = s => [...document.querySelectorAll(s)]
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches
const racine = document.documentElement
const vues = []                                   // vues 3D, pour le thème
const surLangue = []                              // textes de la démo à refaire quand la langue change

// ------------------------------------------------------------------ langue : anglais par défaut (dans le HTML), français dans langues.js
let langue = racine.lang === 'fr' ? 'fr' : 'en'
const T = () => TEXTES[langue]
const memoire = (cle, val) => { try { localStorage.setItem('vidle-site:' + cle, val) } catch {} }
function appliquerLangue () {
  racine.lang = langue
  const fr = langue === 'fr'
  for (const el of $$('[data-i18n]')) {
    if (el.dataset.en === undefined) el.dataset.en = el instanceof SVGElement ? el.textContent : el.innerHTML
    const v = fr ? (FR[el.dataset.i18n] ?? el.dataset.en) : el.dataset.en
    if (el instanceof SVGElement) el.textContent = v; else el.innerHTML = v
  }
  for (const [attr, nom, cle] of [['aria-label', 'i18nAria', 'enAria'], ['alt', 'i18nAlt', 'enAlt']]) {
    for (const el of $$(`[data-${nom === 'i18nAria' ? 'i18n-aria' : 'i18n-alt'}]`)) {
      if (el.dataset[cle] === undefined) el.dataset[cle] = el.getAttribute(attr) || ''
      el.setAttribute(attr, fr ? (FR[el.dataset[nom]] ?? el.dataset[cle]) : el.dataset[cle])
    }
  }
  document.title = T().titre
  $('meta[name=description]').setAttribute('content', T().description)
  const b = $('#btn-langue')
  b.querySelector('span').textContent = fr ? 'EN' : 'FR'
  b.setAttribute('aria-label', T().langue); b.title = T().langue
  majBoutonTheme()
  surLangue.forEach(f => f())
}
$('#btn-langue').addEventListener('click', () => { langue = langue === 'fr' ? 'en' : 'fr'; memoire('langue', langue); appliquerLangue() })

// ------------------------------------------------------------------ mode jour / nuit (nuit par défaut, comme l'identité de Vidle)
const jour = () => racine.dataset.theme === 'jour'
function appliquerTheme () {
  $('meta[name=theme-color]').setAttribute('content', jour() ? '#f6f4f1' : '#0b0b0c')
  const img = $('#capture'); img.src = jour() ? img.dataset.jour : img.dataset.nuit
  vues.forEach(v => v.theme(jour()))
  majBoutonTheme()
}
function majBoutonTheme () {
  const b = $('#btn-theme'), t = jour() ? T().nuit : T().jour
  b.setAttribute('aria-label', t); b.title = t
}
$('#btn-theme').addEventListener('click', () => {
  racine.classList.add('bascule')                 // transition douce des couleurs, seulement pendant le changement
  racine.dataset.theme = jour() ? 'nuit' : 'jour'; memoire('theme', racine.dataset.theme)
  appliquerTheme()
  setTimeout(() => racine.classList.remove('bascule'), 450)
})
appliquerLangue(); appliquerTheme()

// ------------------------------------------------------------------ apparitions au défilement
const obs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vu'); obs.unobserve(e.target) } }), { threshold: 0.18 })
$$('.revele').forEach(el => obs.observe(el))

// ------------------------------------------------------------------ scénario : les lignes « @ » du programme de Tiky
// (comme outils/scenario_demo.sh, imite ce que la simulation Wokwi envoie sur le port série)
function * scenario () {
  const ailes = function * (a, b) { const p = b > a ? 5 : -5; for (let x = a + p; p > 0 ? x <= b : x >= b; x += p) yield [0.075, { aile_G: x, aile_D: x }] }
  while (true) {
    yield [3, { roue_G: 0, roue_D: 0, aile_G: 10, aile_D: 10, humeur: 'NORMAL', mode: 'REPOS' }]
    yield [3.2, { roue_G: 25, roue_D: 25, humeur: 'NORMAL', mode: 'PROMENADE' }]
    yield [1, { roue_G: -25, roue_D: -25, humeur: 'SURPRIS', mode: 'PROMENADE' }]
    yield [1.2, { roue_G: 25, roue_D: -25, humeur: 'SURPRIS', mode: 'PROMENADE' }]
    yield [2.4, { roue_G: 25, roue_D: 25, humeur: 'NORMAL', mode: 'PROMENADE' }]
    yield [3.6, { roue_G: 35, roue_D: 15, humeur: 'CONTENT', mode: 'PROMENADE' }]
    yield [0.2, { roue_G: 0, roue_D: 0, humeur: 'CONTENT', mode: 'CHANT' }]
    yield * ailes(10, 80)
    yield [2.6, {}]
    yield [0.2, { humeur: 'AMOUREUX', mode: 'REPOS' }]
    yield * ailes(80, 10)
    yield [2.6, {}]
    yield [4, { humeur: 'ENDORMI', mode: 'DODO' }]
  }
}
class Lecteur {                                   // joue un scénario, ligne par ligne, avec pause
  constructor (surLigne) { this.it = scenario(); this.reste = 0; this.enPause = false; this.surLigne = surLigne }
  avancer (dt) {
    if (this.enPause) return
    this.reste -= dt
    while (this.reste <= 0) {
      const [d, v] = this.it.next().value
      if (Object.keys(v).length) this.surLigne(v)
      this.reste += d
    }
  }
}
const ligne = v => '@ ' + Object.entries(v).map(([k, x]) => `${k}=${x}`).join(' ')

// ------------------------------------------------------------------ 3D
let heros = null, demo = null
charger('tiky').then(d => {
  document.body.classList.add('modele-pret')
  // héros : Tiky tourne doucement et vit sa vie (sans rouler)
  heros = new Vue3D($('#heros-3d'), d, { tourner: !calme, deplacer: false, azimut: 0.55, elevation: 0.2, distance: 430, zoom: false, jour: jour() })
  vues.push(heros)
  const lh = new Lecteur(v => { const { roue_G, roue_D, ...reste } = v; heros.regler(reste); $('#heros-ligne').textContent = ligne(v) })
  // démo : démarre quand elle approche de l'écran
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !demo) { lancerDemo(d); io.disconnect() } }, { rootMargin: '400px' })
  io.observe($('#demo-3d'))
  let t0 = performance.now()
  const boucle = t => { requestAnimationFrame(boucle); const dt = Math.min(0.1, (t - t0) / 1000); t0 = t; if (!calme) lh.avancer(dt); if (demo) demo.tick(dt) }
  requestAnimationFrame(boucle)
}).catch(e => { $('#heros-3d').replaceWith(Object.assign(document.createElement('p'), { className: 'erreur-3d', textContent: T().erreur3d + e.message })) })

function lancerDemo (d) {
  const vue = new Vue3D($('#demo-3d'), d, { azimut: 0.62, elevation: 0.3, distance: 500, jour: jour() })
  vues.push(vue)
  const info = d.info
  const term = $('#terminal-lignes')
  let mode = 'simuler'
  const lecteur = new Lecteur(v => {
    vue.regler(v)
    const li = document.createElement('li'); li.textContent = ligne(v)
    term.append(li); while (term.children.length > 60) term.firstChild.remove()
    term.parentElement.scrollTop = term.parentElement.scrollHeight
    majCurseurs()
  })

  // onglets
  $$('.onglet').forEach(b => b.addEventListener('click', () => choisir(b.dataset.mode)))
  function choisir (m) {
    mode = m
    $$('.onglet').forEach(b => b.setAttribute('aria-selected', b.dataset.mode === m))
    $$('.volet').forEach(v => { v.hidden = v.dataset.mode !== m })
    vue.eclateCible = m === 'eclater' ? Number($('#eclate').value) / 100 : 0
    if (m !== 'monter') vue.montrerEtape(info.etapes.length - 1)
    else majEtape()
    if (m !== 'simuler') { lecteur.enPause = true; vue.regler({ roue_G: 0, roue_D: 0 }) } else majPause(false)
    if (m === 'animer' || m === 'eclater' || m === 'monter') vue.replacer()
  }

  // monter
  let etape = info.etapes.length - 1, auto = null
  const majEtape = () => {
    vue.montrerEtape(etape)
    $('#etape-titre').textContent = (T().etapes || info.etapes)[etape] || info.etapes[etape]
    $('#etape-num').textContent = T().etape(etape + 1, info.etapes.length)
    $('#etape-barre').style.width = ((etape + 1) / info.etapes.length * 100) + '%'
  }
  $('#etape-prec').addEventListener('click', () => { arreterAuto(); etape = Math.max(0, etape - 1); majEtape() })
  $('#etape-suiv').addEventListener('click', () => { arreterAuto(); etape = Math.min(info.etapes.length - 1, etape + 1); majEtape() })
  const arreterAuto = () => { clearInterval(auto); auto = null; $('#etape-auto').textContent = T().auto }
  $('#etape-auto').addEventListener('click', () => {
    if (auto) return arreterAuto()
    etape = 0; vue.montrerEtape(-1); majEtape(); $('#etape-auto').textContent = T().arreter
    auto = setInterval(() => { if (etape >= info.etapes.length - 1) return arreterAuto(); etape++; majEtape() }, 1300)
  })

  // éclater
  $('#eclate').addEventListener('input', e => { vue.eclateCible = e.target.value / 100; remplir(e.target); e.target.nextElementSibling.textContent = e.target.value + ' %' })
  $('#eclate').nextElementSibling.textContent = $('#eclate').value + ' %'

  // animer
  const curseurs = $$('#volet-animer input[type=range]')
  curseurs.forEach(c => c.addEventListener('input', () => { vue.regler({ [c.name]: Number(c.value) }); remplir(c); c.nextElementSibling.textContent = c.value }))
  $$('.humeur').forEach(b => b.addEventListener('click', () => { vue.regler({ humeur: b.dataset.h }); majCurseurs() }))
  function majCurseurs () {
    for (const c of curseurs) { c.value = vue.signaux[c.name]; remplir(c); c.nextElementSibling.textContent = Math.round(c.value) }
    $$('.humeur').forEach(b => b.setAttribute('aria-pressed', b.dataset.h === vue.signaux.humeur))
  }

  // simuler
  const majPause = p => {
    lecteur.enPause = p
    $('#sim-pause').setAttribute('aria-pressed', p)
    $('#sim-pause').querySelector('span').textContent = p ? T().reprendre : T().pause
    $('#sim-etat').textContent = p ? T().enPause : T().direct
    $('#sim-etat').classList.toggle('pause', p)
  }
  $('#sim-pause').addEventListener('click', () => majPause(!lecteur.enPause))

  $$('input[type=range]').forEach(remplir)
  choisir('simuler')
  surLangue.push(() => { majEtape(); majPause(lecteur.enPause); $('#etape-auto').textContent = auto ? T().arreter : T().auto })
  if (mode !== 'monter') vue.montrerEtape(info.etapes.length - 1)
  demo = { tick: dt => { if (mode === 'simuler' && !calme) lecteur.avancer(dt) } }
}
function remplir (r) { r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%') }

// ------------------------------------------------------------------ visite de l'interface : points numérotés
$$('.point').forEach(p => {
  const montrer = () => { $$('.point, .legende li').forEach(x => x.classList.remove('actif')); p.classList.add('actif'); $(`.legende li[data-n="${p.dataset.n}"]`)?.classList.add('actif') }
  p.addEventListener('mouseenter', montrer); p.addEventListener('focus', montrer); p.addEventListener('click', montrer)
})
$$('.legende li').forEach(li => li.addEventListener('mouseenter', () => $(`.point[data-n="${li.dataset.n}"]`)?.dispatchEvent(new Event('mouseenter'))))

// ------------------------------------------------------------------ copier les commandes
$$('.copier').forEach(b => b.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(b.parentElement.querySelector('code').innerText.trim()); b.textContent = T().copie; setTimeout(() => { b.textContent = langue === 'fr' ? FR.copier : b.dataset.en }, 1400) } catch {}
}))

// ------------------------------------------------------------------ en-tête : ombre au défilement
addEventListener('scroll', () => document.body.classList.toggle('defile', scrollY > 8), { passive: true })
