import { Component, Injector, inject, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProductMetadata } from '../../models/product';
import { CommonApiService } from '../../services/api/common-api.service';
import { SizeOptions } from '../../shared/constants';
import { nextRender } from '../../shared/next-render';
import { NO_WHITE_BORDER, WhiteBorder, whiteBorderFromPreset } from '../../shared/white-border';
import { DesignSessionDirective } from './design-session.directive';

/** A page with a design on it, bound the way the purchase sidebar binds it */
@Component({
  imports: [DesignSessionDirective],
  template: `
    <ng-container
      appDesignSession
      [isOpen]="open()"
      imageUrl="https://example.test/artwork.jpg"
      [sizes]="sizes"
      [selectedSize]="size()"
      (selectedSizeChange)="size.set($event)"
      [frameName]="null"
      [(isMatIncluded)]="mat"
      [(whiteBorder)]="border"
      [metadata]="metadata"
    />
  `,
})
class PageComponent {
  readonly sizes = SizeOptions;
  readonly open = signal(false);
  readonly size = signal(SizeOptions.find((size) => size.name === '30x40')!);
  readonly mat = signal(false);
  readonly border = signal<WhiteBorder>(NO_WHITE_BORDER);
  // An upright artwork, like the sizes: the print opens upright
  readonly metadata = Object.assign(new ProductMetadata(), { OriginalImageWidth: '2000', OriginalImageHeight: '3000' });
  readonly session = viewChild.required(DesignSessionDirective);
  readonly injector = inject(Injector);
}

/**
 * The assistant's proposal, applied: what it places on the print goes in after the page's next render (nextRender),
 * as ProductPurchaseSidebarComponent.applyDecision does it. These are the two ways it went wrong when it went in
 * sooner: the design starting over for a new size wiped it, and an editor just opening took it for the design it
 * opened on.
 */
describe('A design placed for the customer', () => {
  let fixture: ComponentFixture<PageComponent>;
  let page: PageComponent;
  let session: DesignSessionDirective;
  const larger = SizeOptions.find((size) => size.name === '40x60')!;
  const globals = globalThis as { ngServerMode?: boolean };
  const serverMode = globals.ngServerMode;

  beforeEach(async () => {
    // The specs run without a browser, on Angular's server platform, where a page is rendered once and "after the
    // next render" never comes. Here the page has to render again and again, as it does in a browser
    globals.ngServerMode = false;
    TestBed.configureTestingModule({ providers: [{ provide: CommonApiService, useValue: {} }] });
    fixture = TestBed.createComponent(PageComponent);
    page = fixture.componentInstance;
    fixture.autoDetectChanges();
    await fixture.whenStable();
    session = page.session();
  });
  afterEach(() => (globals.ngServerMode = serverMode));

  it('opens the way a print does: covering, upright, centred', () => {
    expect([session.fitMode(), session.isLandscape(), session.scale(), session.panX(), session.panY()]).toEqual(['cover', false, 1, 0, 0]);
  });

  it('keeps what is placed with another size, once the page has rendered that size', async () => {
    page.size.set(larger);
    await nextRender(page.injector);
    session.arrange({ fit: 'contain', landscape: true, scale: 0.9, pan: { x: 0.1, y: -0.05 } });
    await nextRender(page.injector);

    expect(session.selectedSize()).toBe(larger);
    expect(session.fitMode()).toBe('contain');
    expect(session.isLandscape()).toBeTrue();
    expect(session.clampedScale()).toBeCloseTo(0.9, 5);
    expect([session.panX(), session.panY()]).toEqual([0.1, -0.05]);
  });

  it('would lose it when placed at once: the design starts over for the new size as the page renders it', async () => {
    page.size.set(larger);
    session.arrange({ fit: 'contain', landscape: true, scale: 0.9, pan: { x: 0.1, y: -0.05 } });
    await nextRender(page.injector);

    expect([session.fitMode(), session.isLandscape(), session.scale(), session.panX(), session.panY()]).toEqual(['cover', false, 1, 0, 0]);
  });

  it('asks to save what is placed as the editor opens, and has the white border on the page', async () => {
    const size = page.size();
    page.open.set(true);
    await nextRender(page.injector);
    session.arrange({ whiteBorder: whiteBorderFromPreset('classic', size.val1, size.val2), scale: 1.2 });
    await nextRender(page.injector);

    expect(page.border().presetId).toBe('classic');
    expect(session.clampedScale()).toBeCloseTo(1.2, 5);
    expect(session.hasUnsavedChanges()).toBeTrue();
    session.close();
    expect(session.showDiscardConfirm()).toBeTrue();
  });

  it('would never ask when placed at once: the editor takes it for the design it opened on', async () => {
    const size = page.size();
    page.open.set(true);
    session.arrange({ whiteBorder: whiteBorderFromPreset('classic', size.val1, size.val2), scale: 1.2 });
    await nextRender(page.injector);

    expect(session.hasUnsavedChanges()).toBeFalse();
  });
});
