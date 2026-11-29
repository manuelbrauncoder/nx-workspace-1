import { Component, computed, input } from '@angular/core';
import { UiCardImports } from '@shared/ui/card/card';
import { UiListImports } from '@shared/ui/list/list';
import { UiText } from '@shared/ui/text/text';
import { LocalNumberPipe } from '../local-number.pipe';

/** One row of a `RankingCard`. */
export interface RankingRow {
  label: string;
  count: number;
  /** Shows the label as code, e.g. a path or a ref. */
  code?: boolean;
}

/** A card with the top entries of one property and their counts, most first. */
@Component({
  selector: 'app-ranking-card',
  imports: [UiCardImports, UiListImports, UiText, LocalNumberPipe],
  styleUrl: './ranking-card.scss',
  templateUrl: './ranking-card.html',
})
export class RankingCard {
  readonly heading = input.required<string>();
  /** Says what is counted, e.g. "Besuche je Land". */
  readonly description = input.required<string>();
  readonly emptyText = input.required<string>();
  readonly rows = input.required<readonly RankingRow[]>();

  /** Each row with its share of the largest count, for the bar behind it. */
  private readonly _rows = computed(() => {
    const rows = this.rows();
    const max = Math.max(1, ...rows.map((row) => row.count));
    return rows.map((row) => ({ ...row, share: (row.count / max) * 100 }));
  });
}
