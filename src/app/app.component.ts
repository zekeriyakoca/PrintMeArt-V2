import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HeaderComponent } from './components/header/header.component';
import { FooterComponent } from './components/footer/footer.component';
import { CartAddedModalComponent } from './components/cart-added-modal/cart-added-modal.component';
import { CartSidebarComponent } from './components/cart-sidebar/cart-sidebar.component';
import { CartService } from './services/cart/cart.service';
import { AnalyticsService } from './services/telemetry/analytics.service';
import { CookieConsentComponent } from './components/cookie-consent/cookie-consent.component';
import { ToastContainerComponent } from './components/toast-container/toast-container.component';
import { Bootstrap } from './services/bootstrap/bootstrap';
import { ServiceDesk } from './services/assistant/service-desk.service';
import { ServiceAssistantComponent } from './components/service-assistant/service-assistant.component';
import { AssistantLostDirective } from './services/assistant/assistant-lost.directive';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    HeaderComponent,
    FooterComponent,
    CartAddedModalComponent,
    CartSidebarComponent,
    CookieConsentComponent,
    ToastContainerComponent,
    ServiceAssistantComponent,
    AssistantLostDirective,
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {
  title = 'PrintMeArt';
  /** "Ask a question": the assistant's panel is fetched the first time the footer or a product page asks for it */
  readonly desk = inject(ServiceDesk);

  constructor(
    private cartService: CartService,
    private analytics: AnalyticsService,
    private bootstrap: Bootstrap,
  ) {}

  ngOnInit() {
    this.analytics.init();
    this.cartService.fetchCartItems();
    this.bootstrap.fetchShippingInfo();
  }
}
