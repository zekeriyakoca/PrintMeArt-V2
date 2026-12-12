import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { ContactDetailsComponent } from '../../components/contact-details/contact-details.component';
import { ContactFormComponent } from '../../components/contact-form/contact-form.component';

/** /contact: every way to reach us, then the form */
@Component({
  selector: 'app-contact',
  imports: [TranslatePipe, ContactDetailsComponent, ContactFormComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="contained-page mx-auto px-4">
      <section class="max-w-4xl mx-auto pt-10 sm:pt-14 md:pt-20">
        <header class="max-w-2xl">
          <div class="border-l-2 border-cyan-500 pl-3">
            <p class="text-xs leading-5 uppercase tracking-wider text-slate-400">{{ 'footer.familyStudio' | t }}</p>
            <p class="text-sm leading-6 font-medium text-slate-700">{{ 'footer.location' | t }}</p>
          </div>
          <h1 class="mt-6 text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-slate-900">{{ 'contactPage.title' | t }}</h1>
          <p class="mt-4 sm:mt-5 text-base sm:text-lg leading-7 sm:leading-8 text-neutral-600">{{ 'contactPage.intro' | t }}</p>
        </header>
        <div class="mt-8 sm:mt-12">
          <app-contact-details />
        </div>
      </section>
      <!-- the form brings its own lg:pt-40 (room for its illustration); pull it up so the page reads as one flow -->
      <section id="contact-us" class="mt-10 sm:mt-14 lg:-mt-16 mb-16 sm:mb-20 scroll-mt-32">
        <app-contact-form />
      </section>
    </div>
  `,
})
export class ContactComponent {}
