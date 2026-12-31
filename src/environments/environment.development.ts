export const environment = {
  production: false,
  apiUrl: 'BACKEND BASE URL COMES HERE',
  siteUrl: 'https://printmeart.nl',
  analytics: {
    enabled: false,
    tenant: 'localhost',
    ga4MeasurementId: 'G-1LMLTH4RW1',
    posthogKey: 'phc_oUeFBEcuPKuQ3j2JSygtXJiCW4LUvXytJjVJDCwLS2vC',
    posthogHost: 'https://eu.i.posthog.com',
  },
  // serviceUrls: {
  //   'catalog-api': 'http://localhost:5001',
  //   'pricing-api': 'http://localhost:5002',
  //   'basket-api': 'http://localhost:5003',
  //   'ordering-api': 'http://localhost:5004',
  //   'analytics-api': 'http://localhost:5008',
  //   bff: 'http://localhost:5010',
  // },
  serviceUrls: {
    'catalog-api': 'https://lontray.art/catalog-api',
    'basket-api': 'https://lontray.art/basket-api',
    'pricing-api': 'https://lontray.art/pricing-api',
    'ordering-api': 'https://lontray.art/ordering-api',
    'analytics-api': 'https://lontray.art/analytics-api',
    // Cookie banner audit; a path without "analytics" in it, so ad blockers let it through
    'prefs-api': 'https://lontray.art/prefs-api',
    // The AI assistants (Help me decide); anonymous, with its own limits per visitor
    'assistant-api': 'https://lontray.art/assistant-api',
    bff: 'https://lontray.art/bff-web',
  },
};
