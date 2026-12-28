import { KitDemos01To05 } from './demos/KitDemos01To05';
import { KitDemos06To11 } from './demos/KitDemos06To11';
import { KitDemos12To15 } from './demos/KitDemos12To15';
import { KitDemos16To22 } from './demos/KitDemos16To22';

export function KitBatchA({ visibleIds }: { visibleIds: Set<string> }) {
  return (
    <>
      <KitDemos01To05 visibleIds={visibleIds} />
      <KitDemos06To11 visibleIds={visibleIds} />
      <KitDemos12To15 visibleIds={visibleIds} />
      <KitDemos16To22 visibleIds={visibleIds} />
    </>
  );
}
