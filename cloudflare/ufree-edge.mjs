const ORIGIN_HOST = 'https://openflight-discgolf.web.app';
const APEX_HOST = 'ufreediscgolf.com';
const WWW_HOST = 'www.ufreediscgolf.com';

const NO_CACHE_PATHS = new Set([
  '/',
  '/index.html',
  '/sw.js',
  '/manifest.json',
  '/app',
  '/app/index.html',
]);

export default {
  async fetch(request) {
    const url = new URL(request.url);

    // Edge health probe
    if (url.pathname === '/health') {
      return new Response(
        JSON.stringify({
          ok: true,
          service: 'ufree-edge',
          domain: url.hostname,
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-cache, max-age=0, must-revalidate',
            'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
            'X-Content-Type-Options': 'nosniff',
            'X-Served-By-Edge': 'ufree-edge',
          },
        }
      );
    }

    // Canonicalize www -> apex
    if (url.hostname === WWW_HOST) {
      return Response.redirect(`https://${APEX_HOST}${url.pathname}${url.search}`, 301);
    }

    // Stream transparently from Firebase Hosting origin (no body buffering)
    const upstreamUrl = `${ORIGIN_HOST}${url.pathname}${url.search}`;
    const fwdHeaders = new Headers();
    for (const key of ['accept', 'accept-encoding', 'accept-language', 'if-none-match', 'if-modified-since']) {
      const val = request.headers.get(key);
      if (val) fwdHeaders.set(key, val);
    }

    const method = request.method === 'HEAD' ? 'HEAD' : 'GET';
    const upstream = await fetch(upstreamUrl, {
      method,
      headers: fwdHeaders,
      redirect: 'manual',
    });

    const outHeaders = new Headers(upstream.headers);
    outHeaders.delete('x-fh-requested-host');
    outHeaders.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    outHeaders.set('Permissions-Policy', 'geolocation=(self), camera=(self)');
    outHeaders.set('X-Content-Type-Options', 'nosniff');
    outHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    outHeaders.set('X-Served-By-Edge', 'ufree-edge');

    const ct = (outHeaders.get('content-type') || '').toLowerCase();
    if (NO_CACHE_PATHS.has(url.pathname) || ct.includes('text/html')) {
      outHeaders.set('Cache-Control', 'no-cache, max-age=0, must-revalidate');
      if (ct.includes('text/html')) {
        outHeaders.set('Accept-CH', 'Sec-CH-UA-Model');
      }
    } else if (url.pathname.startsWith('/app/_expo/') || url.pathname.startsWith('/app/assets/')) {
      outHeaders.set('Cache-Control', 'public, max-age=31536000, immutable');
    }

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: outHeaders,
    });
  },
};
