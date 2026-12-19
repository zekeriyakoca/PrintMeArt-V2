import { RouterLink } from '@angular/router';
import { LinkPipe } from '../../shared/link.pipe';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ComplianceFormComponent } from '../../components/compliance-form/compliance-form.component';
import { Bootstrap } from '../../services/bootstrap/bootstrap';
import { ADDRESS_LINE, COMPANY } from '../../shared/company';

@Component({
  selector: 'app-legal',
  standalone: true,
  imports: [RouterLink, LinkPipe, TranslatePipe, ComplianceFormComponent, CurrencyPipe],
  templateUrl: './legal.component.html',
  styleUrls: ['./legal.component.scss'],
})
export class LegalComponent {
  readonly shippingInfo = inject(Bootstrap).shippingInfo;
  readonly company = COMPANY;
  readonly address = ADDRESS_LINE;
  /** Trader block of the model withdrawal form: name, address, e-mail */
  readonly withdrawalTo = `${COMPANY.legalName} (PrintMe Art), ${ADDRESS_LINE}, ${COMPANY.email}`;
}
