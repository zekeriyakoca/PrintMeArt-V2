import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, model, signal } from '@angular/core';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { SHOW_NEW_STYLE_STAMP } from '../../shared/constants';
import { NewStampComponent } from '../shared/new-stamp/new-stamp.component';

/** The print itself first, then the style it is laid out in, the style's words and its colours */
export type DesignTab = 'size' | 'style' | 'text' | 'color';

/** Set in localStorage once the Style tab has been opened in this browser: its "New" stamp is not shown again */
const STYLE_TAB_SEEN_KEY = 'pma_style_tab_seen';

/**
 * Whether the Style tab may still wear its stamp. Never on the server, and never when storage cannot be read (private
 * mode): a stamp that could not be put away for good is not shown at all.
 */
function styleTabIsNew(): boolean {
  if (!SHOW_NEW_STYLE_STAMP) return false;
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(STYLE_TAB_SEEN_KEY) === null;
  } catch {
    return false;
  }
}

/** Preview & Design's tabs: a rail of icons on the panel's outer edge; on phones a row at the top of the sheet */
@Component({
  imports: [NgTemplateOutlet, TranslatePipe, NewStampComponent],
  selector: 'app-design-tabs',
  templateUrl: './design-tabs.component.html',
  styleUrl: './design-tabs.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'tablist' },
})
export class DesignTabsComponent {
  tab = model.required<DesignTab>();
  /** The design tools, grouped apart from Size */
  readonly designTabs: readonly DesignTab[] = ['style', 'text', 'color'];

  /** The "New" stamp on the Style tab, until that tab is opened once */
  readonly showNewStamp = signal(styleTabIsNew());

  constructor() {
    effect(() => {
      if (this.tab() !== 'style' || !this.showNewStamp()) return;
      this.showNewStamp.set(false);
      try {
        localStorage.setItem(STYLE_TAB_SEEN_KEY, '1');
      } catch {
        // Storage full or off: the stamp is gone for this visit only
      }
    });
  }
}
