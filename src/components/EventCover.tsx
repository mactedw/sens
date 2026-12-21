import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Dices,
  Film,
  Flame,
  Heart,
  Link2,
  Moon,
  Music,
  Palette,
  Sparkles,
  Users,
  Wine,
} from 'lucide-react';
import type { ThemeConfig, ThemeIconKey } from '../types';
import { DEFAULT_THEMES, extractTelegramPostRef, resolveThemeMeta } from '../utils/categories';

export function ThemeGlyph({
  iconKey,
  color,
  size = 22,
}: {
  iconKey: ThemeIconKey;
  color: string;
  size?: number;
}) {
  const props = { size, color, strokeWidth: 1.6 };
  switch (iconKey) {
    case 'flame':
      return <Flame {...props} />;
    case 'link':
      return <Link2 {...props} />;
    case 'sparkles':
      return <Sparkles {...props} />;
    case 'book':
      return <BookOpen {...props} />;
    case 'heart':
      return <Heart {...props} />;
    case 'dice':
      return <Dices {...props} />;
    case 'palette':
      return <Palette {...props} />;
    case 'users':
      return <Users {...props} />;
    case 'film':
      return <Film {...props} />;
    case 'music':
      return <Music {...props} />;
    case 'wine':
      return <Wine {...props} />;
    case 'moon':
      return <Moon {...props} />;
    default:
      return <Sparkles {...props} />;
  }
}

interface EventCoverProps {
  coverUrl: string | null;
  postUrl?: string | null;
  isRestrictedPreview?: boolean;
  themeId: string;
  themes?: ThemeConfig[];
  alt: string;
  iconSize?: number;
  onAllFailed?: () => void;
}

/**
 * Renders AT MOST ONE cover image.
 * Automatically resolves expired cdn.telesco.pe links via our /api/cover?post=<channel>/<id>
 * Edge-cached proxy, and falls back gracefully to a velvet theme gradient if the post is text-only.
 */
export function EventCover({
  coverUrl,
  postUrl,
  isRestrictedPreview = false,
  themeId,
  themes = DEFAULT_THEMES,
  alt,
  iconSize = 24,
  onAllFailed,
}: EventCoverProps) {
  const theme = resolveThemeMeta(themeId, themes);

  const sources = useMemo(() => {
    const list: string[] = [];
    const isCustomCover =
      Boolean(coverUrl) &&
      (coverUrl!.startsWith('data:image/') || !/telesco\.pe\//i.test(coverUrl!));

    if (isCustomCover && coverUrl) {
      list.push(coverUrl);
    }

    const postRef = !isRestrictedPreview ? extractTelegramPostRef(postUrl) : null;
    if (postRef) {
      list.push(`/api/cover?post=${encodeURIComponent(postRef)}`);
    }

    if (coverUrl && !list.includes(coverUrl)) {
      list.push(coverUrl);
    }

    return list;
  }, [coverUrl, postUrl, isRestrictedPreview]);

  const sourcesKey = sources.join('|');
  const [attemptIdx, setAttemptIdx] = useState(0);

  useEffect(() => {
    setAttemptIdx(0);
  }, [sourcesKey]);

  const activeSrc = sources[attemptIdx] ?? null;

  useEffect(() => {
    if (!activeSrc && onAllFailed) {
      onAllFailed();
    }
  }, [activeSrc, onAllFailed]);

  if (activeSrc) {
    const isExternalCdn = activeSrc.startsWith('http');
    return (
      <img
        src={activeSrc}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy={isExternalCdn ? 'no-referrer' : undefined}
        onError={() => setAttemptIdx((prev) => prev + 1)}
      />
    );
  }

  return (
    <div
      className="cover-fallback"
      style={{ background: theme.gradient }}
      aria-hidden="true"
    >
      <ThemeGlyph iconKey={theme.iconKey} color={theme.color} size={iconSize} />
    </div>
  );
}
