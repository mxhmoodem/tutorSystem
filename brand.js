// ═══════════════════════════════════════════════════════════════════════════════
//  Brand module: the one place the product's name, slug and logo files live.
//  Every screen reads window.BRAND (bare `BRAND` in page files); no component
//  hard-codes the name. The logo itself renders through BrandLogo (shared.jsx).
//
//  A plain script (not text/babel) loaded before shared.jsx, so the name is
//  available to every page file, the 404 page's copy aside (static HTML).
//
//  The domain and mailbox values are infra identifiers. They keep the old domain
//  until the domain and accounts move (see the rename checklist in
//  docs/all-aces-setup-runbook.md).
// ═══════════════════════════════════════════════════════════════════════════════

window.BRAND = {
  name:         'All Aces',
  slug:         'all-aces',
  // The spade mark. Ink on light surfaces, white on dark ones; never recoloured.
  logoInk:      'assets/brand/all-aces-mark-ink.png',
  logoWhite:    'assets/brand/all-aces-mark-white.png',
  // Mark artwork is 846 × 912 px; BrandLogo sizes by height and keeps this ratio.
  markRatio:    846 / 912,
  // The wordmark is live text, never an image: Inter Tight 300, tracked -0.03em.
  // Inter Tight is loaded in index.html (and 404.html).
  wordmarkFont:     "'Inter Tight', 'Inter', system-ui, sans-serif",
  wordmarkWeight:   300,
  wordmarkTracking: '-0.03em',

  statusDomain: 'status.klasio.io',
  billingEmail: 'billing@klasio.io',
  supportEmail: 'support@klasio.io',
  opsEmail:     'ops@klasio.io',
};

// The support inbox is the support@ Google Group, delivered to the ops@ mailbox
// (runbook A2). "Support inbox" opens Gmail as ops@, filtered to that address.
window.BRAND.supportInboxUrl = `https://mail.google.com/mail/?authuser=${encodeURIComponent(window.BRAND.opsEmail)}#search/${encodeURIComponent('to:' + window.BRAND.supportEmail)}`;
