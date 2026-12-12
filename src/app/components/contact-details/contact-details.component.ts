import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { ADDRESS_LINE, COMPANY, PHONE_DIGITS, WHATSAPP_URL } from '../../shared/company';

/** Email, phone, studio address and company numbers: how to reach us without the form */
@Component({
  selector: 'app-contact-details',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dl class="grid gap-4 sm:grid-cols-2 text-sm">
      <div class="p-5 rounded-xl bg-slate-50">
        <dt class="font-semibold text-slate-800 mb-1">{{ 'contactDetails.email' | t }}</dt>
        <dd><a class="text-cyan-700 hover:text-cyan-900 underline" [href]="'mailto:' + company.email">{{ company.email }}</a></dd>
        <dd class="mt-1 text-slate-500">{{ 'contactDetails.emailNote' | t }}</dd>
      </div>
      @if (company.phone) {
      <div class="p-5 rounded-xl bg-slate-50">
        <dt class="font-semibold text-slate-800 mb-1">{{ 'contactDetails.phone' | t }}</dt>
        <dd><a class="text-cyan-700 hover:text-cyan-900 underline" [href]="'tel:' + phoneDigits">{{ company.phone }}</a></dd>
        @if (whatsappUrl) {
        <dd class="mt-1"><a class="text-cyan-700 hover:text-cyan-900 underline" [href]="whatsappUrl" target="_blank" rel="noopener">WhatsApp</a></dd>
        }
      </div>
      }
      <div class="p-5 rounded-xl bg-slate-50">
        <dt class="font-semibold text-slate-800 mb-1">{{ 'contactDetails.studio' | t }}</dt>
        <dd class="text-slate-700">PrintMeArt · {{ address }}, {{ 'contactDetails.country' | t }}</dd>
        <dd class="mt-1 text-slate-500">{{ 'contactDetails.studioNote' | t }}</dd>
      </div>
      <div class="p-5 rounded-xl bg-slate-50">
        <dt class="font-semibold text-slate-800 mb-1">{{ 'contactDetails.company' | t }}</dt>
        <dd class="text-slate-700">{{ 'contactDetails.tradeName' | t: { legalName: company.legalName } }}</dd>
        <dd class="text-slate-700">KvK {{ company.kvk }} · {{ 'footer.vat' | t }} {{ company.vatId }}</dd>
        @for (profile of company.profiles; track profile) {
        <dd class="mt-1"><a class="text-cyan-700 hover:text-cyan-900 underline" [href]="profile" target="_blank" rel="noopener me">{{ profileName(profile) }}</a></dd>
        }
      </div>
    </dl>
  `,
})
export class ContactDetailsComponent {
  readonly company = COMPANY;
  readonly phoneDigits = PHONE_DIGITS;
  readonly whatsappUrl = WHATSAPP_URL;
  readonly address = ADDRESS_LINE;

  /** 'https://www.instagram.com/printmeart_nl/' → 'Instagram @printmeart_nl' */
  profileName(url: string): string {
    const { hostname, pathname } = new URL(url);
    const site = hostname.replace(/^www\./, '').split('.')[0];
    return `${site.charAt(0).toUpperCase()}${site.slice(1)} @${pathname.replace(/\//g, '')}`;
  }
}
