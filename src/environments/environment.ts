export const environment = {
  production: false,
  apiUrl: 'BACKEND BASE URL COMES HERE',
  siteUrl: 'https://printmeart.nl',
  analytics: {
    enabled: true,
    tenant: 'printmeart.nl',
    ga4MeasurementId: 'G-1LMLTH4RW1',
    posthogKey: 'phc_oUeFBEcuPKuQ3j2JSygtXJiCW4LUvXytJjVJDCwLS2vC',
    posthogHost: 'https://eu.i.posthog.com',
  },
  // serviceUrls: {
  //   'catalog-api':
  //     'https://ecommbone-apim.azure-api.net/storefront/catalog-api',
  //   'basket-api': 'https://ecommbone-apim.azure-api.net/storefront/basket-api',
  //   'pricing-api':
  //     'https://ecommbone-apim.azure-api.net/storefront/pricing-api',
  //   'ordering-api': 'http://4.210.248.46:30004',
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
