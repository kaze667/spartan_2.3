// Génère une paire de clés VAPID pour les rappels push.
// Le chiffrement intégré du terminal Bolt ne gère pas cette courbe, d'où la
// bibliothèque @noble/curves (100 % JavaScript, installée sans toucher à
// package.json). Lance :  node cles-vapid.mjs   puis supprime ce fichier.
import { p256 } from '@noble/curves/p256';
const b64url = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const prive = p256.utils.randomPrivateKey();
const pub = b64url(p256.getPublicKey(prive, false));
const priv = b64url(prive);
if (process.argv[2] === 'test') {
  console.log('TEST OK', pub.length, priv.length);
} else {
  console.log('');
  console.log('Public Key :');
  console.log(pub);
  console.log('');
  console.log('Private Key :');
  console.log(priv);
  console.log('');
}
