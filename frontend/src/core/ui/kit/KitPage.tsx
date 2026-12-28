import { useMemo, useState } from 'react';
import { ArrowRight, Layers, Search, Sparkles, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import {
  Badge,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  ScrollArea,
} from '../primitives';
import {
  filterKitCatalog,
  KIT_CATALOG,
  KIT_CATEGORIES,
  type KitCategory,
  type KitScopeFilter,
} from './kit.catalog';
import { KitBatchA } from './KitBatchA';
import { KitBatchB } from './KitBatchB';
import { KitBatchC } from './KitBatchC';

const CORE_COUNT = KIT_CATALOG.filter((i) => i.scope === 'core').length;
const EXTRAS_COUNT = KIT_CATALOG.filter((i) => i.scope === 'extras').length;
const POLISHED_COUNT = KIT_CATALOG.filter((i) => i.polished).length;

/** Trang Showcase toàn bộ 66 component `@core/ui`, tách rõ Core UI Kit (58) và AI & Extras (8). */
export function KitPage() {
  const [scope, setScope] = useState<KitScopeFilter>('core');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<KitCategory | 'All'>('All');

  const scopeItems = useMemo(
    () => (scope === 'all' ? KIT_CATALOG : KIT_CATALOG.filter((i) => i.scope === scope)),
    [scope],
  );

  const availableCategories = useMemo(
    () => KIT_CATEGORIES.filter((cat) => scopeItems.some((item) => item.category === cat)),
    [scopeItems],
  );

  const visibleItems = useMemo(
    () => filterKitCatalog(KIT_CATALOG, { query, scope, category }),
    [query, scope, category],
  );

  // Kiểm tra nếu từ khoá khớp với tab bên kia để gợi ý chuyển nhanh 1 bấm
  const otherScope: KitScopeFilter | null = scope === 'core' ? 'extras' : scope === 'extras' ? 'core' : null;
  const otherScopeMatches = useMemo(() => {
    if (!query.trim() || !otherScope) return [];
    return filterKitCatalog(KIT_CATALOG, { query, scope: otherScope, category: 'All' });
  }, [query, otherScope]);

  const visibleIds = useMemo(() => new Set(visibleItems.map((i) => i.id)), [visibleItems]);

  const handleScopeChange = (next: KitScopeFilter) => {
    setScope(next);
    setCategory('All');
  };

  const jumpTo = (id: string) => {
    const el = document.getElementById(`kit-${id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scopeTabs: { id: KitScopeFilter; label: string; count: number; icon?: typeof Layers }[] = [
    { id: 'core', label: 'Core UI Kit', count: CORE_COUNT, icon: Layers },
    { id: 'extras', label: 'AI & Extras', count: EXTRAS_COUNT, icon: Sparkles },
    { id: 'all', label: 'Tất cả', count: KIT_CATALOG.length },
  ];

  return (
    <div className="flex items-start gap-6">
      {/* Left Sticky Jump-to-Component Sidebar */}
      <aside className="sticky top-20 hidden w-56 shrink-0 rounded-bento border border-border bg-panel shadow-sm lg:block">
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <span className="text-xs font-semibold text-fg">
            {scope === 'core' ? 'Core UI Kit' : scope === 'extras' ? 'AI & Extras' : 'Mục lục UI'}
          </span>
          <Badge variant="soft" size="xs" className="font-mono tabular-nums">
            {visibleItems.length}/{scopeItems.length}
          </Badge>
        </div>
        <ScrollArea className="h-[calc(100vh-9.5rem)]">
          <nav aria-label="Component index" className="flex flex-col gap-0.5 p-2">
            {visibleItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => jumpTo(item.id)}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-fg-2 transition-colors hover:bg-panel-2 hover:text-fg"
              >
                <span className="w-6 shrink-0 font-mono text-2xs tabular-nums text-muted">#{item.num}</span>
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                {item.polished && (
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full bg-ok"
                  />
                )}
              </button>
            ))}
          </nav>
        </ScrollArea>
      </aside>

      {/* Main Showcase Area */}
      <div className="min-w-0 flex-1 space-y-5">
        <div className="flex flex-col gap-3.5 rounded-bento border border-border bg-panel p-4 shadow-sm">
          {/* Header + Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-fg">
                  Common UI Kit Showcase
                </h1>
                <Badge pastel="mint" size="xs" className="font-mono tabular-nums">
                  {POLISHED_COUNT}/{KIT_CATALOG.length} đã tinh chỉnh
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                Tìm chính xác theo tên (vd. <code className="font-mono text-fg">card</code>, <code className="font-mono text-fg">button</code>) hoặc đúng số (vd. <code className="font-mono text-fg">#16</code>, <code className="font-mono text-fg">15</code>).
              </p>
            </div>
            <InputGroup className="w-full sm:w-72">
              <InputGroupAddon align="inline-start">
                <Search />
              </InputGroupAddon>
              <InputGroupInput
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tên component hoặc #số…"
              />
              {query && (
                <InputGroupAddon align="inline-end">
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="rounded p-0.5 text-muted hover:text-fg"
                  >
                    <X className="size-3.5" />
                  </button>
                </InputGroupAddon>
              )}
            </InputGroup>
          </div>

          {/* Scope Tabs: Core UI Kit (58) · AI & Extras (8) · Tất cả (66) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <div
              role="tablist"
              aria-label="UI Kit scope"
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-panel-2/60 p-1"
            >
              {scopeTabs.map((tab) => {
                const active = scope === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleScopeChange(tab.id)}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-[background-color,color,box-shadow] duration-[var(--duration-fast)]',
                      active
                        ? 'bg-panel text-fg shadow-sm'
                        : 'text-muted hover:text-fg',
                    )}
                  >
                    {Icon && <Icon className="size-3.5 shrink-0" />}
                    <span>{tab.label}</span>
                    <span className="font-mono text-2xs tabular-nums opacity-70">{tab.count}</span>
                  </button>
                );
              })}
            </div>

            {/* Category Sub-Filters scoped to active tab */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', ...availableCategories] as const).map((cat) => {
                const active = category === cat;
                const count =
                  cat === 'All'
                    ? scopeItems.length
                    : scopeItems.filter((i) => i.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors',
                      active
                        ? 'border-primary bg-primary text-primary-fg'
                        : 'border-border bg-panel-2 text-muted hover:border-border-strong hover:text-fg',
                    )}
                  >
                    <span>{cat}</span>
                    <span className="font-mono text-2xs tabular-nums opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Cross-tab search hint when query matches items in the other tab */}
        {otherScope && otherScopeMatches.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-info-border/50 bg-info-bg/35 px-4 py-2.5 text-xs text-fg">
            <span>
              Tìm thấy <strong className="font-mono">{otherScopeMatches.length}</strong> kết quả khác trong tab{' '}
              <strong>{otherScope === 'extras' ? 'AI & Extras' : 'Core UI Kit'}</strong> (
              {otherScopeMatches.map((m) => `#${m.num} ${m.name}`).join(', ')})
            </span>
            <Button
              size="xs"
              variant="outline"
              onClick={() => handleScopeChange(otherScope)}
            >
              <span>Chuyển tab</span>
              <ArrowRight />
            </Button>
          </div>
        )}

        {visibleItems.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Không tìm thấy component trong tab này</EmptyTitle>
              <EmptyDescription>
                Thử xóa bộ lọc, chuyển sang tab {otherScope === 'extras' ? 'AI & Extras' : 'Core UI Kit'} hoặc gõ đúng tên / #số (vd. card, #16).
              </EmptyDescription>
            </EmptyHeader>
            <div className="flex flex-wrap justify-center gap-2">
              {otherScope && otherScopeMatches.length > 0 && (
                <Button size="sm" onClick={() => handleScopeChange(otherScope)}>
                  Xem {otherScopeMatches.length} kết quả ở {otherScope === 'extras' ? 'AI & Extras' : 'Core UI Kit'}
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setQuery('');
                  setCategory('All');
                }}
              >
                Reset Filter
              </Button>
            </div>
          </Empty>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <KitBatchA visibleIds={visibleIds} />
            <KitBatchB visibleIds={visibleIds} />
            <KitBatchC visibleIds={visibleIds} />
          </div>
        )}
      </div>
    </div>
  );
}
