import { APP_BASE_HREF } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ProductDto } from '../../models/product';
import { ApiService } from '../../services/api/api.service';
import { CommonApiService } from '../../services/api/common-api.service';
import { CartService } from '../../services/cart/cart.service';
import { TranslationService } from '../../services/i18n/translation.service';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { DesignCustomization } from '../../shared/design-customization';
import { SizeOptions } from '../../shared/constants';
import { DesignSessionDirective } from '../product-preview/design-session.directive';
import { ProductPurchaseSidebarComponent } from './product-purchase-sidebar.component';

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const SNAPSHOT = 'https://example.com/snapshot.png';
const ROLLED_UP = 11;
/** A frame that is in stock: one that is not never stays chosen */
const FRAMED = 12;

const group = (id: number, name: string, values: [number, string][]) => ({ id, name, options: values.map(([optionId, value]) => ({ id: optionId, value })), selectedOptionId: values[0][0] });

/** A catalog print of 2:3, not a customer's own photo */
const catalogPrint = () =>
  ({
    id: 2356,
    name: 'A catalog print',
    images: [{ thumb: PIXEL, large: PIXEL, xLarge: PIXEL }],
    metadata: { OriginalImageWidth: '4000', OriginalImageHeight: '6000' },
    optionGroups: [
      group(1, 'Frame', [[ROLLED_UP, 'Rolled-up'], [FRAMED, 'Black | LOMVIKEN']]),
      group(2, 'Paper', [[21, 'Fine Art']]),
      group(3, 'Size', [[31, 'Size']]),
      group(4, 'Including Mat', [[41, 'Include Mat']]),
      group(5, 'PreviewSnapshot', [[51, 'PreviewSnapshotUrl']]),
    ].map((g) => (g.name === 'PreviewSnapshot' ? { ...g, selectedOptionId: undefined } : g)),
  }) as unknown as ProductDto;

describe('ProductPurchaseSidebarComponent: a catalog print with a design of its own', () => {
  let fixture: ComponentFixture<ProductPurchaseSidebarComponent>;
  let sidebar: ProductPurchaseSidebarComponent;
  let session: DesignSessionDirective;
  let cart: jasmine.SpyObj<CartService>;

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  /** The JSON the line goes to the basket with */
  const sent = () => {
    const json = cart.addItemToCart.calls.mostRecent().args[7];
    return json ? (JSON.parse(json) as DesignCustomization) : undefined;
  };
  const save = async () => {
    session.saveDesign();
    await settle();
    expect(sidebar.savedDesignUrl()).toBe(SNAPSHOT);
  };
  /** Drags the picture by this many screen pixels, and tells how far that is as a share of its area */
  const drag = async (dx: number, dy: number) => {
    const sheet = document.querySelector<HTMLElement>('.image-viewport')!;
    spyOn(sheet, 'setPointerCapture');
    const box = sheet.getBoundingClientRect();
    const { area, paper } = session.geometry();
    const at = (type: string, x: number, y: number) => sheet.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, clientX: box.x + x, clientY: box.y + y }));
    at('pointerdown', 50, 50);
    at('pointermove', 50 + dx, 50 + dy);
    at('pointerup', 50 + dx, 50 + dy);
    await settle();
    return { x: dx / ((box.width * area.w) / paper.w), y: dy / ((box.height * area.h) / paper.h) };
  };

  beforeEach(async () => {
    cart = jasmine.createSpyObj('CartService', ['addItemToCart', 'cart']);
    cart.addItemToCart.and.resolveTo('line');
    (cart.cart as unknown as jasmine.Spy).and.returnValue([]);
    const api = jasmine.createSpyObj('ApiService', ['calculatePrice']);
    api.calculatePrice.and.returnValue(of({ price: 50 }));
    const common = jasmine.createSpyObj('CommonApiService', ['uploadImage']);
    common.uploadImage.and.returnValue(of(SNAPSHOT));
    const analytics = new Proxy({}, { get: () => () => undefined });
    TestBed.configureTestingModule({
      imports: [ProductPurchaseSidebarComponent],
      providers: [
        { provide: APP_BASE_HREF, useValue: '/en/' },
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ApiService, useValue: api },
        { provide: CartService, useValue: cart },
        { provide: CommonApiService, useValue: common },
        { provide: AnalyticsService, useValue: analytics },
      ],
    });
    await TestBed.inject(TranslationService).load();
    fixture = TestBed.createComponent(ProductPurchaseSidebarComponent);
    sidebar = fixture.componentInstance;
    fixture.componentRef.setInput('product', catalogPrint());
    fixture.componentRef.setInput('selectedSize', SizeOptions.find((s) => s.name === '40x50'));
    await settle();
    session = (sidebar as unknown as { session: () => DesignSessionDirective }).session();
    // What the snapshot looks like is not what is tested here
    spyOn(session as unknown as { renderDesign: () => Promise<File> }, 'renderDesign').and.resolveTo(new File([], 'design.png'));
    sidebar.onPreviewClick();
    await settle();
  });
  afterEach(() => fixture.destroy());

  it('sends the drag, the zoom and the white border', async () => {
    sidebar.whiteBorder.set({ presetId: null, xCm: 2, yCm: 2 });
    await settle();
    session.scale.set(0.9);
    const moved = await drag(12, -20);
    await save();
    sidebar.addToCart();

    expect(sent()?.whiteBorder).toEqual({ presetId: null, xCm: 2, yCm: 2 });
    expect(sent()?.edit).toEqual(jasmine.objectContaining({ fitMode: 'cover', scale: 0.9, landscape: false }));
    expect(sent()?.edit.panX).toBeCloseTo(moved.x, 5);
    expect(sent()?.edit.panY).toBeCloseTo(moved.y, 5);
    expect(moved.x).toBeGreaterThan(0.01);
    expect(sent()?.saved).toBeTrue();
  });

  it('sends the drag inside a passe-partout', async () => {
    sidebar.selectFrame(0, FRAMED);
    sidebar.isMatIncluded.set(true);
    await settle();
    const moved = await drag(-10, 15);
    await save();
    sidebar.addToCart();

    expect(sent()?.mat).toBeTrue();
    expect(sent()?.frame).toBe('Black | LOMVIKEN');
    expect(sent()?.edit.panX).toBeCloseTo(moved.x, 5);
    expect(sent()?.edit.panY).toBeCloseTo(moved.y, 5);
  });

  it('sends no design for a print as we sell it', () => {
    session.panX.set(0.2);
    sidebar.addToCart();
    expect(cart.addItemToCart).toHaveBeenCalled();
    expect(sent()).toBeUndefined();
  });
});
