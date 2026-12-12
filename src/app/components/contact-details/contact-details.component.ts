import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { ADDRESS_LINE, COMPANY, PHONE_DIGITS, WHATSAPP_URL } from '../../shared/company';

/** Email, phone, studio address and company numbers: how to reach us without the form */
@Component({
  selector: 'app-contact-details',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dl class="grid gap-4 sm:gap-5 sm:grid-cols-2 text-left">
      <div class="flex gap-4 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <span class="flex w-10 h-10 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700">
          <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="m3.5 7 8.5 6 8.5-6" />
          </svg>
        </span>
        <div class="min-w-0">
          <dt class="text-xs font-semibold uppercase tracking-wider text-slate-400">{{ 'contactDetails.email' | t }}</dt>
          <dd class="mt-1 text-base sm:text-lg font-semibold text-slate-900 break-words">
            <a class="underline decoration-slate-300 decoration-1 underline-offset-4 transition-colors hover:text-cyan-700 hover:decoration-cyan-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded-sm" [href]="'mailto:' + company.email">{{ company.email }}</a>
          </dd>
          <dd class="mt-2 text-sm leading-6 text-slate-500">{{ 'contactDetails.emailNote' | t }}</dd>
        </div>
      </div>
      @if (company.phone) {
      <div class="flex gap-4 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <span class="flex w-10 h-10 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700">
          <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 3.5h3.2l1.6 4.3-2.1 1.5a12.5 12.5 0 0 0 7.1 7.1l1.5-2.1 4.2 1.6V19a1.5 1.5 0 0 1-1.5 1.5A15.5 15.5 0 0 1 3.5 5 1.5 1.5 0 0 1 5 3.5Z" />
          </svg>
        </span>
        <div class="min-w-0">
          <dt class="text-xs font-semibold uppercase tracking-wider text-slate-400">{{ 'contactDetails.phone' | t }}</dt>
          <dd class="mt-1 text-base sm:text-lg font-semibold text-slate-900 break-words">
            <a class="underline decoration-slate-300 decoration-1 underline-offset-4 transition-colors hover:text-cyan-700 hover:decoration-cyan-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded-sm whitespace-nowrap" [href]="'tel:' + phoneDigits">{{ company.phone }}</a>
          </dd>
          @if (whatsappUrl) {
          <dd class="mt-2">
            <a class="inline-flex items-center gap-1.5 text-sm font-medium text-cyan-700 transition-colors hover:text-cyan-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded-sm" [href]="whatsappUrl" target="_blank" rel="noopener">
              <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.6-4.3a8.5 8.5 0 1 1 15.4-4.7Z" />
              </svg>
              WhatsApp
            </a>
          </dd>
          }
        </div>
      </div>
      }
      <div class="flex gap-4 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <span class="flex w-10 h-10 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700">
          <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 21s-7-6.1-7-11.2a7 7 0 0 1 14 0C19 14.9 12 21 12 21Z" />
            <circle cx="12" cy="9.8" r="2.5" />
          </svg>
        </span>
        <div class="min-w-0">
          <dt class="text-xs font-semibold uppercase tracking-wider text-slate-400">{{ 'contactDetails.studio' | t }}</dt>
          <dd class="mt-1 text-base sm:text-lg font-semibold text-slate-900 break-words">PrintMeArt</dd>
          <dd class="text-sm leading-6 text-slate-700">{{ address }}, {{ 'contactDetails.country' | t }}</dd>
          <dd class="mt-2 text-sm leading-6 text-slate-500">{{ 'contactDetails.studioNote' | t }}</dd>
        </div>
      </div>
      <div class="flex gap-4 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <span class="flex w-10 h-10 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700">
          <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4.5 20.5v-15a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v15M14.5 9.5h4a1 1 0 0 1 1 1v10M3 20.5h18M8 8.5h3M8 12h3M8 15.5h3" />
          </svg>
        </span>
        <div class="min-w-0">
          <dt class="text-xs font-semibold uppercase tracking-wider text-slate-400">{{ 'contactDetails.company' | t }}</dt>
          <dd class="mt-1 text-base sm:text-lg font-semibold text-slate-900 break-words">{{ company.legalName }}</dd>
          <dd class="text-sm leading-6 text-slate-500">{{ 'contactDetails.tradeName' | t: { legalName: company.legalName } }}</dd>
          <dd class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700">
            <span><span class="text-slate-400">KvK</span><span class="ml-1.5 tabular-nums">{{ company.kvk }}</span></span>
            <span><span class="text-slate-400">{{ 'footer.vat' | t }}</span><span class="ml-1.5 tabular-nums">{{ company.vatId }}</span></span>
          </dd>
          @for (profile of company.profiles; track profile) {
          <dd class="mt-3">
            <a class="inline-flex items-center gap-1.5 text-sm font-medium text-cyan-700 transition-colors hover:text-cyan-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded-sm" [href]="profile" target="_blank" rel="noopener me">
              <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
                <circle cx="12" cy="12" r="3.8" />
                <path d="M17 7h.01" />
              </svg>
              {{ profileName(profile) }}
            </a>
          </dd>
          }
        </div>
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
