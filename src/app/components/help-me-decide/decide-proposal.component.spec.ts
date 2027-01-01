import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DecideHost, DecidePlan, DecideSnapshot } from '../../assistant/help-me-decide';
import { ProductDto, ProductMetadata } from '../../models/product';
import { SizeOption } from '../../models/size-option';
import { defaultPaperChoice } from '../../papers/papers';
import { TranslationService } from '../../services/i18n/translation.service';
import { MoreSizeOptions, SizeOptions } from '../../shared/constants';
import { NO_WHITE_BORDER } from '../../shared/white-border';
import { DecideProposalComponent } from './decide-proposal.component';

const product = { id: 719, name: 'Custom Product', optionGroups: [], metadata: new ProductMetadata(), attributeDetails: [] } as unknown as ProductDto;
const sizeNamed = (name: string) => SizeOptions.find((size) => size.name === name)!;

/** A sidebar as the card sees it: what is chosen (signals, as on the page), and what it does when asked to apply a plan */
class Sidebar implements DecideHost {
  private readonly chosen = signal<SizeOption>(sizeNamed('30x40'));
  get size(): SizeOption {
    return this.chosen();
  }
  set size(size: SizeOption) {
    this.chosen.set(size);
  }
  plans: DecidePlan[] = [];
  constructor(private readonly carryOut: (sidebar: Sidebar, plan: DecidePlan) => boolean) {}

  decideSnapshot(): DecideSnapshot {
    return {
      language: 'en',
      editing: false,
      ownImage: true,
      product,
      title: 'Custom Product',
      imageUrl: 'https://example.test/photo.jpg',
      metadata: null,
      sizes: SizeOptions,
      moreSizes: MoreSizeOptions,
      size: this.size,
      frame: null,
      paper: defaultPaperChoice(true),
      mat: false,
      whiteBorder: NO_WHITE_BORDER,
      placing: null,
      openFit: 'contain',
      styled: false,
      enhancementOffered: false,
      enhancementChosen: false,
      price: 0,
      designSaved: false,
    };
  }

  async applyDecision(plan: DecidePlan): Promise<boolean> {
    this.plans.push(plan);
    return this.carryOut(this, plan);
  }
}

describe('The proposal card of Help me decide', () => {
  let fixture: ComponentFixture<DecideProposalComponent>;
  let applied: DecidePlan[];

  function card(sidebar: Sidebar): DecideProposalComponent {
    TestBed.configureTestingModule({ providers: [{ provide: TranslationService, useValue: { language: 'en', t: (key: string) => key } }] });
    fixture = TestBed.createComponent(DecideProposalComponent);
    fixture.componentRef.setInput('proposal', { size: '40x60' });
    fixture.componentRef.setInput('host', sidebar);
    applied = [];
    fixture.componentInstance.applied.subscribe((plan) => applied.push(plan));
    fixture.detectChanges();
    return fixture.componentInstance;
  }
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('says Applied once the page is as proposed', async () => {
    const sidebar = new Sidebar((self, plan) => {
      self.size = plan.size!;
      return true;
    });
    const proposal = card(sidebar);
    expect(proposal.rows().map((row) => row.field)).toEqual(['size']);

    await proposal.apply();
    fixture.detectChanges();

    expect(sidebar.plans.length).toBe(1);
    expect(proposal.done()).toBeTrue();
    expect(proposal.failed()).toBeFalse();
    expect(applied.length).toBe(1);
    expect(text()).toContain('assistant.decide.applied');
  });

  it('offers Apply again when the page is changed back after it was applied', async () => {
    const sidebar = new Sidebar((self, plan) => {
      self.size = plan.size!;
      return true;
    });
    const proposal = card(sidebar);
    await proposal.apply();
    fixture.detectChanges();
    expect(proposal.done()).toBeTrue();

    sidebar.size = sizeNamed('30x40');
    fixture.detectChanges();

    expect(proposal.done()).toBeFalse();
    expect(text()).toContain('assistant.decide.apply');
    expect(text()).not.toContain('assistant.decide.applied');
  });

  it('says it did not go through when the sidebar could do nothing, and keeps Apply', async () => {
    const proposal = card(new Sidebar(() => false));

    await proposal.apply();
    fixture.detectChanges();

    expect(proposal.done()).toBeFalse();
    expect(proposal.failed()).toBeTrue();
    expect(applied.length).toBe(0);
    expect(text()).toContain('assistant.notice.failed');
    expect(text()).toContain('assistant.decide.apply');
    expect(text()).not.toContain('assistant.decide.applied');
  });

  it('does not say Applied when the sidebar reports done but the page is not as proposed', async () => {
    const proposal = card(new Sidebar(() => true));

    await proposal.apply();
    fixture.detectChanges();

    expect(proposal.done()).toBeFalse();
    expect(proposal.failed()).toBeTrue();
    expect(applied.length).toBe(0);
  });

  it('applies to the page as it is at the click, not as it was when the card was drawn', async () => {
    const sidebar = new Sidebar((self, plan) => {
      self.size = plan.size!;
      return true;
    });
    const proposal = card(sidebar);
    // The page changed without the card hearing of it (the page's other sidebar is the one on screen now)
    sidebar.size = sizeNamed('40x60');

    await proposal.apply();

    expect(sidebar.plans.length).toBe(0);
    expect(proposal.failed()).toBeFalse();
  });
});
