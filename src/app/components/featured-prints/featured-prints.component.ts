import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, ElementRef, signal, viewChild } from '@angular/core';
import { ProductCardComponent } from '../product-card/product-card.component';
import { PaginatedListDto, ProductSimpleDto } from '../../models/product';
import { ApiService } from '../../services/api/api.service';
import { Router } from '@angular/router';
import { SectionTitleComponent } from '../section-title/section-title.component';

@Component({
  selector: 'app-featured-prints',
  imports: [TranslatePipe, ProductCardComponent, SectionTitleComponent],
  templateUrl: './featured-prints.component.html',
  styleUrls: ['./featured-prints.component.scss'],
  host: { '(window:resize)': 'updateArrows()' },
})
export class FeaturedPrintsComponent {
  products = signal<PaginatedListDto<ProductSimpleDto>>(
    {} as PaginatedListDto<ProductSimpleDto>,
  );

  private track = viewChild<ElementRef<HTMLElement>>('track');
  canPrev = signal(false);
  canNext = signal(false);

  constructor(
    private apiService: ApiService,
    private router: Router,
  ) {}

  ngOnInit() {
    this.apiService.getFeaturedProducts(5, 0).subscribe((data) => {
      this.products.set(data);
      setTimeout(() => this.updateArrows());
    });
  }

  /** Moves the slider by one card */
  scroll(direction: 1 | -1) {
    const el = this.track()?.nativeElement;
    const card = el?.firstElementChild as HTMLElement | null;
    if (!el || !card) return;
    el.scrollBy({ left: direction * (card.offsetWidth + 16), behavior: 'smooth' });
  }

  updateArrows() {
    const el = this.track()?.nativeElement;
    if (!el) return;
    this.canPrev.set(el.scrollLeft > 4);
    this.canNext.set(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }

  goToProductListPage() {
    this.router.navigate(['/products']);
  }
}
