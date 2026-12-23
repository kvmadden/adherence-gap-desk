// This runs before the static root and image. Only the old public alias may move.
export const config = {
  runtime: 'nodejs',
  matcher: ['/', '/index.html', '/share.png'],
};

const destinations = new Map([
  ['/', 'https://kvmadden.com/adherence/desk/'],
  ['/index.html', 'https://kvmadden.com/adherence/desk/'],
  ['/share.png', 'https://kvmadden.com/adherence/desk/share.png'],
]);

// Pass through like @vercel/functions next() without adding runtime dependencies.
function original() {
  return new Response(null, { headers: { 'x-middleware-next': '1' } });
}

// Unknown or credential-bearing queries stay on the original origin. This also
// preserves ?saved=1 and ?pickupRun=... for access to existing browser-local handoffs.
function canForward(url) {
  if (!url.search) return true;
  if (url.search.length > 2048 || /(?:^\?|&)(?:&|$)/.test(url.search)) return false;
  for (const [key, value] of url.searchParams) {
    if (!/^(?:utm_source|utm_medium|utm_campaign|utm_id|utm_term|utm_content|view|showcase)$/.test(key)) return false;
    if (!/^[a-zA-Z0-9 ._~-]{0,128}$/.test(value)) return false;
  }
  return true;
}

export default function middleware(request) {
  if (!['GET', 'HEAD'].includes(request.method) || request.headers.has('authorization')) return original();
  const url = new URL(request.url);
  if (url.origin !== 'https://stars.kvmadden.com') return original();
  const host = request.headers.get('host');
  if (host && host.toLowerCase() !== url.host) return original();
  const destination = destinations.get(url.pathname);
  if (!destination || !canForward(url)) return original();

  // Keep the original encoding, ordering and duplicate keys. Leave app hashes
  // to the browser so shared views still open at their intended location.
  return new Response(null, {
    status: 308,
    headers: {
      Location: destination + url.search,
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
