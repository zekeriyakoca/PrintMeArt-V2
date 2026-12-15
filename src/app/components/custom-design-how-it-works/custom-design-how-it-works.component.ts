import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, inject } from '@angular/core';
import { IconComponent } from '../shared/icon/icon.component';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../services/i18n/language.service';

@Component({
  selector: 'app-custom-design-how-it-works',
  standalone: true,
  imports: [TranslatePipe, IconComponent, RouterLink],
  templateUrl: './custom-design-how-it-works.component.html',
  // On phones its two blocks become items of the page's column, so the uploader can sit between them
  host: { class: 'max-sm:contents' },
})
export class CustomDesignHowItWorksComponent {
  /** The sample digital proof of a real Your design case, in the visitor's language */
  readonly sampleProof = `/samples/sample-proof-${inject(LanguageService).currentLanguageCode() === 'nl' ? 'nl' : 'en'}.pdf`;
}
