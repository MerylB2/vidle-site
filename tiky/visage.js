// Visage de la coccinelle pour l'écran 3D de Vidle.
// Copie du dessin de firmware/demo_coccinelle (dessinerVisage, animerYeux) : même écran 320 x 240,
// mêmes couleurs, mêmes humeurs. Le signal « humeur » vient de la simulation ou du vrai robot.
// Si tu changes le visage dans le programme, change-le aussi ici.

const NOIR = '#000000', BLANC = '#ffffff', ROSE = '#ff6f91', ROUGE = '#e0182d', BLEU_NUIT = '#203060'
const OEIL_Y = 105, OEIL_G_X = 95, OEIL_D_X = 225, OEIL_RX = 48, OEIL_RY = 58

let regardX = 0, regardY = 0, cibleX = 0, cibleY = 0, paupiere = 0, sensClignement = 0
let prochainRegard = 0, prochainClignement = 0, dernier = 0
const hasard = (a, b) => a + Math.random() * (b - a)

function ellipse (c, x, y, rx, ry, couleur) {
  c.fillStyle = couleur; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI); c.fill()
}
function disque (c, x, y, r, couleur) { ellipse(c, x, y, r, r, couleur) }
// arc plein entre les rayons r0 et r1, angles en degrés comme LovyanGFX (0 = droite, sens horaire)
function arc (c, x, y, r0, r1, a0, a1, couleur) {
  const d = Math.PI / 180
  c.fillStyle = couleur; c.beginPath()
  c.arc(x, y, r1, a0 * d, a1 * d); c.arc(x, y, r0, a1 * d, a0 * d, true); c.closePath(); c.fill()
}
function coeur (c, cx, cy, r, couleur) {
  disque(c, cx - r / 2, cy - r / 4, r / 2 + 2, couleur)
  disque(c, cx + r / 2, cy - r / 4, r / 2 + 2, couleur)
  c.beginPath(); c.moveTo(cx - r - 1, cy - r / 6); c.lineTo(cx + r + 1, cy - r / 6); c.lineTo(cx, cy + r); c.fill()
}
function oeilOuvert (c, cx, cy, taille) {
  ellipse(c, cx, cy, OEIL_RX * taille, OEIL_RY * taille, BLANC)
  const px = cx + regardX * 18, py = cy + regardY * 22
  ellipse(c, px, py, 26, 32, NOIR)
  disque(c, px + 9, py - 12, 9, BLANC)
  disque(c, px - 8, py + 10, 4, BLANC)
  if (paupiere > 0) {
    c.fillStyle = NOIR
    c.fillRect(cx - OEIL_RX - 4, cy - OEIL_RY * taille - 2, OEIL_RX * 2 + 8, paupiere * (OEIL_RY * 2 * taille + 4))
  }
}

function animerYeux (t) {
  if (t > prochainRegard) {
    cibleX = hasard(-1, 1); cibleY = hasard(-0.6, 0.6)
    prochainRegard = t + hasard(800, 2500)
  }
  regardX += (cibleX - regardX) * 0.25
  regardY += (cibleY - regardY) * 0.25
  if (sensClignement === 0 && t > prochainClignement) sensClignement = 1
  if (sensClignement !== 0) {
    paupiere += sensClignement * 0.34
    if (paupiere >= 1) { paupiere = 1; sensClignement = -1 }
    if (paupiere <= 0) { paupiere = 0; sensClignement = 0; prochainClignement = t + hasard(2000, 5000) }
  }
}

export function dessiner (c, l, h, signaux, t) {
  if (t - dernier < 33) return          // ~30 images/s, comme le robot
  dernier = t
  animerYeux(t)
  const humeur = signaux.humeur || 'NORMAL'
  c.fillStyle = humeur === 'ENDORMI' ? BLEU_NUIT : NOIR
  c.fillRect(0, 0, l, h)
  const joue = humeur === 'AMOUREUX' ? ROUGE : ROSE
  ellipse(c, 45, 190, 22, 12, joue)
  ellipse(c, 275, 190, 22, 12, joue)
  if (humeur === 'SURPRIS') {
    oeilOuvert(c, OEIL_G_X, OEIL_Y, 1.1); oeilOuvert(c, OEIL_D_X, OEIL_Y, 1.1)
    ellipse(c, 160, 200, 16, 20, ROUGE)
  } else if (humeur === 'CONTENT') {
    arc(c, OEIL_G_X, OEIL_Y + 25, 36, 44, 200, 340, BLANC)
    arc(c, OEIL_D_X, OEIL_Y + 25, 36, 44, 200, 340, BLANC)
    arc(c, 160, 175, 30, 40, 0, 180, ROSE)
  } else if (humeur === 'AMOUREUX') {
    const r = 38 + 4 * Math.sin(t / 150)
    coeur(c, OEIL_G_X, OEIL_Y, r, ROUGE); coeur(c, OEIL_D_X, OEIL_Y, r, ROUGE)
    arc(c, 160, 180, 26, 33, 20, 160, ROSE)
  } else if (humeur === 'ENDORMI') {
    arc(c, OEIL_G_X, OEIL_Y - 10, 36, 44, 20, 160, BLANC)
    arc(c, OEIL_D_X, OEIL_Y - 10, 36, 44, 20, 160, BLANC)
    arc(c, 160, 190, 14, 18, 20, 160, ROSE)
    const z = Math.floor(t / 400) % 3
    c.fillStyle = BLANC; c.font = `bold ${(2 + z) * 8}px sans-serif`
    c.fillText('z', 270 + z * 12, 40 - z * 12 + (2 + z) * 8)
  } else {
    oeilOuvert(c, OEIL_G_X, OEIL_Y, 1); oeilOuvert(c, OEIL_D_X, OEIL_Y, 1)
    arc(c, 160, 180, 26, 33, 20, 160, ROSE)
  }
}
