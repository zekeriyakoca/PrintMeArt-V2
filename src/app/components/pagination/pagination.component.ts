import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, computed, effect, input, model, output } from '@angular/core';
import { isDesktopViewport } from '../../shared/device';

@Component({
  selector: 'app-pagination',
  imports: [TranslatePipe],
  templateUrl: './pagination.component.html',
  styleUrls: ['./pagination.component.scss'],
})
export class PaginationComponent {
  className = input<string>('');
  totalPages = input<number>(1);

  pageSize = model<number>(20);
  pageIndex = model<number>(0);
  paginationChanged = output<void>();

  private _initialized = false;

  /** Neighbouring page indexes shown left and right of the current page. */
  before = computed(() => this.range(Math.max(0, this.pageIndex() - this.reach()), this.pageIndex()));
  after = computed(() => this.range(this.pageIndex() + 1, Math.min(this.totalPages(), this.pageIndex() + 1 + this.reach())));
  progress = computed(() => (this.totalPages() > 0 ? ((this.pageIndex() + 1) / this.totalPages()) * 100 : 0));

  constructor() {
    effect(() => {
      this.pageIndex();
      this.pageSize();

      if (!this._initialized) {
        this._initialized = true;
        return; // skip initial run
      }

      this.paginationChanged.emit();
    });
  }

  setPageIndex(index: number) {
    if (index < 0 || index >= this.totalPages() || index === this.pageIndex()) return;
    this.pageIndex.set(index);
  }

  isFirst(): boolean {
    return this.pageIndex() <= 0;
  }

  isLast(): boolean {
    return this.pageIndex() + 1 >= this.totalPages();
  }

  pad(n: number): string {
    return String(n).padStart(2, '0');
  }

  private reach(): number {
    return isDesktopViewport() ? 3 : 1;
  }

  private range(from: number, to: number): number[] {
    return Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
  }
}
