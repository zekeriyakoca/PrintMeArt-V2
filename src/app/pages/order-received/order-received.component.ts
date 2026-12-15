import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { BasePageComponent } from '../basePageComponent';
import { IconComponent } from '../../components/shared/icon/icon.component';
import { AuthenticationService } from '../../services/authentication/authentication.service';

/** After an order placed with an Offer code: no online payment, we contact the customer about it */
@Component({
  selector: 'app-order-received',
  standalone: true,
  imports: [TranslatePipe, RouterLink, IconComponent],
  templateUrl: './order-received.component.html',
})
export class OrderReceivedComponent extends BasePageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthenticationService);

  readonly orderNumber = this.route.snapshot.queryParamMap.get('order') ?? '';
  readonly isAuthenticated = computed(() => this.auth.isAuthenticated());
}
