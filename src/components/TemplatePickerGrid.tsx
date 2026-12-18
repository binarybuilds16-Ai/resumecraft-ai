import React, { useMemo, useState } from 'react';
import { Camera, Check, Clock, Search, Star } from 'lucide-react';
import { TemplateId } from '../types/resume';
import {
  ALL_TEMPLATE_IDS,
  isAtsFirstTemplate,
  isProTemplate,
  TEMPLATE_CATEGORIES,
  TEMPLATE_DEFINITIONS,
  TemplateCategory,
  TemplateTokenDefinition,
} from '../modules/templates/templateConfig';

const FAVORITES_KEY = 'resumecraft_favorite_templates';
const RECENT_KEY = 'resumecraft_recent_templates';

function readStoredTemplateIds(key: string): TemplateId[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const validSet = new Set<string>(ALL_TEMPLATE_IDS);
    return parsed.filter((id): id is TemplateId => typeof id === 'string' && validSet.has(id));
  } catch {
    return [];
  }
}

function writeStoredTemplateIds(key: string, ids: TemplateId[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Ignore private-mode storage errors
  }
}

interface TemplatePickerGridProps {
  selectedId: TemplateId;
  onSelect: (id: TemplateId) => void;
  compact?: boolean;
  maxHeightClass?: string;
}

const TemplateMiniCard: React.FC<{ def: TemplateTokenDefinition }> = React.memo(({ def }) => {
  const accent = def.defaultAccent;
  const isSidebarLeft = def.layout === 'sidebar-left';
  const isSidebarRight = def.layout === 'sidebar-right';
  const isBanner = def.layout === 'banner-top';
  const isCentered = def.headerAlign === 'center';
  const isCirclePhoto = def.defaultPhotoShape === 'circle';

  const photoDot = def.hasPhoto ? (
    <div
      className="shrink-0"
      style={{
        width: 14,
        height: 14,
        borderRadius: isCirclePhoto ? '9999px' : '3px',
        backgroundColor: isBanner ? 'rgba(255,255,255,0.85)' : `${accent}30`,
        border: isBanner ? '1px solid #fff' : `1px solid ${accent}`,
      }}
    />
  ) : null;

  if (isSidebarLeft || isSidebarRight) {
    const rail = (
      <div
        className="flex w-[33%] flex-col gap-1 p-1.5"
        style={{ backgroundColor: `${accent}16` }}
      >
        {def.hasPhoto && <div className="mx-auto mb-0.5">{photoDot}</div>}
        <div className="h-1.5 w-full rounded-full" style={{ backgroundColor: accent }} />
        <div className="h-1 w-3/4 rounded-full bg-slate-300" />
        <div className="mt-1.5 h-1 w-4/5 rounded-full" style={{ backgroundColor: `${accent}88` }} />
        <div className="h-1 w-full rounded-full bg-slate-200" />
        <div className="h-1 w-5/6 rounded-full bg-slate-200" />
        <div className="mt-1 h-1 w-2/3 rounded-full" style={{ backgroundColor: `${accent}88` }} />
        <div className="h-1 w-full rounded-full bg-slate-200" />
      </div>
    );
    const body = (
      <div className="flex flex-1 flex-col gap-1 p-2">
        <div className="h-1.5 w-1/2 rounded-full" style={{ backgroundColor: accent }} />
        <div className="h-1 w-full rounded-full bg-slate-200" />
        <div className="h-1 w-11/12 rounded-full bg-slate-200" />
        <div className="mt-1 h-1.5 w-2/5 rounded-full" style={{ backgroundColor: accent }} />
        <div className="h-1 w-full rounded-full bg-slate-200" />
        <div className="h-1 w-4/5 rounded-full bg-slate-200" />
        <div className="h-1 w-5/6 rounded-full bg-slate-200" />
      </div>
    );
    return (
      <div className="flex h-24 w-full overflow-hidden rounded-lg border border-black/10 bg-white">
        {isSidebarLeft ? (
          <>
            {rail}
            {body}
          </>
        ) : (
          <>
            {body}
            {rail}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-24 w-full flex-col overflow-hidden rounded-lg border border-black/10 bg-white">
      {/* Header miniature */}
      <div
        className={`flex items-center gap-1.5 px-2 py-1.5 ${
          isCentered ? 'flex-col justify-center text-center' : 'justify-between'
        }`}
        style={{
          backgroundColor: isBanner ? accent : 'transparent',
          borderBottom: isBanner
            ? 'none'
            : def.headerBottomBorder === 'strong'
              ? `2px solid ${accent}`
              : '1px solid #E5E7EB',
        }}
      >
        {def.hasPhoto && def.photoPosition === 'left' && photoDot}
        <div className={`flex flex-1 flex-col gap-0.5 ${isCentered ? 'items-center' : 'items-start'}`}>
          <div
            className="h-1.5 w-16 rounded-full"
            style={{ backgroundColor: isBanner ? '#FFFFFF' : '#111827' }}
          />
          <div
            className="h-1 w-12 rounded-full"
            style={{ backgroundColor: isBanner ? 'rgba(255,255,255,0.72)' : `${accent}AA` }}
          />
        </div>
        {def.hasPhoto && (def.photoPosition === 'right' || def.photoPosition === 'top') && photoDot}
      </div>

      {/* Body miniature */}
      <div className="flex flex-1 flex-col justify-between p-2">
        <div className="space-y-1">
          <div
            className="h-1 w-10 rounded-full"
            style={{ backgroundColor: accent }}
          />
          <div className="h-1 w-full rounded-full bg-slate-200" />
          <div className="h-1 w-5/6 rounded-full bg-slate-200" />
        </div>
        <div className="space-y-1">
          <div
            className="h-1 w-12 rounded-full"
            style={{ backgroundColor: accent }}
          />
          <div className="h-1 w-11/12 rounded-full bg-slate-200" />
        </div>
      </div>
    </div>
  );
});
TemplateMiniCard.displayName = 'TemplateMiniCard';

export const TemplatePickerGrid: React.FC<TemplatePickerGridProps> = ({
  selectedId,
  onSelect,
  compact = false,
  maxHeightClass = 'max-h-[420px]',
}) => {
  const [category, setCategory] = useState<'All' | TemplateCategory>('All');
  const [tierFilter, setTierFilter] = useState<'all' | 'favorites' | 'recent' | 'free' | 'pro' | 'ats'>('all');
  const [queryText, setQueryText] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<TemplateId[]>(() => readStoredTemplateIds(FAVORITES_KEY));
  const [recentIds, setRecentIds] = useState<TemplateId[]>(() => readStoredTemplateIds(RECENT_KEY));

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const toggleFavorite = (e: React.MouseEvent, tid: TemplateId) => {
    e.stopPropagation();
    setFavoriteIds((prev) => {
      const next = prev.includes(tid) ? prev.filter((id) => id !== tid) : [tid, ...prev];
      writeStoredTemplateIds(FAVORITES_KEY, next);
      return next;
    });
  };

  const handleSelectTemplate = (tid: TemplateId) => {
    setRecentIds((prev) => {
      const next = [tid, ...prev.filter((id) => id !== tid)].slice(0, 8);
      writeStoredTemplateIds(RECENT_KEY, next);
      return next;
    });
    onSelect(tid);
  };

  const filteredIds = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const baseList = tierFilter === 'recent' ? recentIds : ALL_TEMPLATE_IDS;
    return baseList.filter((tid) => {
      const def = TEMPLATE_DEFINITIONS[tid];
      if (!def) return false;
      if (category === 'With Photo') {
        if (!def.hasPhoto) return false;
      } else if (category !== 'All') {
        if (def.category !== category) return false;
      }
      if (tierFilter === 'favorites' && !favoriteSet.has(tid)) return false;
      if (tierFilter === 'free' && isProTemplate(tid)) return false;
      if (tierFilter === 'pro' && !isProTemplate(tid)) return false;
      if (tierFilter === 'ats' && !isAtsFirstTemplate(tid)) return false;
      if (!q) return true;
      return (
        def.name.toLowerCase().includes(q) ||
        def.category.toLowerCase().includes(q) ||
        def.audience.toLowerCase().includes(q) ||
        def.summary.toLowerCase().includes(q) ||
        def.layout.toLowerCase().includes(q)
      );
    });
  }, [category, tierFilter, queryText, recentIds, favoriteSet]);

  return (
    <div className="space-y-3">
      {/* Search + Tier/Saved Filter + Count */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search 50 templates (minimal, concise, photo, ATS...)"
            className="h-9 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] pr-3 pl-8 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-0.5 text-[11px]">
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'favorites', label: `Favorites${favoriteIds.length ? ` (${favoriteIds.length})` : ''}` },
              { key: 'recent', label: `Recent${recentIds.length ? ` (${recentIds.length})` : ''}` },
              { key: 'free', label: 'Free' },
              { key: 'pro', label: 'Pro' },
              { key: 'ats', label: 'ATS-First' },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTierFilter(t.key)}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 font-medium whitespace-nowrap transition-colors ${
                tierFilter === t.key
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-2xs'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {t.key === 'favorites' && <Star className="h-3 w-3 text-[#D97706]" />}
              {t.key === 'recent' && <Clock className="h-3 w-3 text-[var(--accent)]" />}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        <span className="font-mono text-[11px] text-[var(--muted)] tabular-nums">
          {filteredIds.length} / {ALL_TEMPLATE_IDS.length}
        </span>
      </div>

      {/* Category Filter Strip */}
      <div className="flex flex-wrap gap-1.5">
        {TEMPLATE_CATEGORIES.map((cat) => {
          const active = category === cat;
          const count =
            cat === 'All'
              ? ALL_TEMPLATE_IDS.length
              : cat === 'With Photo'
                ? ALL_TEMPLATE_IDS.filter((id) => TEMPLATE_DEFINITIONS[id].hasPhoto).length
                : ALL_TEMPLATE_IDS.filter((id) => TEMPLATE_DEFINITIONS[id].category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]'
              }`}
            >
              {cat === 'With Photo' && <Camera className="h-3 w-3" />}
              <span>{cat}</span>
              <span className="opacity-70">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Template Cards */}
      <div
        className={`grid gap-2.5 overflow-y-auto pr-1 ${maxHeightClass} ${
          compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
        }`}
      >
        {filteredIds.length === 0 ? (
          <div className="col-span-full rounded-xl border border-[var(--line)] bg-[var(--surface)] py-8 text-center text-xs text-[var(--muted)]">
            {tierFilter === 'favorites'
              ? 'No favorite templates yet. Click the star icon on any template card to save it here.'
              : tierFilter === 'recent'
                ? 'No recently used templates yet. Select any template to add it to Recent.'
                : `No templates match "${queryText}".`}
          </div>
        ) : (
          filteredIds.map((tid) => {
            const def = TEMPLATE_DEFINITIONS[tid];
            const selected = selectedId === tid;
            const isFav = favoriteSet.has(tid);
            return (
              <div
                key={tid}
                role="button"
                tabIndex={0}
                onClick={() => handleSelectTemplate(tid)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectTemplate(tid);
                  }
                }}
                className={`group relative flex cursor-pointer flex-col rounded-2xl border p-2.5 text-left transition-[border-color,background-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50 ring-1 ring-[var(--accent)]'
                    : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)] hover:shadow-xs'
                }`}
              >
                <button
                  type="button"
                  aria-label={isFav ? `Remove ${def.name} from favorites` : `Save ${def.name} to favorites`}
                  title={isFav ? 'Remove from favorites' : 'Save to favorites'}
                  onClick={(e) => toggleFavorite(e, tid)}
                  className={`absolute top-3.5 right-3.5 z-10 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border transition-all ${
                    isFav
                      ? 'border-[#D97706]/40 bg-white/95 text-[#D97706] shadow-2xs'
                      : 'border-black/10 bg-white/85 text-slate-400 opacity-85 sm:opacity-0 sm:group-hover:opacity-100 hover:text-[#D97706]'
                  }`}
                >
                  <Star className={`h-3 w-3 ${isFav ? 'fill-current' : ''}`} />
                </button>

                <TemplateMiniCard def={def} />
                <div className="mt-2 flex items-start justify-between gap-1">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[var(--ink)]">{def.name}</div>
                    <div className="truncate text-[10px] text-[var(--muted)]">
                      {def.category} · {isProTemplate(tid) ? 'Pro' : 'Free'}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {def.hasPhoto && (
                      <span
                        title="Includes profile photo slot"
                        className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                      >
                        <Camera className="h-2.5 w-2.5" />
                      </span>
                    )}
                    {selected && <Check className="h-3.5 w-3.5 text-[var(--accent)]" />}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
