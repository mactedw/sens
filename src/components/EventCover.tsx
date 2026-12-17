import { useState } from 'react';
import { Flame, Coffee, Sparkles, Heart } from 'lucide-react';
import type { EventCategory } from '../types';
import { CATEGORIES } from '../utils/categories';

interface EventCoverProps {
  coverUrl: string | null;
  category: EventCategory;
  alt: string;
  iconSize?: number;
}

function CategoryGlyph({ category, size }: { category: EventCategory; size: number }) {
  const color = (CATEGORIES[category] ?? CATEGORIES.timecafe).color;
  switch (category) {
    case 'party':
      return <Flame size={size} color={color} strokeWidth={1.6} />;
    case 'timecafe':
      return <Coffee size={size} color={color} strokeWidth={1.6} />;
    case 'practice':
      return <Sparkles size={size} color={color} strokeWidth={1.6} />;
    case 'dating':
      return <Heart size={size} color={color} strokeWidth={1.6} />;
    default:
      return <Coffee size={size} color={color} strokeWidth={1.6} />;
  }
}

/**
 * Renders AT MOST ONE cover image with an automatic velvet-gradient fallback
 * if coverUrl is null or the Telegram CDN link has expired.
 */
export function EventCover({ coverUrl, category, alt, iconSize = 24 }: EventCoverProps) {
  const [failed, setFailed] = useState(false);

  if (coverUrl && !failed) {
    return (
      <img
        src={coverUrl}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <div
      className="cover-fallback"
      style={{ background: (CATEGORIES[category] ?? CATEGORIES.timecafe).gradient }}
      aria-hidden="true"
    >
      <CategoryGlyph category={category} size={iconSize} />
    </div>
  );
}
