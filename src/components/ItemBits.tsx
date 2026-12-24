import type { CatalogItem } from '../types';
import { textInitial } from '../lib/format';
import { SmartImage } from './SmartImage';

interface ItemIconProps {
  item: CatalogItem;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  eager?: boolean;
}

export function ItemIcon({ item, size = 'sm', eager = false }: ItemIconProps) {
  return (
    <span className={`item-icon item-icon--${size}`}>
      <SmartImage
        src={item.iconUrl}
        alt={item.nameZh}
        className="item-icon-img"
        fallbackClassName="item-icon-fallback"
        fallbackText={textInitial(item.nameZh)}
        eager={eager}
      />
    </span>
  );
}

interface ItemChipProps {
  item: CatalogItem;
  meta?: string;
  compact?: boolean;
}

export function ItemChip({ item, meta, compact = false }: ItemChipProps) {
  return (
    <span className={`item-chip ${compact ? 'item-chip--compact' : ''}`} title={`${item.nameZh} · ${item.nameEn}`}>
      <ItemIcon item={item} size={compact ? 'xs' : 'sm'} />
      <span className="item-chip-name">{compact ? item.nameZh : item.nameZh}</span>
      {meta ? <small>{meta}</small> : null}
    </span>
  );
}
