import { Route, Routes, UrlSegment } from '@angular/router';
import { categoryBySlug } from './shared/category-path';
import { DESIGN_SEGMENT, designPath } from './shared/design-path';
import { TEST_PRINT_SEGMENT } from './shared/test-print-path';
import { ART_REQUEST_SEGMENT } from './shared/art-request-path';
import { UPSCALING_SEGMENT, upscalingPath } from './upscaling/upscaling';
import { HomeComponent } from './pages/home/home.component';
import { AuthenticationGuard } from './services/authentication/authentication.guard';
import { languagePaths } from './services/i18n/languages';

// The home page is in the main bundle; every other page loads the first time it is visited
export const routes: Routes = [
  { path: '', component: HomeComponent, data: { seo: 'home' } },
  { path: 'collections', loadComponent: () => import('./pages/collections/collections.component').then((m) => m.CollectionsComponent), data: { seo: 'collections' } },
  { path: 'login', loadComponent: () => import('./pages/login/login.component').then((m) => m.LoginComponent), data: { seo: 'private' } },
  {
    path: 'products',
    loadComponent: () => import('./pages/product-list/product-list.component').then((m) => m.ProductListComponent),
  },
  // Old address of the catalog, kept so earlier links and bookmarks still work
  {
    path: 'search',
    redirectTo: 'products',
  },
  {
    path: 'products/:productId',
    loadComponent: () => import('./pages/product-detail/product-detail.component').then((m) => m.ProductDetailComponent),
  },
  // A category's own page: /nl/categorie/landschap, /en/category/landscape, /de/kategorie/landschaft (French shares 'categorie'). An unknown slug falls through to the 404 page;
  // server.ts moves the other language's word or slug to this language's
  ...['categorie', 'category', 'kategorie'].map((segment) => ({
    path: `${segment}/:categorySlug`,
    canMatch: [(_route: Route, segments: UrlSegment[]) => !!categoryBySlug(segments[1]?.path ?? '')],
    loadComponent: () => import('./pages/product-list/product-list.component').then((m) => m.ProductListComponent),
  })),
  // The artist pages have a translated address; server.ts moves the other language's word to the right one
  ...['kunstenaars', 'artists', 'kuenstler', 'artistes'].flatMap((segment) => [
    { path: segment, loadComponent: () => import('./pages/artists/artists.component').then((m) => m.ArtistsComponent) },
    { path: `${segment}/:slug`, loadComponent: () => import('./pages/artist/artist.component').then((m) => m.ArtistComponent) },
  ]),
  // The guides too: /nl/gids, /en/guides, /de/ratgeber (French shares 'guides')
  ...['gids', 'guides', 'ratgeber'].flatMap((segment) => [
    { path: segment, loadComponent: () => import('./pages/guides/guides.component').then((m) => m.GuidesComponent) },
    { path: `${segment}/:slug`, loadComponent: () => import('./pages/guide/guide.component').then((m) => m.GuideComponent) },
  ]),
  // The papers too: /nl/papier, /en/paper (German and French share 'papier')
  ...['papier', 'paper'].flatMap((segment) => [
    { path: segment, loadComponent: () => import('./pages/papers/papers.component').then((m) => m.PapersComponent) },
    { path: `${segment}/:slug`, loadComponent: () => import('./pages/paper/paper.component').then((m) => m.PaperComponent) },
  ]),
  {
    path: 'cart',
    loadComponent: () => import('./pages/cart/cart.component').then((m) => m.CartComponent),
    data: { seo: 'private' },
  },
  {
    path: 'checkout',
    loadComponent: () => import('./pages/checkout/checkout.component').then((m) => m.CheckoutComponent),
    data: { seo: 'private' },
  },
  {
    path: 'about',
    loadComponent: () => import('./pages/about/about.component').then((m) => m.AboutComponent),
    data: { seo: 'about' },
  },
  {
    path: 'contact',
    loadComponent: () => import('./pages/contact/contact.component').then((m) => m.ContactComponent),
    data: { seo: 'contact' },
  },
  {
    path: 'frames',
    loadComponent: () => import('./pages/frames-catalog/frames-catalog.component').then((m) => m.FramesCatalogComponent),
    data: { seo: 'frames' },
  },
  // Your design: /nl/eigen-foto-afdrukken, /en/your-design; server.ts moves the other language's word to this language's
  ...Object.values(DESIGN_SEGMENT).map((path) => ({
    path,
    loadComponent: () => import('./pages/custom-design/custom-design.component').then((m) => m.CustomDesignComponent),
    data: { seo: 'yourDesign', paths: languagePaths(designPath) },
  })),
  // Professional upscaling: /nl/professionele-vergroting, /en/professional-upscaling; server.ts moves the other language's word to this language's
  ...Object.values(UPSCALING_SEGMENT).map((path) => ({
    path,
    loadComponent: () => import('./pages/upscaling/upscaling.component').then((m) => m.UpscalingComponent),
    data: { paths: languagePaths(upscalingPath) },
  })),
  // Ask for a test print or paper samples: /nl/proefdruk, /en/test-print; server.ts moves the other language's word to this language's
  ...Object.values(TEST_PRINT_SEGMENT).map((path) => ({
    path,
    loadComponent: () => import('./pages/test-print/test-print.component').then((m) => m.TestPrintComponent),
  })),
  // Ask for an artwork the shop does not have yet: /nl/kunstwerk-aanvragen, /en/request-artwork; server.ts moves the other language's word to this language's
  ...Object.values(ART_REQUEST_SEGMENT).map((path) => ({
    path,
    loadComponent: () => import('./pages/art-request/art-request.component').then((m) => m.ArtRequestComponent),
  })),
  {
    path: 'profile',
    loadComponent: () => import('./pages/profile/profile.component').then((m) => m.ProfileComponent),
    data: { seo: 'private' },
    canActivate: [AuthenticationGuard],
  },
  {
    path: 'orders',
    loadComponent: () => import('./pages/orders/orders.component').then((m) => m.OrdersComponent),
    data: { seo: 'private' },
    canActivate: [AuthenticationGuard],
  },
  {
    path: 'how-we-work',
    loadComponent: () => import('./pages/how-we-work/how-we-work.component').then((m) => m.HowWeWorkComponent),
  },
  {
    path: 'why-us',
    loadComponent: () => import('./pages/why-us/why-us.component').then((m) => m.WhyUsComponent),
  },
  {
    path: 'print-process',
    loadComponent: () => import('./pages/print-process/print-process.component').then((m) => m.PrintProcessComponent),
  },
  {
    path: 'withdraw',
    loadComponent: () => import('./pages/withdraw/withdraw.component').then((m) => m.WithdrawComponent),
    data: { seo: 'legal' },
  },
  {
    path: 'legal',
    loadComponent: () => import('./pages/legal/legal.component').then((m) => m.LegalComponent),
    data: { seo: 'legal' },
  },
  {
    path: 'licensing',
    loadComponent: () => import('./pages/licensing/licensing.component').then((m) => m.LicensingComponent),
    data: { seo: 'licensing' },
  },
  {
    path: 'order-confirmation',
    loadComponent: () => import('./pages/order-confirmation/order-confirmation.component').then((m) => m.OrderConfirmationComponent),
    data: { seo: 'private' },
  },
  {
    path: 'checkout/success',
    loadComponent: () => import('./pages/payment-success/payment-success.component').then((m) => m.PaymentSuccessComponent),
    data: { seo: 'private' },
  },
  // An order placed with an Offer code, without online payment
  {
    path: 'checkout/received',
    loadComponent: () => import('./pages/order-received/order-received.component').then((m) => m.OrderReceivedComponent),
    data: { seo: 'private' },
  },
  {
    path: 'checkout/cancel',
    loadComponent: () => import('./pages/payment-cancel/payment-cancel.component').then((m) => m.PaymentCancelComponent),
    data: { seo: 'private' },
  },
  {
    path: '**',
    loadComponent: () => import('./pages/not-found/not-found.component').then((m) => m.NotFoundComponent),
    data: { seo: 'notFound' },
  },
];
