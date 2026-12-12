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
      <section class="max-w-4xl mx-auto py-10 sm:py-14 md:py-20">
        <h1 class="text-3xl sm:text-4xl md:text-5xl font-extrabold mb-4 tracking-tight">{{ 'contactPage.title' | t }}</h1>
        <p class="text-neutral-600 leading-7 mb-8">{{ 'contactPage.intro' | t }}</p>
        <app-contact-details />
      </section>
      <section id="contact-us" class="mb-16 scroll-mt-32">
        <app-contact-form />
      </section>
    </div>
  `,
})
export class ContactComponent {}
