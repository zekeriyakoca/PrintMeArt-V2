import { ChangeDetectionStrategy, Component, computed, inject, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { FREE_MIN_SCALE, MAX_SCALE, MIN_SCALE } from '../../shared/design-geometry';
import { DesignSessionDirective } from './design-session.directive';
import { IconComponent } from '../shared/icon/icon.component';

/**
 * The editor's tools under the print: fit, turn, centre, start the zoom over, the guides and the zoom. Each is a call
 * on the session; whether the guides show is the editor's (they are drawn on its print), handed in both ways.
 */
@Component({
  selector: 'app-design-tool-dock',
  imports: [TranslatePipe, FormsModule, IconComponent],
  templateUrl: './design-tool-dock.component.html',
  styleUrl: './design-tool-dock.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DesignToolDockComponent {
  readonly d = inject(DesignSessionDirective);

  guides = model(false);
  showGuideInfo = signal(false);

  zoomPercent = computed(() => Math.round(this.d.clampedScale() * 100));

  /** In a style's window a picture that covers stays covering it: it cannot be zoomed out past the window */
  minScale = computed(() => (this.d.fitMode() === 'free' ? FREE_MIN_SCALE : this.d.style() && this.d.fitMode() === 'cover' ? 1 : MIN_SCALE));
  readonly maxScale = MAX_SCALE;
}
