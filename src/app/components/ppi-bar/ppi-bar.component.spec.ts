import { Component, signal } from '@angular/core';
import { APP_BASE_HREF } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { ProductMetadata } from '../../models/product';
import { SizeOptions } from '../../shared/constants';
import { PpiBarComponent } from './ppi-bar.component';

@Component({
  imports: [PpiBarComponent],
  template: `<div style="width: 40rem" class="@container"><app-ppi-bar [metadata]="metadata" [size]="size" [paperName]="paper()"></app-ppi-bar></div>`,
})
class HostComponent {
  metadata = Object.assign(new ProductMetadata(), { OriginalImageWidth: '6000', OriginalImageHeight: '8000' });
  size = SizeOptions[0];
  paper = signal('Premium Poster');
}

describe('PpiBarComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [{ provide: APP_BASE_HREF, useValue: '/nl/' }] }));

  it('names the chosen paper, not FineArt, on the badge', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Premium Poster');
    expect(text).not.toContain('FineArt');

    fixture.componentInstance.paper.set('Fine Art');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Fine Art');
  });
});
