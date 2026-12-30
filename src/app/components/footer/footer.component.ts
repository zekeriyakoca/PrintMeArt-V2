import { RouterLink } from '@angular/router';
import { LinkPipe } from '../../shared/link.pipe';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, inject } from '@angular/core';
import { guidePath } from '../../guides/guides';
import { paperPath } from '../../papers/papers';
import { upscalingPath } from '../../upscaling/upscaling';
import { LanguageService } from '../../services/i18n/language.service';
import { showsIdeal } from '../../services/i18n/languages';

import { IconComponent } from '../shared/icon/icon.component';
import { COMPANY, PHONE_DIGITS } from '../../shared/company';
import { designPath } from '../../shared/design-path';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [RouterLink, LinkPipe, TranslatePipe, IconComponent],
  templateUrl: './footer.component.html',
  styleUrls: ['./footer.component.scss'],
})
export class FooterComponent {
  currentYear = new Date().getFullYear();
  readonly company = COMPANY;
  readonly phoneDigits = PHONE_DIGITS;
  readonly showIdeal = showsIdeal(inject(LanguageService).currentLanguageCode());

  widgetMenus = [
    {
      id: '1',
      title: 'footer.company',
      menus: [
        { href: '/about', label: 'footer.aboutUs' },
        { href: '/contact', label: 'footer.contact' },
        { href: '/how-we-work', label: 'footer.howWeWork' },
        { href: '/print-process', label: 'footer.printProcess' },
        { href: '/why-us', label: 'footer.whyUs' },
        { href: guidePath(inject(LanguageService).currentLanguageCode()), label: 'footer.guides' },
        { href: paperPath(inject(LanguageService).currentLanguageCode()), label: 'footer.papers' },
        { href: upscalingPath(inject(LanguageService).currentLanguageCode()), label: 'upscaling.footer' },
      ],
    },
    {
      id: '2',
      title: 'footer.legal',
      menus: [
        { href: '/legal#shipping', label: 'footer.shipping' },
        { href: '/legal#returns', label: 'footer.returns' },
        { href: '/withdraw', label: 'footer.withdraw' },
        { href: '/legal#terms', label: 'footer.terms' },
        { href: '/legal#complaints', label: 'footer.complaints' },
        { href: '/legal#privacy', label: 'footer.privacy' },
      ],
    },
    {
      id: '3',
      title: 'footer.licensing',
      menus: [
        { href: '/licensing#credits', label: 'footer.credits' },
        { href: '/licensing#report', label: 'footer.report' },
      ],
    },
    {
      id: '4',
      title: 'footer.shop',
      menus: [
        { href: '/products', label: 'footer.allPrints' },
        { href: '/frames', label: 'footer.frames' },
        { href: designPath(inject(LanguageService).currentLanguageCode()), label: 'footer.yourDesign' },
      ],
    },
  ];
}
