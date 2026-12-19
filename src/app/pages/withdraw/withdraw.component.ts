import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ContactService } from '../../services/contact/contact.service';
import { LanguageService } from '../../services/i18n/language.service';
import { LOCALES } from '../../services/i18n/languages';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';

/**
 * /withdraw: the withdrawal button the law asks for. No account needed; the customer fills in name, e-mail and order,
 * checks it once more and confirms. It goes out through the contact form, which mails the customer a confirmation.
 */
@Component({
  selector: 'app-withdraw',
  imports: [FormsModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="contained-page mx-auto px-4">
      <section class="max-w-2xl mx-auto pt-10 sm:pt-14 md:pt-20 pb-20">
        <h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">{{ 'withdraw.title' | t }}</h1>
        <p class="mt-4 text-base leading-7 text-neutral-600">{{ 'withdraw.intro' | t }}</p>

        @if (receivedAt(); as time) {
          <p class="mt-8 p-5 rounded-xl bg-green-50 border border-green-100 text-green-800">{{ 'withdraw.done' | t: { time } }}</p>
        } @else if (step() === 'form') {
          <form class="mt-8 grid gap-5" (ngSubmit)="next()">
            <label class="grid gap-1.5 text-sm font-medium text-slate-700">{{ 'withdraw.name' | t }} *
              <input class="rounded-lg border border-slate-300 px-3 py-2.5 font-normal" name="name" [(ngModel)]="name" required autocomplete="name" />
            </label>
            <label class="grid gap-1.5 text-sm font-medium text-slate-700">{{ 'withdraw.email' | t }} *
              <input class="rounded-lg border border-slate-300 px-3 py-2.5 font-normal" type="email" name="email" [(ngModel)]="email" required autocomplete="email" />
            </label>
            <label class="grid gap-1.5 text-sm font-medium text-slate-700">{{ 'withdraw.order' | t }} *
              <input class="rounded-lg border border-slate-300 px-3 py-2.5 font-normal" name="order" [(ngModel)]="order" required />
            </label>
            <label class="grid gap-1.5 text-sm font-medium text-slate-700">{{ 'withdraw.items' | t }}
              <textarea class="rounded-lg border border-slate-300 px-3 py-2.5 font-normal" rows="3" name="items" [(ngModel)]="items"></textarea>
            </label>
            <label class="grid gap-1.5 text-sm font-medium text-slate-700">{{ 'withdraw.reason' | t }}
              <textarea class="rounded-lg border border-slate-300 px-3 py-2.5 font-normal" rows="3" name="reason" [(ngModel)]="reason"></textarea>
            </label>
            @if (error()) {<p class="text-sm text-red-600">{{ error()! | t }}</p>}
            <button class="justify-self-start rounded-full bg-slate-900 text-white px-6 py-3 font-semibold" type="submit">{{ 'withdraw.next' | t }}</button>
          </form>
        } @else {
          <div class="mt-8 p-6 rounded-xl bg-slate-50">
            <h2 class="font-semibold text-slate-800 mb-3">{{ 'withdraw.confirmTitle' | t }}</h2>
            <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm text-slate-700">
              <dt class="text-slate-500">{{ 'withdraw.name' | t }}</dt><dd>{{ name }}</dd>
              <dt class="text-slate-500">{{ 'withdraw.email' | t }}</dt><dd>{{ email }}</dd>
              <dt class="text-slate-500">{{ 'withdraw.order' | t }}</dt><dd>{{ order }}</dd>
              <dt class="text-slate-500">{{ 'withdraw.items' | t }}</dt><dd class="whitespace-pre-line">{{ items || ('withdraw.whole' | t) }}</dd>
              @if (reason) {<dt class="text-slate-500">{{ 'withdraw.reason' | t }}</dt><dd class="whitespace-pre-line">{{ reason }}</dd>}
            </dl>
            @if (error()) {<p class="mt-4 text-sm text-red-600">{{ error()! | t }}</p>}
            <div class="mt-6 flex flex-wrap gap-3">
              <button class="rounded-full bg-slate-900 text-white px-6 py-3 font-semibold disabled:opacity-50" type="button" [disabled]="sending()" (click)="confirm()">{{ 'withdraw.confirm' | t }}</button>
              <button class="rounded-full border border-slate-300 px-6 py-3 font-semibold" type="button" (click)="step.set('form')">{{ 'withdraw.back' | t }}</button>
            </div>
          </div>
        }
      </section>
    </div>
  `,
})
export class WithdrawComponent {
  private readonly contact = inject(ContactService);
  private readonly i18n = inject(TranslationService);
  private readonly language = inject(LanguageService).currentLanguageCode();

  name = '';
  email = '';
  order = '';
  items = '';
  reason = '';
  step = signal<'form' | 'check'>('form');
  sending = signal(false);
  error = signal<string | null>(null);
  receivedAt = signal<string | null>(null);

  next() {
    const filled = this.name.trim() && /\S+@\S+\.\S+/.test(this.email) && this.order.trim();
    this.error.set(filled ? null : 'withdraw.required');
    if (filled) this.step.set('check');
  }

  confirm() {
    const time = new Date().toLocaleString(LOCALES[this.language], { dateStyle: 'long', timeStyle: 'short' });
    const message = [
      `${this.i18n.t('withdraw.title')}`,
      `${this.i18n.t('withdraw.order')}: ${this.order.trim()}`,
      `${this.i18n.t('withdraw.items')}: ${this.items.trim() || this.i18n.t('withdraw.whole')}`,
      this.reason.trim() ? `${this.i18n.t('withdraw.reason')}: ${this.reason.trim()}` : '',
      `${time}`,
    ].filter(Boolean).join('\n');
    this.sending.set(true);
    this.error.set(null);
    this.contact
      .submitContactForm({ name: this.name.trim(), email: this.email.trim(), subject: 'Returns', message, orderNumber: this.order.trim() })
      .subscribe({
        next: () => {
          this.sending.set(false);
          this.receivedAt.set(time);
        },
        error: () => {
          this.sending.set(false);
          this.error.set('withdraw.error');
        },
      });
  }
}
