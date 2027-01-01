import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DecideHost, DecidePlan, DecideRow, isEmptyPlan, planFields, planRows, resolveProposal } from '../../assistant/help-me-decide';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { IconComponent } from '../shared/icon/icon.component';

/** The plan's fields that are Preview & Design's: applying one of them opens it */
const DESIGN_FIELDS: readonly DecideRow['field'][] = ['whiteBorder', 'fit', 'orientation', 'scale', 'pan'];

/**
 * The card under an answer of "Help me decide": each change the assistant proposes beside what is chosen now, and
 * Apply. It follows the page: whatever is already as proposed, or cannot be chosen at this moment, is not listed,
 * and with nothing left to change there is no card. Nothing on the page changes before Apply.
 */
@Component({
  selector: 'app-decide-proposal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, IconComponent],
  templateUrl: './decide-proposal.component.html',
  host: { class: 'block self-stretch empty:hidden' },
})
export class DecideProposalComponent {
  /** `data.proposal` of the answer, as it came */
  readonly proposal = input<unknown>(null);
  readonly host = input.required<DecideHost>();
  /** The first time there is something to show */
  readonly shown = output<DecidePlan>();
  readonly applied = output<DecidePlan>();

  private readonly i18n = inject(TranslationService);
  private readonly translate = (key: string, params?: Record<string, string | number>) => this.i18n.t(key, params);

  /** The lines as they were applied: the card shows them for as long as the page stays as proposed */
  private readonly appliedRows = signal<DecideRow[] | null>(null);
  readonly done = computed(() => this.appliedRows() !== null);
  /** The lines being applied at this moment: they stay as they were while the page changes under them */
  private readonly applying = signal<DecideRow[] | null>(null);
  readonly busy = computed(() => this.applying() !== null);
  /** Apply did not bring the page to what the card says: said under the button, which stays */
  readonly failed = signal(false);

  private readonly plan = computed(() => resolveProposal(this.proposal(), this.host().decideSnapshot()));
  readonly rows = computed(() => this.appliedRows() ?? this.applying() ?? planRows(this.plan(), this.host().decideSnapshot(), this.translate));
  /** The design is set in Preview & Design: said before Apply opens it */
  readonly opensEditor = computed(() => !this.done() && !this.host().decideSnapshot().editing && planFields(this.plan()).some((field) => DESIGN_FIELDS.includes(field)));

  /** Applied, and the page has since been changed (or the design discarded): the card follows the page again, with Apply */
  private readonly undone = effect(() => {
    if (this.appliedRows() === null || this.busy()) return;
    if (!isEmptyPlan(this.plan())) untracked(() => this.appliedRows.set(null));
  });

  private announced = false;
  private readonly shownEffect = effect(() => {
    if (this.announced || !this.rows().length) return;
    this.announced = true;
    untracked(() => this.shown.emit(this.plan()));
  });

  /**
   * Applied only when the page really is as proposed afterwards: the proposal is read against the page once more,
   * and nothing of it may be left to do
   */
  async apply() {
    if (this.done() || this.busy()) return;
    const host = this.host();
    // Read at the click: the sidebar on screen may be another one than when the card was drawn
    const before = host.decideSnapshot();
    const plan = resolveProposal(this.proposal(), before);
    const rows = planRows(plan, before, this.translate);
    if (!rows.length) return;
    this.failed.set(false);
    this.applying.set(rows);
    const carriedOut = await host.applyDecision(plan).catch(() => false);
    const inPlace = carriedOut && isEmptyPlan(resolveProposal(this.proposal(), host.decideSnapshot()));
    if (inPlace) this.appliedRows.set(rows);
    else this.failed.set(true);
    this.applying.set(null);
    if (inPlace) this.applied.emit(plan);
  }
}
