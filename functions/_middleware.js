// Cloudflare Pages Function — runs on every request (static files included)
// before anything is served, since this file sits directly at functions/_middleware.js.
//
// Gate: shows a password form until the correct shared password is entered,
// then sets a long-lived signed cookie so the person isn't asked again.
// The real password never leaves the server and is never stored in the
// cookie itself — only a hash of it is, so the cookie can't be reverse
// engineered into the password.
//
// Setup: add an environment variable named SITE_PASSWORD in the Cloudflare
// Pages dashboard (Settings > Environment variables). Nothing to edit here.

const COOKIE_NAME = 'site_auth';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 jours

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function getCookie(request, name) {
  const cookieHeader = request.headers.get('Cookie') || '';
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? match[1] : null;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function loginPage(hasError, redirectTo) {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Accès privé</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: system-ui, -apple-system, sans-serif;
      background: #08080f;
      color: #f0f2fa;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      padding: 16px;
    }
    form {
      background: rgba(255,255,255,0.03);
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 16px;
      padding: 32px;
      width: 100%;
      max-width: 360px;
    }
    h1 { font-size: 20px; margin: 0 0 16px; }
    input {
      width: 100%;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.14);
      background: rgba(255,255,255,0.04);
      color: #f0f2fa;
      font-size: 15px;
      margin-bottom: 12px;
    }
    input:focus { outline: 2px solid #00c8ff; outline-offset: 1px; }
    button {
      width: 100%;
      padding: 10px 12px;
      border-radius: 8px;
      border: none;
      background: #00c8ff;
      color: #08080f;
      font-weight: 700;
      font-size: 15px;
      cursor: pointer;
    }
    p.error { color: #ff8080; font-size: 13px; margin: -4px 0 12px; }
  </style>
</head>
<body>
  <form method="POST">
    <h1>🔒 Accès privé</h1>
    ${hasError ? '<p class="error">Mot de passe incorrect.</p>' : ''}
    <input type="password" name="password" placeholder="Mot de passe" autofocus required />
    <input type="hidden" name="redirect" value="${escapeHtml(redirectTo)}" />
    <button type="submit">Entrer</button>
  </form>
</body>
</html>`;
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);

  // Si la variable d'environnement n'est pas configurée, on laisse passer
  // plutôt que de bloquer tout le monde (y compris toi) par erreur de config.
  if (!env.SITE_PASSWORD) {
    return next();
  }

  // Salted (not the bare password hash): a leaked cookie can't be looked up
  // in a precomputed table to recover the password. Changing this salt logs
  // everyone out once, which is harmless.
  const expectedToken = await sha256Hex(`spartan-site-gate:v2:${env.SITE_PASSWORD}`);
  const cookieToken = getCookie(request, COOKIE_NAME);

  if (cookieToken === expectedToken) {
    return next();
  }

  if (request.method === 'POST') {
    const formData = await request.formData();
    const password = formData.get('password');
    const requested = (formData.get('redirect') || '/').toString();
    // Only same-site paths: "/programme" yes, "//evil.com" or "https://..." no
    // (open redirect).
    const redirectTo = /^\/(?!\/)/.test(requested) ? requested : '/';

    if (password === env.SITE_PASSWORD) {
      const headers = new Headers();
      headers.set('Location', redirectTo);
      headers.append(
        'Set-Cookie',
        `${COOKIE_NAME}=${expectedToken}; Path=/; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`
      );
      return new Response(null, { status: 302, headers });
    }

    return new Response(loginPage(true, url.pathname), {
      status: 401,
      headers: { 'Content-Type': 'text/html; charset=UTF-8' },
    });
  }

  return new Response(loginPage(false, url.pathname), {
    status: 401,
    headers: { 'Content-Type': 'text/html; charset=UTF-8' },
  });
}
