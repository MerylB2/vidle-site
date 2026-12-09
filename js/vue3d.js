// Vue 3D du site vitrine : charge un projet empaqueté (site/outils/empaqueter.py) et l'anime
// comme Vidle le fait : étapes de montage, vue éclatée, articulations, écran dessiné par script,
// déplacement sur le sol à partir de la vitesse des 2 roues.
import * as THREE from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

const FOND = 0x0b0b0c
let partage = null                       // géométries et matériaux, partagés entre les vues

export async function charger (dossier) {
  if (partage) return partage
  const [info, buf] = await Promise.all([
    fetch(`${dossier}/modele.json`).then(r => r.json()),
    fetch(`${dossier}/modele.bin`).then(r => r.arrayBuffer())
  ])
  const geometries = info.pieces.map(p => {
    const q = new Int16Array(buf, p.sommets[0], p.sommets[1] * 3)
    const pos = new Float32Array(q.length)
    for (let i = 0; i < q.length; i++) pos[i] = q[i] / 100
    const idx = p.index[2] === 4 ? new Uint32Array(buf, p.index[0], p.index[1]) : new Uint16Array(buf, p.index[0], p.index[1])
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    return toCreasedNormals(g, Math.PI / 6)            // arêtes vives nettes, surfaces courbes lisses
  })
  const materiaux = info.pieces.map(p => new THREE.MeshStandardMaterial({
    color: new THREE.Color(p.couleur), roughness: p.achetee ? 0.55 : 0.72, metalness: p.achetee ? 0.15 : 0.02
  }))
  let visage = null
  if (info.ecrans[0]) visage = await import(`../${dossier}/visage.js`)
  partage = { info, geometries, materiaux, visage }
  return partage
}

const v3 = a => new THREE.Vector3(a[0], a[1], a[2])

export class Vue3D {
  constructor (canvas, donnees, options = {}) {
    this.canvas = canvas
    this.o = { tourner: false, deplacer: true, ...options }
    const { info } = donnees
    this.info = info
    this.signaux = Object.fromEntries(info.signaux.map(s => [s.nom, s.defaut ?? 0]))
    this.eclate = 0; this.eclateCible = 0
    this.etape = info.etapes.length - 1
    this.pose = { x: 0, y: 0, a: 0 }
    this.actif = true

    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    r.setPixelRatio(Math.min(devicePixelRatio, 2))
    r.outputColorSpace = THREE.SRGBColorSpace
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05

    const s = this.scene = new THREE.Scene()
    s.background = new THREE.Color(FOND)
    s.fog = new THREE.Fog(FOND, 520, 1300)
    s.add(new THREE.HemisphereLight(0xfff1e6, 0x0d0c0b, 1.1))
    const cle = new THREE.DirectionalLight(0xffffff, 2.1); cle.position.set(260, 420, 200); s.add(cle)
    const contre = new THREE.DirectionalLight(0xff9b52, 1.4); contre.position.set(-320, 140, -260); s.add(contre)
    const rasant = new THREE.DirectionalLight(0xff8a3d, 0.7); rasant.position.set(0, 40, 400); s.add(rasant)

    this.cle = cle; this.contre = contre
    this.hemi = s.children.find(o => o.isHemisphereLight)
    this.ombre = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }))
    this.ombre.rotation.x = -Math.PI / 2; this.ombre.position.y = 0.4; this.ombre.scale.set(330, 330, 1)
    s.add(this.ombre)
    this.theme(!!options.jour)

    // repère du projet (Z vers le haut) -> three (Y vers le haut)
    this.racine = new THREE.Group(); this.racine.rotation.x = -Math.PI / 2; s.add(this.racine)
    this.mobile = new THREE.Group(); this.racine.add(this.mobile)

    this.pieces = info.pieces.map((p, i) => {
      const base = new THREE.Group(); base.position.copy(v3(p.position))
      const mesh = new THREE.Mesh(donnees.geometries[i], donnees.materiaux[i])
      let pivot = null
      if (p.articulation) {
        const c = v3(p.articulation.centre).sub(v3(p.position))
        pivot = new THREE.Group(); pivot.position.copy(c); mesh.position.copy(c).negate()
        pivot.add(mesh); base.add(pivot)
      } else base.add(mesh)
      this.mobile.add(base)
      return { p, base, pivot, mesh, axe: p.articulation ? v3(p.articulation.axe).normalize() : null, angle: 0, apparition: 1 }
    })

    // écran animé : un plan devant la pièce « ecran », dessiné par le script du projet
    const ec = info.ecrans[0]
    if (ec && donnees.visage) {
      this.dessiner = donnees.visage.dessiner
      const cv = document.createElement('canvas'); cv.width = ec.pixels[0]; cv.height = ec.pixels[1]
      this.ctx = cv.getContext('2d')
      this.texture = new THREE.CanvasTexture(cv); this.texture.colorSpace = THREE.SRGBColorSpace
      const plan = new THREE.Mesh(new THREE.PlaneGeometry(ec.largeur, ec.hauteur),
        new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }))
      const n = v3(ec.normale).normalize(), h = v3(ec.haut).normalize(), x = new THREE.Vector3().crossVectors(h, n)
      plan.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, h, n))
      const porteur = this.pieces.find(e => e.p.id === ec.piece) || this.pieces[0]
      plan.position.copy(v3(ec.centre).sub(v3(porteur.p.position)).addScaledVector(n, 0.35))
      porteur.base.add(plan)
      this.ecran = { plan, porteur }
    }

    // caméra
    this.camera = new THREE.PerspectiveCamera(32, 1, 5, 4000)
    this.cible = new THREE.Vector3(10, 62, 0)
    this.orbite = { az: options.azimut ?? 0.72, el: options.elevation ?? 0.32, d: options.distance ?? 470 }
    this.orbiteCible = { ...this.orbite }
    this.brancherSouris()
    this.redimensionner()
    new ResizeObserver(() => this.redimensionner()).observe(canvas)
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting }, { rootMargin: '120px' }).observe(canvas)
    this.visible = true
    this.dernier = performance.now()
    const boucle = t => { requestAnimationFrame(boucle); if (this.visible && this.actif) this.image(t) }
    requestAnimationFrame(boucle)
  }

  redimensionner () {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix()
  }

  brancherSouris () {
    const c = this.canvas
    let glisse = null
    c.addEventListener('pointerdown', e => { glisse = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); this.touche = true })
    c.addEventListener('pointermove', e => {
      if (!glisse) return
      this.orbiteCible.az -= (e.clientX - glisse.x) * 0.006
      this.orbiteCible.el = Math.min(1.35, Math.max(0.02, this.orbiteCible.el + (e.clientY - glisse.y) * 0.005))
      glisse = { x: e.clientX, y: e.clientY }
    })
    const fin = () => { glisse = null }
    c.addEventListener('pointerup', fin); c.addEventListener('pointercancel', fin)
    if (this.o.zoom !== false) {
      c.addEventListener('wheel', e => {
        if (!e.ctrlKey && !this.o.zoomLibre) return            // la molette fait défiler la page, Ctrl+molette zoome
        e.preventDefault()
        this.orbiteCible.d = Math.min(900, Math.max(220, this.orbiteCible.d * (1 + Math.sign(e.deltaY) * 0.08)))
      }, { passive: false })
    }
  }

  theme (jour) {                              // jour : fond clair, grille grise ; nuit : noir, lueur orange
    const fond = jour ? 0xf1efec : FOND
    this.scene.background.set(fond); this.scene.fog.color.set(fond)
    if (this.grille) { this.scene.remove(this.grille); this.grille.geometry.dispose(); this.grille.material.dispose() }
    this.grille = new THREE.GridHelper(2400, 96, jour ? 0xcfcac4 : 0x2c2622, jour ? 0xe2dfdb : 0x1a1817)
    this.grille.material.transparent = true; this.grille.material.opacity = 0.9
    this.scene.add(this.grille)
    this.ombre.material.map = halo(jour); this.ombre.material.needsUpdate = true
    this.contre.intensity = jour ? 0.8 : 1.4
    this.hemi.intensity = jour ? 1.5 : 1.1
    this.renderer.toneMappingExposure = jour ? 0.95 : 1.05
  }

  regler (signaux) { Object.assign(this.signaux, signaux) }
  montrerEtape (n) {
    n = Math.max(0, Math.min(this.info.etapes.length - 1, n))
    for (const e of this.pieces) if (e.p.etape === n && n > this.etape) e.apparition = 0
    this.etape = n
  }
  replacer () { this.pose = { x: 0, y: 0, a: 0 } }

  image (t) {
    const dt = Math.min(0.05, (t - this.dernier) / 1000); this.dernier = t
    const s = this.signaux
    // éclaté, apparition des pièces de l'étape
    this.eclate += (this.eclateCible - this.eclate) * Math.min(1, dt * 5)
    for (const e of this.pieces) {
      const visible = e.p.etape <= this.etape
      e.base.visible = visible
      if (!visible) continue
      if (e.apparition < 1) e.apparition = Math.min(1, e.apparition + dt * 1.6)
      const k = this.eclate + (1 - easeOut(e.apparition)) * 1.4
      e.base.position.set(e.p.position[0] + e.p.eclate[0] * k, e.p.position[1] + e.p.eclate[1] * k, e.p.position[2] + e.p.eclate[2] * k)
      // articulations
      const a = e.p.articulation
      if (a && e.pivot) {
        const v = Number(s[a.signal] ?? 0)
        if (a.mode === 'vitesse') e.angle += (v - (a.zero || 0)) * a.facteur * dt * Math.PI / 180
        else e.angle += (((v - (a.zero || 0)) * a.facteur * Math.PI / 180) - e.angle) * Math.min(1, dt * 14)
        e.pivot.quaternion.setFromAxisAngle(e.axe, e.angle)
      }
    }
    // déplacement différentiel sur le sol
    const m = this.info.mouvement
    if (m && this.o.deplacer && this.eclate < 0.02) {
      const k = m.facteur * Math.PI / 180 * m.rayon_roue
      const vg = Number(s[m.gauche] || 0) * k, vd = Number(s[m.droite] || 0) * k
      const v = (vg + vd) / 2, w = (vd - vg) / m.voie
      this.pose.a += w * dt
      this.pose.x += Math.cos(this.pose.a) * v * dt; this.pose.y += Math.sin(this.pose.a) * v * dt
      const d = Math.hypot(this.pose.x, this.pose.y)
      if (d > 420) { this.pose.x *= 420 / d; this.pose.y *= 420 / d }
    }
    this.mobile.position.set(this.pose.x, this.pose.y, 0)
    this.mobile.rotation.z = this.pose.a
    this.ombre.position.x = this.pose.x; this.ombre.position.z = -this.pose.y
    // écran
    if (this.ecran) {
      this.ecran.plan.visible = this.ecran.porteur.base.visible
      if (this.ecran.plan.visible && t - (this.dernierEcran || 0) > 33) {
        this.dernierEcran = t
        this.dessiner(this.ctx, this.ctx.canvas.width, this.ctx.canvas.height, s, t)
        this.texture.needsUpdate = true
      }
    }
    // caméra : orbite douce, suit le robot
    if (this.o.tourner && !this.touche) this.orbiteCible.az += dt * 0.16
    for (const k of ['az', 'el', 'd']) this.orbite[k] += (this.orbiteCible[k] - this.orbite[k]) * Math.min(1, dt * 6)
    const cx = this.pose.x + 10, cz = -this.pose.y
    this.cible.x += (cx - this.cible.x) * Math.min(1, dt * 2.5); this.cible.z += (cz - this.cible.z) * Math.min(1, dt * 2.5)
    const { az, el, d } = this.orbite
    this.camera.position.set(this.cible.x + d * Math.cos(el) * Math.cos(az), this.cible.y + d * Math.sin(el), this.cible.z + d * Math.cos(el) * Math.sin(az))
    this.camera.lookAt(this.cible)
    this.renderer.render(this.scene, this.camera)
  }
}

function easeOut (x) { return 1 - Math.pow(1 - x, 3) }

function halo (jour) {                     // ombre douce + lueur orange sous le robot
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  r.addColorStop(0, jour ? 'rgba(40,30,20,.35)' : 'rgba(0,0,0,.75)'); r.addColorStop(0.35, jour ? 'rgba(40,30,20,.16)' : 'rgba(10,4,0,.45)')
  r.addColorStop(0.55, 'rgba(242,98,26,.10)'); r.addColorStop(1, 'rgba(242,98,26,0)')
  g.fillStyle = r; g.fillRect(0, 0, 256, 256)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}
