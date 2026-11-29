import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '../../../services/i18n/translate.pipe';

/** The artist page's top band: slides in after a little scroll and takes the reader to the works */
@Component({
  selector: 'app-artist-band',
  imports: [TranslatePipe],
  templateUrl: './artist-band.component.html',
  styleUrl: './artist-band.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArtistBandComponent {
  shown = input(false);
  portrait = input<string | undefined>();
  /** A work's thumbnail, when there is no portrait */
  thumb = input<string | undefined>();
  first = input('');
  last = input('');
  name = input('');
  count = input(0);
  price = input('');
  progress = input(0);
  go = output<void>();
}
