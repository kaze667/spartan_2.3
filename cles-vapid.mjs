// Génère une paire de clés VAPID pour les rappels push.
// Lance : node cles-vapid.mjs   puis supprime ce fichier.
import { webcrypto } from 'node:crypto';
const garde = setInterval(() => {}, 1000); // garde node en vie le temps du calcul
const subtle = (globalThis.crypto && globalThis.crypto.subtle) || webcrypto.subtle;
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
try {
  console.log('Calcul en cours...');
  const k = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = b64url(await subtle.exportKey('raw', k.publicKey));
  const priv = (await subtle.exportKey('jwk', k.privateKey)).d;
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
} catch (e) {
  console.log('ERREUR', e && e.message);
} finally {
  clearInterval(garde);
}
