import { APP_BASE_HREF } from '@angular/common';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CommonApiService } from '../../services/api/common-api.service';
import { TranslationService } from '../../services/i18n/translation.service';
import { newStyle } from '../../shared/design-styles';
import { NO_WHITE_BORDER, WhiteBorder } from '../../shared/white-border';
import { DesignSessionDirective } from './design-session.directive';
import { ProductPreviewComponent } from './product-preview.component';

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

@Component({
  imports: [DesignSessionDirective, ProductPreviewComponent],
  template: `<ng-container appDesignSession [isOpen]="true" [imageUrl]="url" [sizes]="[size]" [selectedSize]="size" [metadata]="metadata" [(whiteBorder)]="border"><app-product-preview></app-product-preview></ng-container>`,
})
class Host {
  url = PIXEL;
  size = { id: 1, name: '90x70', val1: 90, val2: 70 };
  /** A photo of 3:2 */
  metadata = { OriginalImageWidth: '3000', OriginalImageHeight: '2000' } as never;
  border = signal<WhiteBorder>(NO_WHITE_BORDER);
}

for (const [language, point] of [['en', '.'], ['nl', ',']]) {
  describe(`ProductPreviewComponent guides (${language})`, () => {
    let fixture: ComponentFixture<Host>;
    let editor: ProductPreviewComponent;
    const cm = (value: string) => `${value.replace('.', point)} cm`;
    /** The marks' lengths by side, as they read on screen */
    const marks = () => {
      fixture.detectChanges();
      const all = [...document.querySelectorAll('.guide-mark')];
      return Object.fromEntries(all.map((mark) => [mark.classList[1], mark.querySelector('.guide-chip')!.lastChild!.textContent!.trim()]));
    };
    const sizes = () => document.querySelector('.guide-size .guide-chip')?.textContent?.trim();

    beforeEach(async () => {
      TestBed.configureTestingModule({
        imports: [Host],
        providers: [{ provide: APP_BASE_HREF, useValue: `/${language}/` }, provideRouter([]), { provide: CommonApiService, useValue: jasmine.createSpyObj('CommonApiService', ['uploadImage']) }],
      });
      await TestBed.inject(TranslationService).load();
      fixture = TestBed.createComponent(Host);
      fixture.detectChanges();
      editor = fixture.debugElement.query((el) => el.componentInstance instanceof ProductPreviewComponent).componentInstance;
    });
    afterEach(() => fixture.destroy());

    it('shows nothing until the guides are on', () => {
      expect(marks()).toEqual({});
      expect(sizes()).toBeUndefined();
    });

    it('measures the blank paper of a style on every side, and the picture', () => {
      editor.showGuides.set(true);
      editor.d.pickStyle(newStyle('grid', null));
      expect(marks()).toEqual({ left: cm('4.3'), top: cm('4.3'), right: cm('4.3'), bottom: cm('12.4') });
      expect(sizes()).toContain(`90 × 70 cm`);
      expect(sizes()).toContain(`81${point}5 × 53${point}4 cm`);
      expect(document.querySelector('.guide-mark .sr-only')?.textContent).toBe(language === 'en' ? 'Left margin' : 'Marge links');
    });

    it('measures a white border without a style, and leaves out a side with no blank paper', () => {
      editor.showGuides.set(true);
      expect(marks()).toEqual({});
      fixture.componentInstance.border.set({ presetId: null, xCm: 9.5, yCm: 5 });
      expect(marks()).toEqual({ left: cm('9.5'), top: cm('5'), right: cm('9.5'), bottom: cm('5') });
      // The picture at 70% and moved up: more paper shows under it than the border alone
      editor.d.scale.set(0.7);
      editor.d.panY.set(-0.1);
      expect(marks()).toEqual({ left: cm('9.5'), top: cm('5'), right: cm('9.5'), bottom: cm('17.5') });
    });
  });
}
