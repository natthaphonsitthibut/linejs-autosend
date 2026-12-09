import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { formatStamp } from '@core/api/api.client';
import { ConsoleStore } from '@core/state/console.store';

/** /acknowledgements: who pressed "รับทราบ" under which case card in LINE, newest first, live. */
@Component({
  selector: 'app-acknowledgements-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmCard, HlmSkeleton, HlmTableImports],
  templateUrl: './acknowledgements.page.html',
})
export class AcknowledgementsPage {
  private readonly store = inject(ConsoleStore);
  readonly formatStamp = formatStamp;
  readonly rows = this.store.acknowledgements;
  /** Group names from the LINE account, when the OA's group is one of them. */
  private readonly names = computed(
    () => new Map(this.store.groups().map((g) => [g.id.toLowerCase(), g.name] as const)),
  );
  groupName(groupId: string) {
    return this.names().get(groupId.toLowerCase()) ?? 'กลุ่ม ' + groupId.slice(0, 8) + '…';
  }
}
