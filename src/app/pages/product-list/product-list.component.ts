import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { afterNextRender, afterRenderEffect, AfterViewInit, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, OnInit, signal, ViewChild } from '@angular/core';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProductCardComponent } from '../../components/product-card/product-card.component';
import { ProductGalleryCardComponent } from '../../components/product-gallery-card/product-gallery-card.component';
import { ArtRequestCardComponent } from '../../components/art-request-card/art-request-card.component';
import { ArtRequestEmptyComponent } from '../../components/art-request-empty/art-request-empty.component';
import { ApiService } from '../../services/api/api.service';
import { FilterGroupDto, PaginatedListDto, ProductFilterRequestDto, ProductSimpleDto, ProductTags } from '../../models/product';
import { combineLatest, takeUntil } from 'rxjs';
import { BasePageComponent } from '../basePageComponent';
import { mapColorToHex } from '../../shared/utils';
import { DEFAULT_DESKTOP_MIN_WIDTH_PX, isDesktopViewport } from '../../shared/device';
import { INTRO_IMAGES } from '../../shared/intro-images';

import { FormsModule } from '@angular/forms';
import { IconComponent } from '../../components/shared/icon/icon.component';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { SeoService, summary } from '../../services/seo/seo.service';
import { TranslationService } from '../../services/i18n/translation.service';
import { LanguageService } from '../../services/i18n/language.service';
import { artRequestPath, ASKED_STATE } from '../../shared/art-request-path';
import { CATEGORY_SLUGS, categoryBySlug, categoryPath, listingLink } from '../../shared/category-path';
import { LinkPipe } from '../../shared/link.pipe';
import { listingImage } from '../../shared/listing-images';
import { AssistantService } from '../../services/assistant/assistant.service';
import { AssistantLostDirective } from '../../services/assistant/assistant-lost.directive';
import { FindMyArtComponent } from '../../components/find-my-art/find-my-art.component';
import type { ListState } from '../../assistant/find-my-art';

/** One row of the filter sidebar: a category, artist, museum or collection */
interface SidebarOption {
  name: string;
  label: string;
  selected: boolean;
  /** Where the row leads: the list narrowed to it, or without it when it is the one selected */
  link: string;
  image: string | undefined;
}

interface SidebarGroup {
  name: string;
  label: string;
  /** Ties the heading button to the body it opens */
  bodyId: string;
  isCategory: boolean;
  expanded: boolean;
  /** The rows on show: all of a category group, else the first few, the matches of a search, or all */
  options: SidebarOption[];
  total: number;
  selected: SidebarOption | undefined;
  /** A category group's own row ("view all"); an attribute group has none */
  all: SidebarOption | undefined;
  searchable: boolean;
  term: string;
  /** Whether the list can be opened up or folded back, and which of the two it is now */
  foldable: boolean;
  showingAll: boolean;
  /** Long enough to scroll inside the sidebar */
  scrolls: boolean;
}

/** Rows a long group shows before "show all" */
const FOLDED_OPTIONS = 8;

@Component({
  selector: 'app-product-list',
  imports: [TranslatePipe, LinkPipe, RouterLink, NgTemplateOutlet, ProductCardComponent, ProductGalleryCardComponent, ArtRequestCardComponent, ArtRequestEmptyComponent, FormsModule, IconComponent, PaginationComponent, FindMyArtComponent, AssistantLostDirective],
  templateUrl: './product-list.component.html',
  styleUrl: './product-list.component.scss',
  host: { '(document:keydown.escape)': 'closeFilterSheet()' },
})
export class ProductListComponent extends BasePageComponent implements OnInit, AfterViewInit {
  @ViewChild('searchInput') searchInput!: ElementRef<HTMLInputElement>;
  products = signal<PaginatedListDto<ProductSimpleDto>>({} as PaginatedListDto<ProductSimpleDto>);
  // 40 prints per page everywhere: the server can't tell the screen size, and a different count in the
  // browser would rebalance the gallery columns right after load
  private readonly defaultPageSize = 40;
  selectedFilterOptions = signal<ProductFilterRequestDto>({
    pageSize: this.defaultPageSize,
    pageIndex: 0,
  });
  filterOptions = signal<FilterGroupDto[]>([]);
  filterSearchTerms = signal<Record<string, string>>({});
  expandedGroups = signal<Set<string>>(new Set());
  /** The long groups opened up with "show all" */
  unfoldedGroups = signal<Set<string>>(new Set());
  // Filters open by default on desktop (the server renders that too); phones close them as the page is taken over
  hideFilters = signal<boolean>(false);
  // Three-column gallery by default: it keeps the catalog order, so the server-rendered page and the browser agree
  viewMode = signal<'grid' | 'gallery-1' | 'gallery-2' | 'gallery-3'>('gallery-3');
  // The saved view lives in the browser; it is applied once the server-rendered page is taken over
  private readonly restoreViewMode = afterNextRender(() => {
    const saved = localStorage.getItem('viewMode') as 'grid' | 'gallery-1' | 'gallery-2' | 'gallery-3' | null;
    if (saved) this.viewMode.set(saved);
  });

  setViewMode(mode: 'grid' | 'gallery-1' | 'gallery-2' | 'gallery-3') {
    this.viewMode.set(mode);
    localStorage.setItem('viewMode', mode);
  }

  activeFilters = computed(() => {
    const filters = this.selectedFilterOptions();
    const chips: { type: string; name: string; colorClass: string }[] = [];
    if (filters.categoryName) {
      chips.push({
        type: 'categories',
        name: filters.categoryName,
        colorClass: 'bg-[#eef1f8] text-[#384f8c] hover:bg-[#e3e8f4]',
      });
    }
    if (filters.attributeName) {
      chips.push({
        type: 'attributes',
        name: filters.attributeName,
        colorClass: 'bg-stone-100 text-stone-700 hover:bg-stone-200',
      });
    }
    return chips;
  });

  /** The category, artist, museum or collection the list is narrowed to; it gets a heading of its own */
  named = computed(() => this.selectedFilterOptions().categoryName ?? this.selectedFilterOptions().attributeName);
  namedGroup = computed(() => {
    const group = this.filterOptions().find((g) => g.options.some((o) => o.name === this.named()));
    return group ? this.getFilterGroupName(group.name) : undefined;
  });
  /** The introduction of the category, artist, museum or collection, where there is one */
  namedText = signal<string | undefined>(undefined);
  namedImage = computed(() => INTRO_IMAGES[this.named() ?? '']);
  @ViewChild('intro') intro?: ElementRef<HTMLElement>;
  introExpanded = signal(false);
  /** Whether the clamped introduction hides text, so it needs a read more button */
  introOverflows = signal(false);
  private readonly measureIntro = afterRenderEffect(() => {
    this.namedText();
    if (this.introExpanded()) return;
    const el = this.intro?.nativeElement;
    this.introOverflows.set(!!el && el.scrollHeight > el.clientHeight + 1);
  });

  isOptionSelected(optionName: string): boolean {
    const f = this.selectedFilterOptions();
    return f.categoryName === optionName || f.attributeName === optionName || f.optionName === optionName;
  }

  private readonly seo = inject(SeoService);
  /** The page to ask for an artwork that is not in the shop; the router adds the language itself */
  readonly artRequestLink = artRequestPath(inject(LanguageService).currentLanguageCode());
  private readonly i18n = inject(TranslationService);

  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild('filterPanel') filterPanel?: ElementRef<HTMLElement>;
  @ViewChild('filterToggle') filterToggle?: ElementRef<HTMLButtonElement>;
  /** Below the desktop width the filters are a sheet that slides up over the page; the server renders the desktop column */
  private readonly desktop = signal(true);
  private readonly watchViewport = afterNextRender(() => {
    const query = window.matchMedia(`(min-width: ${DEFAULT_DESKTOP_MIN_WIDTH_PX}px)`);
    const update = () => this.desktop.set(query.matches);
    update();
    query.addEventListener('change', update);
    this.destroyRef.onDestroy(() => {
      query.removeEventListener('change', update);
      this.document.documentElement.style.overflow = '';
    });
  });
  filterSheetOpen = computed(() => !this.desktop() && !this.hideFilters());
  /** The page behind the open sheet stays where it is */
  private readonly lockPage = effect(() => {
    this.document.documentElement.style.overflow = this.filterSheetOpen() ? 'hidden' : '';
  });

  toggleFilters() {
    this.hideFilters.set(!this.hideFilters());
    if (this.desktop()) return;
    // Into the sheet as it opens, back to the button as it closes
    const open = !this.hideFilters();
    afterNextRender(() => (open ? this.filterPanel : this.filterToggle)?.nativeElement.focus(), { injector: this.injector });
  }

  closeFilterSheet() {
    if (this.filterSheetOpen()) this.toggleFilters();
  }

  /** Tab stays inside the open sheet */
  keepFocusInSheet(event: Event) {
    const panel = this.filterPanel?.nativeElement;
    if (!panel || !this.filterSheetOpen() || !(event instanceof KeyboardEvent)) return;
    const stops = Array.from(panel.querySelectorAll<HTMLElement>('a[href], button, input')).filter((el) => !el.closest('[inert]') && el.offsetParent !== null);
    const first = stops[0];
    const last = stops[stops.length - 1];
    const active = this.document.activeElement;
    if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  /** The filter groups as the sidebar shows them: translated, with a link and a picture per row */
  sidebarGroups = computed<SidebarGroup[]>(() => {
    const expanded = this.expandedGroups();
    const unfolded = this.unfoldedGroups();
    const terms = this.filterSearchTerms();
    return this.filterOptions().map((group, index) => {
      const isCategory = group.groupType !== 'Attributes';
      const row = (name: string, label = this.i18n.t('name.' + name)): SidebarOption => {
        const selected = this.isOptionSelected(name);
        return {
          name,
          label,
          selected,
          link: this.optionLink(group.groupType, selected ? undefined : name),
          image: listingImage(name),
        };
      };
      const rows = group.options.map((option) => row(option.name));
      const all = isCategory ? row(group.name, this.i18n.t('list.viewAll')) : undefined;
      const selected = rows.find((option) => option.selected) ?? (all?.selected ? all : undefined);
      const term = (terms[group.name] ?? '').trim().toLowerCase();
      const foldable = !isCategory && rows.length > FOLDED_OPTIONS;
      const showingAll = unfolded.has(group.name);
      let options = rows;
      if (term) {
        options = rows.filter((option) => option.label.toLowerCase().includes(term) || option.name.toLowerCase().includes(term));
      } else if (foldable && !showingAll) {
        // The selected row stays in sight even when it sits further down the list
        const first = rows.slice(0, FOLDED_OPTIONS);
        options = !selected || first.includes(selected) ? first : [selected, ...first.slice(0, FOLDED_OPTIONS - 1)];
      }
      return {
        name: group.name,
        label: this.i18n.t('name.' + this.getFilterGroupName(group.name)),
        bodyId: 'filter-group-' + index,
        isCategory,
        expanded: expanded.has(group.name),
        options,
        total: rows.length,
        selected,
        all,
        searchable: foldable,
        term: terms[group.name] ?? '',
        foldable: foldable && !term,
        showingAll,
        scrolls: foldable && (showingAll || !!term),
      };
    });
  });

  /** The address selectOption() would go to, so a row can be a real link */
  private optionLink(groupType: string, optionName: string | undefined): string {
    return listingLink(this.i18n.language, { [this.getFilterKey(groupType)]: optionName });
  }

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private apiService: ApiService,
    private analytics: AnalyticsService,
  ) {
    super();
  }

  /**
   * "Describe what you are looking for": the AI assistant that searches the prints by meaning. Its entries show only
   * once the browser has heard it is there (never in the server's page), and its panel is fetched when first opened
   */
  private readonly assistant = inject(AssistantService);
  readonly findAvailable = computed(() => this.assistant.available('find-my-art'));
  private readonly askAssistant = afterNextRender(() => {
    const ask = () => void this.assistant.isAvailable('find-my-art');
    // After the list itself: the entry is an extra
    if (typeof requestIdleCallback === 'function') requestIdleCallback(ask, { timeout: 4000 });
    else setTimeout(ask, 1500);
  });
  readonly findWanted = signal(false);
  readonly findOpen = signal(false);
  readonly findSource = signal<'search' | 'empty'>('search');
  /** The search that found nothing, as a draft in the panel's box; nothing is sent until the visitor sends it */
  readonly findSeed = signal('');

  openFind(source: 'search' | 'empty') {
    this.findSource.set(source);
    this.findSeed.set(source === 'empty' ? (this.selectedFilterOptions().searchTerm?.trim() ?? '') : '');
    this.findWanted.set(true);
    this.findOpen.set(true);
  }

  /** The list as it is searched and narrowed now, in the visitor's words, for the assistant */
  readonly listState = (): ListState => {
    const filters = this.selectedFilterOptions();
    const named = (name: string) => this.i18n.t('name.' + name);
    const group = this.namedGroup();
    return {
      language: this.i18n.language,
      searchTerm: filters.searchTerm,
      category: filters.categoryName ? named(filters.categoryName) : undefined,
      filter: filters.attributeName ? { group: group ? named(group) : '', name: named(filters.attributeName) } : undefined,
      option: filters.optionName ? named(filters.optionName) : undefined,
      resultCount: this.products().count,
    };
  };

  /** Set on a category's own page (/categorie/landschap), which describes itself as that category */
  categoryPage = signal(false);


  /** What stands in the search field goes along to the request page, which opens with it filled in */
  artRequestState(): Record<string, string> | undefined {
    const asked = this.selectedFilterOptions().searchTerm?.trim();
    return asked ? { [ASKED_STATE]: asked } : undefined;
  }
  ngOnInit() {
    combineLatest([this.route.paramMap, this.route.queryParamMap]).pipe(takeUntil(this.ngUnsubscribe)).subscribe(([path, params]) => {
      const slug = path.get('categorySlug');
      const categoryName = (slug ? categoryBySlug(slug) : params.get('categoryName')) || undefined;
      this.categoryPage.set(!!slug);
      // A link to the catalog filtered to just one category moves to that category's own page
      const clean = listingLink(this.i18n.language, Object.fromEntries(params.keys.map((key) => [key, params.get(key) ?? undefined])));
      if (!slug && categoryName && !clean.startsWith('/products')) {
        this.router.navigateByUrl(clean, { replaceUrl: true });
        return;
      }
      const attributeName = params.get('attributeName') || undefined;
      const optionName = params.get('optionName') || undefined;
      const tagsParam = params.get('tags');
      const tags = tagsParam != null ? (+tagsParam as ProductTags) : undefined;

      this.selectedFilterOptions.set({
        pageSize: this.defaultPageSize,
        pageIndex: +(params.get('pageIndex') ?? 0),
        categoryName,
        attributeName,
        optionName,
        searchTerm: params.get('searchTerm') || undefined,
        tags,
      });
      // On the server there is no screen yet: keep the desktop default (the sheet stays shut by CSS there)
      if (typeof window !== 'undefined' && !isDesktopViewport()) {
        this.hideFilters.set(true);
      } else if (categoryName || attributeName || optionName) {
        this.hideFilters.set(false);
      }

      this.fetchProductsWithFilters();
    });

    this.fetchFilterOptions();
  }

  ngAfterViewInit() {
    if (this.route.snapshot.fragment === 'search') {
      this.searchInput.nativeElement.focus();
    }
  }

  fetchFilterOptions() {
    this.apiService.getFilterOptions().subscribe((filterOptions) => {
      const onlyCategoryOptions = filterOptions.filter((o) => o.groupType.toLowerCase().includes('categories'));

      const onlyAttributeOptions = filterOptions.filter((o) => o.groupType.toLowerCase().includes('attributes')).filter((o) => o.name.trim().toLowerCase() !== 'image quality');

      this.filterOptions.set([...(onlyCategoryOptions ?? []), ...(onlyAttributeOptions ?? [])]);

      // Open from the start: the first category group, and the group of whatever the list is narrowed to
      const open = this.filterOptions()
        .filter((group, index) => index === 0 || this.isOptionSelected(group.name) || group.options.some((o) => this.isOptionSelected(o.name)))
        .map((group) => group.name);
      this.expandedGroups.update((prev) => new Set([...prev, ...open]));
    });
  }

  private getFilterKey(groupType: string): keyof ProductFilterRequestDto {
    if (groupType.toLowerCase().includes('categories')) return 'categoryName';
    if (groupType.toLowerCase().includes('attributes')) return 'attributeName';
    return 'optionName';
  }

  selectOption(groupType: string, optionName: string) {
    const key = this.getFilterKey(groupType);
    const current = this.selectedFilterOptions();
    const newFilters: ProductFilterRequestDto = {
      pageSize: current.pageSize,
      pageIndex: 0,
      [key]: current[key] === optionName ? undefined : optionName,
    };
    this.navigateWithFilters(newFilters);
  }

  resetFilters() {
    const current = this.selectedFilterOptions();
    this.navigateWithFilters({
      pageSize: current.pageSize,
      pageIndex: 0,
      searchTerm: current.searchTerm,
    });
  }

  private navigateWithFilters(filters: ProductFilterRequestDto) {
    const queryParams: Record<string, string | number | undefined> = {};
    if (filters.pageIndex) queryParams['pageIndex'] = filters.pageIndex;
    if (filters.pageSize !== this.defaultPageSize) queryParams['pageSize'] = filters.pageSize;
    if (filters.categoryName) queryParams['categoryName'] = filters.categoryName;
    if (filters.attributeName) queryParams['attributeName'] = filters.attributeName;
    if (filters.optionName) queryParams['optionName'] = filters.optionName;
    if (filters.searchTerm) queryParams['searchTerm'] = filters.searchTerm;
    if (filters.tags !== undefined) queryParams['tags'] = filters.tags;
    // A bare category filter is that category's page; anything else is the filtered catalog
    this.router.navigateByUrl(listingLink(this.i18n.language, queryParams));
  }

  fetchProductsWithFilters() {
    this.apiService.getFilteredProducts(this.selectedFilterOptions()).subscribe((products) => {
      if (products?.data) {
        this.products.set(products);
        this.describeNamed(products.data[0]?.id);
        const filters = this.selectedFilterOptions();
        this.analytics.trackProductListViewed(
          {
            category_name: filters.categoryName,
            attribute_name: filters.attributeName,
            option_name: filters.optionName,
            search_term: filters.searchTerm,
            tags: filters.tags,
            result_count: products.count,
          },
          products.data,
        );
        // Here rather than on submit, so the result count is known and a search from the header counts too
        const term = filters.searchTerm?.trim() ?? '';
        if (term && term !== this.lastTrackedSearch) {
          this.analytics.trackSearch(term, products.count);
        }
        this.lastTrackedSearch = term;
      }
    });
  }

  /** The search term last reported, so paging through its results doesn't count again */
  private lastTrackedSearch = '';

  search(): void {
    const current = this.selectedFilterOptions();
    this.navigateWithFilters({
      pageIndex: 0,
      pageSize: current.pageSize,
      searchTerm: current.searchTerm,
    });
  }

  onPaginationChanged(): void {
    this.navigateWithFilters(this.selectedFilterOptions());
  }

  toggleGroup(groupName: string): void {
    this.expandedGroups.update((prev) => {
      const next = new Set(prev);
      if (next.has(groupName)) {
        next.delete(groupName);
      } else {
        next.add(groupName);
      }
      return next;
    });
  }

  toggleUnfolded(groupName: string): void {
    this.unfoldedGroups.update((prev) => {
      const next = new Set(prev);
      if (!next.delete(groupName)) next.add(groupName);
      return next;
    });
  }

  getFilterGroupName(name: string) {
    if (name.toLowerCase() == 'origin') {
      return 'Museum';
    }
    return name;
  }

  isGroupExpanded(groupName: string): boolean {
    return this.expandedGroups().has(groupName);
  }

  updateFilterSearch(groupName: string, term: string): void {
    this.filterSearchTerms.update((prev) => ({ ...prev, [groupName]: term }));
  }

  mapColorToHex(color: string): string {
    return mapColorToHex(color);
  }

  /** A category, museum or artist page gets its own title; the plain catalog the general one. */
  /**
   * A category's introduction is in the dictionary (intro.<name>); an attribute's description comes
   * with the products that carry it, so it is read from the first one
   */
  private describeNamed(firstProductId: number | undefined) {
    const { categoryName, attributeName: attribute } = this.selectedFilterOptions();
    this.introExpanded.set(false);
    this.namedText.set(categoryName ? this.i18n.find('intro.' + categoryName) : undefined);
    if (categoryName || !attribute || !firstProductId) return this.describeForSearch();
    this.apiService.getProductById(String(firstProductId)).subscribe((product) => {
      const details = product.attributeDetails?.find((a) => a.name === attribute);
      this.namedText.set((this.i18n.language !== 'en' && details?.metadata?.[`Description_${this.i18n.language}`]) || details?.description || undefined);
      this.describeForSearch();
    });
  }

  private describeForSearch() {
    if (this.categoryPage()) return this.describeCategory();
    const name = this.named() ?? this.selectedFilterOptions().searchTerm;
    const shown = name ? this.i18n.t('name.' + name) : undefined;
    const description = this.namedText() ?? (shown ? this.i18n.t('seo.catalog.namedDescription', { name: shown }) : this.i18n.t('seo.catalog.description'));
    const filters = this.selectedFilterOptions();
    // A list narrowed twice (a museum within a category), by an option or by a tag repeats the title and heading of
    // a page that has its own address; search engines follow its links but do not list it
    const narrowedTwice = (!!filters.categoryName && !!filters.attributeName) || !!filters.optionName || filters.tags !== undefined;
    this.seo.setPage({
      title: shown ? this.i18n.t('seo.catalog.namedTitle', { name: shown }) : this.i18n.t('seo.catalog.title'),
      description: summary(description),
      structuredData: this.named()
        ? [{ '@type': 'CollectionPage', name: shown, description, numberOfItems: this.products().count }, ...(narrowedTwice ? [] : [this.breadcrumbs(shown!)])]
        : [],
      // A list without prints (an old or mistyped filter) is not worth a place in search results
      noindex: !this.products().count || narrowedTwice,
    });
  }

  /** Home › All art prints › this museum or collection; a category, with its own address, sits directly under home */
  private breadcrumbs(name: string, categoryPath?: string): object {
    const language = this.i18n.language;
    const steps: { name: string; path?: string }[] = [
      { name: 'PrintMeArt', path: '/' },
      categoryPath ? { name, path: categoryPath } : { name: this.i18n.t('seo.catalog.title'), path: '/products' },
      ...(categoryPath ? [] : [{ name }]),
    ];
    return {
      '@type': 'BreadcrumbList',
      itemListElement: steps.map((step, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: step.name,
        // The last step of a filtered list is the page itself and needs no address
        ...(step.path ? { item: this.seo.absoluteUrl(language, step.path) } : {}),
      })),
    };
  }

  /** A category's own page: a title and description of its own, and the same page in the other language */
  private describeCategory() {
    const name = this.selectedFilterOptions().categoryName!;
    const shown = this.i18n.t('name.' + name);
    const page = this.selectedFilterOptions().pageIndex;
    const paths = Object.fromEntries(
      Object.keys(CATEGORY_SLUGS[name]).map((language) => [language, categoryPath(language, name)! + (page ? `?pageIndex=${page}` : '')]),
    );
    // A category that people search for in words of their own has its own texts; the others share one pattern
    const text = (key: 'title' | 'description') =>
      this.i18n.find(`seo.category.own.${name}.${key}`) ?? this.i18n.t(`seo.category.${key}`, { name: shown });
    const description = text('description');
    this.seo.setPage({
      title: text('title'),
      description: summary(description),
      path: paths[this.i18n.language],
      paths,
      noindex: !this.products().count,
      structuredData: [
        { '@type': 'CollectionPage', name: shown, description: this.namedText() ?? description, numberOfItems: this.products().count, inLanguage: this.i18n.language },
        this.breadcrumbs(shown, categoryPath(this.i18n.language, name)!),
      ],
    });
  }

}
