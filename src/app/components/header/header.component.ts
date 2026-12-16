import { RouterLink } from '@angular/router';
import { LinkPipe } from '../../shared/link.pipe';
import { categoryLink } from '../../shared/category-path';
import { ListingPipe } from '../../shared/listing.pipe';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { ApiService } from './../../services/api/api.service';
import { Component, computed, DestroyRef, effect, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { ScrollLockService } from '../../services/scroll-lock/scroll-lock.service';
import { LanguageService } from '../../services/i18n/language.service';
import { BaseAppComponent } from '../baseAppComponent';
import { NavigationStart, Router } from '@angular/router';
import { CartService } from '../../services/cart/cart.service';
import { toObservable } from '@angular/core/rxjs-interop';
import { takeUntil } from 'rxjs';
import { CategoryDto } from '../../models/category';
import { UserMenuComponent } from '../user-menu/user-menu.component';
import { IconComponent } from '../shared/icon/icon.component';
import { LanguageDropdownComponent } from '../language-dropdown/language-dropdown.component';
import { artistPath } from '../../shared/artist-path';
import { designPath } from '../../shared/design-path';
import { INTRO_IMAGES } from '../../shared/intro-images';
import { localCategoryImage } from '../../shared/listing-images';
import { paperPath } from '../../papers/papers';
import { guidePath } from '../../guides/guides';

type MegaMenu = 'prints' | 'collections';

interface MenuCategory {
  category: CategoryDto;
  image: string | undefined;
}

interface MenuGroup {
  category: CategoryDto;
  /** Large picture tiles for a long group, a list with small thumbnails for a short one */
  tiles: boolean;
  children: MenuCategory[];
}

interface CollectionItem {
  name: string;
  href: string;
  image?: string;
  /** Shown in place of a picture when the collection has none */
  icon?: string;
}

interface WorkMenuItem {
  href: string;
  /** Translation keys */
  title: string;
  text: string;
  icon: string;
}

/** Long enough to move the mouse from the link down into the panel */
const WORK_MENU_CLOSE_DELAY = 180;

interface CollectionGroup {
  name: string;
  href: string;
  items: CollectionItem[];
}

@Component({
  selector: 'app-header',
  imports: [RouterLink, LinkPipe, ListingPipe, TranslatePipe, UserMenuComponent, IconComponent, LanguageDropdownComponent],
  standalone: true,
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
})
export class HeaderComponent extends BaseAppComponent {
  totalItemCountInCart = signal<number>(0);
  activeDropdown: string | null = null;
  isMobileMenuOpen = signal<boolean>(false);
  categories = signal<CategoryDto[]>([]);

  // Get the "Prints" parent category's child categories for the mega menu
  printCategories = computed(() => {
    const prints = this.categories().find((c) => c.slug === 'prints');
    return prints?.childCategories ?? [];
  });

  isWideCategory(category: CategoryDto): boolean {
    return (category.childCategories?.length ?? 0) > 5;
  }

  /** The Prints groups with a picture per category: tiles for a long group, a thumbnail list for a short one */
  printMenu = computed<MenuGroup[]>(() =>
    this.printCategories().map((category) => {
      const tiles = this.isWideCategory(category);
      return {
        category,
        tiles,
        children: (category.childCategories ?? []).map((child) => ({
          category: child,
          image: tiles ? this.tileImage(child) : INTRO_IMAGES[child.name] || child.imageUrl || undefined,
        })),
      };
    }),
  );

  /** A mega menu's pictures load the first time it opens, not with every page */
  readonly openedMenus = signal<Partial<Record<MegaMenu, boolean>>>({});

  private tileImage(category: CategoryDto): string | undefined {
    return localCategoryImage(category.slug) ?? (category.imageUrl || INTRO_IMAGES[category.name] || undefined);
  }

  private readonly lang = inject(LanguageService).currentLanguageCode();
  /** The router adds the language itself */
  readonly designLink = designPath(this.lang);
  readonly artistsIndex = artistPath(this.lang);

  readonly collectionGroups: CollectionGroup[] = [
    {
      name: 'nav.picks',
      href: '/collections#picks',
      items: [
        { name: 'nav.editorsPicks', href: '/products?tags=8', icon: 'sparkles' },
        { name: 'nav.spotlight', href: '/products?tags=2', icon: 'eye' },
        { name: 'nav.classics', href: '/products?attributeName=Classics', image: INTRO_IMAGES['Classics'] },
        { name: 'nav.dutchMasters', href: categoryLink(this.lang, 'Dutch Masters'), image: INTRO_IMAGES['Dutch Masters'] },
        { name: 'nav.vanGogh', href: artistPath(this.lang, 'vincent-van-gogh'), image: INTRO_IMAGES['Vincent van Gogh'] },
      ],
    },
    {
      name: 'nav.museums',
      href: '/collections#museums',
      items: [
        { name: 'Rijksmuseum', href: '/products?attributeName=Rijksmuseum', image: INTRO_IMAGES['Rijksmuseum'] },
        { name: 'The Met', href: '/products?attributeName=Metropolitan%20Museum%20of%20Art', image: INTRO_IMAGES['Metropolitan Museum of Art'] },
        { name: 'Art Institute of Chicago', href: '/products?attributeName=Art%20Institute%20of%20Chicago', image: INTRO_IMAGES['Art Institute of Chicago'] },
        { name: 'National Gallery of Art', href: '/products?attributeName=National%20Gallery%20of%20Art', image: INTRO_IMAGES['National Gallery of Art'] },
        { name: 'Birmingham Museums', href: '/products?attributeName=Birmingham%20Museums%20Trust', image: INTRO_IMAGES['Birmingham Museums Trust'] },
        { name: 'Cleveland Museum of Art', href: '/products?attributeName=Cleveland%20Museum%20of%20Art', image: INTRO_IMAGES['Cleveland Museum of Art'] },
        { name: 'Te Papa', href: '/products?attributeName=Museum%20of%20New%20Zealand%20Te%20Papa%20Tongarewa', image: INTRO_IMAGES['Museum of New Zealand Te Papa Tongarewa'] },
      ],
    },
    {
      name: 'nav.masters',
      href: artistPath(this.lang),
      items: [
        { name: 'Claude Monet', href: artistPath(this.lang, 'claude-monet'), image: INTRO_IMAGES['Claude Monet'] },
        { name: 'Vincent van Gogh', href: artistPath(this.lang, 'vincent-van-gogh'), image: INTRO_IMAGES['Vincent van Gogh'] },
        { name: 'Camille Pissarro', href: artistPath(this.lang, 'camille-pissarro'), image: INTRO_IMAGES['Camille Pissarro'] },
        { name: 'Alfred Sisley', href: artistPath(this.lang, 'alfred-sisley'), image: INTRO_IMAGES['Alfred Sisley'] },
        { name: 'Pierre-Auguste Renoir', href: artistPath(this.lang, 'pierre-auguste-renoir'), image: INTRO_IMAGES['Pierre-Auguste Renoir'] },
        { name: 'J.M.W. Turner', href: artistPath(this.lang, 'j-m-w-turner'), image: INTRO_IMAGES['J. M. W. Turner'] },
        { name: 'John Singer Sargent', href: '/products?attributeName=John%20Singer%20Sargent', image: INTRO_IMAGES['John Singer Sargent'] },
      ],
    },
    {
      name: 'nav.styles',
      href: '/collections#styles',
      items: [
        { name: 'Renaissance', href: '/products?attributeName=Renaissance', image: INTRO_IMAGES['Renaissance'] },
        { name: 'nav.romanticism', href: '/products?attributeName=Romanticism', image: INTRO_IMAGES['Romanticism'] },
        { name: 'nav.impressionism', href: '/products?attributeName=Impressionism', image: INTRO_IMAGES['Impressionism'] },
        { name: 'nav.postImpressionism', href: '/products?attributeName=Post-Impressionism', image: INTRO_IMAGES['Post-Impressionism'] },
        { name: 'nav.realism', href: '/products?attributeName=Realism', image: INTRO_IMAGES['Realism'] },
        { name: 'Art Nouveau', href: '/products?attributeName=Art%20Nouveau', image: INTRO_IMAGES['Art Nouveau'] },
      ],
    },
  ];

  /** The pages behind "How we work", in the desktop panel and the mobile group */
  readonly workMenu: WorkMenuItem[] = [
    { href: '/how-we-work', title: 'footer.howWeWork', text: 'headerMenu.howWeWork', icon: 'frame' },
    { href: '/print-process', title: 'footer.printProcess', text: 'headerMenu.printProcess', icon: 'palette' },
    { href: '/why-us', title: 'footer.whyUs', text: 'headerMenu.whyUs', icon: 'badge' },
    { href: paperPath(this.lang), title: 'footer.papers', text: 'headerMenu.papers', icon: 'paper' },
    { href: guidePath(this.lang), title: 'footer.guides', text: 'headerMenu.guides', icon: 'document' },
  ];
  readonly workMenuOpen = signal(false);
  readonly mobileWorkMenuOpen = signal(false);
  readonly mobileLanguageMenuOpen = signal(false);
  private readonly workMenuItem = viewChild<ElementRef<HTMLElement>>('workMenuItem');
  private readonly workMenuButton = viewChild<ElementRef<HTMLElement>>('workMenuButton');
  private workMenuHovered = false;
  private workMenuCloseTimer: ReturnType<typeof setTimeout> | null = null;

  readonly languageService = inject(LanguageService);

  // The page behind stays still while the mobile menu is open
  private readonly scrollLock = inject(ScrollLockService);
  private readonly menuScrollLock = effect(() => {
    if (this.isMobileMenuOpen()) this.scrollLock.lock(this);
    else this.scrollLock.unlock(this);
  });
  private readonly releaseOnDestroy = inject(DestroyRef).onDestroy(() => {
    this.scrollLock.unlock(this);
    this.cancelWorkMenuClose();
  });

  constructor(
    private router: Router,
    private cartService: CartService,
    private apiService: ApiService,
  ) {
    super();
    toObservable(this.cartService.cart)
      .pipe(takeUntil(this.ngUnsubscribe))
      .subscribe((cart) => {
        this.totalItemCountInCart.set(cart.length);
      });
    this.apiService.getCategories().subscribe((cats) => {
      this.categories.set(cats || []);
    });
    this.router.events.pipe(takeUntil(this.ngUnsubscribe)).subscribe((event) => {
      if (event instanceof NavigationStart) this.closeWorkMenu();
    });
  }

  openWorkMenu() {
    this.cancelWorkMenuClose();
    this.workMenuOpen.set(true);
  }

  closeWorkMenu() {
    this.cancelWorkMenuClose();
    this.workMenuOpen.set(false);
  }

  /** The chevron: opens and closes for keyboard and touch; under a resting mouse the panel is open already and stays so */
  toggleWorkMenu() {
    if (this.workMenuHovered) this.openWorkMenu();
    else if (this.workMenuOpen()) this.closeWorkMenu();
    else this.openWorkMenu();
  }

  /** Only a real mouse hovers: a touch opens the panel with the chevron */
  onWorkMenuEnter(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return;
    this.workMenuHovered = true;
    this.openWorkMenu();
  }

  onWorkMenuLeave(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return;
    this.workMenuHovered = false;
    this.cancelWorkMenuClose();
    this.workMenuCloseTimer = setTimeout(() => this.workMenuOpen.set(false), WORK_MENU_CLOSE_DELAY);
  }

  /** Tabbing out of the item closes the panel */
  onWorkMenuFocusOut(event: FocusEvent) {
    if (this.workMenuHovered) return;
    const next = event.relatedTarget as Node | null;
    if (next && this.workMenuItem()?.nativeElement.contains(next)) return;
    this.closeWorkMenu();
  }

  onWorkMenuEscape(event: Event) {
    if (!this.workMenuOpen()) return;
    event.stopPropagation();
    this.closeWorkMenu();
    this.workMenuButton()?.nativeElement.focus();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event) {
    if (!this.workMenuOpen()) return;
    const item = this.workMenuItem()?.nativeElement;
    if (item && !item.contains(event.target as Node)) this.closeWorkMenu();
  }

  private cancelWorkMenuClose() {
    if (this.workMenuCloseTimer === null) return;
    clearTimeout(this.workMenuCloseTimer);
    this.workMenuCloseTimer = null;
  }

  navigateToSearch() {
    this.router.navigate(['/products'], { fragment: 'search' });
  }

  navigateToCart() {
    this.cartService.openCartSidebar();
  }
  toggleMobileMenu() {
    this.isMobileMenuOpen.update((v) => !v);
  }

  closeMobileMenu() {
    this.isMobileMenuOpen.set(false);
    this.mobileWorkMenuOpen.set(false);
    this.mobileLanguageMenuOpen.set(false);
  }
  showDropdown(dropdown: MegaMenu) {
    if (!this.openedMenus()[dropdown]) this.openedMenus.update((opened) => ({ ...opened, [dropdown]: true }));
    this.activeDropdown = this.activeDropdown === dropdown ? null : dropdown;
    console.log(this.activeDropdown);
  }
  hideDropdown(dropdown: string) {
    if (this.activeDropdown === dropdown) {
      this.activeDropdown = null;
      console.log(this.activeDropdown);
    }
  }

  encodeURIComponent(value: string): string {
    return encodeURIComponent(value);
  }
}
