import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, model } from '@angular/core';
import { TranslatePipe } from '../../services/i18n/translate.pipe';

/** The print itself first, then the style it is laid out in, the style's words and its colours */
export type DesignTab = 'size' | 'style' | 'text' | 'color';

/** Preview & Design's tabs: a rail of icons on the panel's outer edge; on phones a row at the top of the sheet */
@Component({
  imports: [NgTemplateOutlet, TranslatePipe],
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
}
