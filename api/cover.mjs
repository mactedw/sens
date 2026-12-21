import * as cheerio from 'cheerio';

const POST_PARAM_RE = /^[A-Za-z0-9_]{3,40}\/\d{1,10}$/;
const ALLOWED_IMAGE_HOST_RE = /^https:\/\/(?:cdn\d*\.telesco\.pe|[^/]+\.telegram\.org)\//i;

function extractFirstMediaUrlFromEmbed(html) {
  const $ = cheerio.load(html);
  const $msg = $('.tgme_widget_message').first();
  const $scope = $msg.length ? $msg : $.root();

  // Strictly check post media wrappers (never .tgme_widget_message_user_photo channel avatar!)
  const selectors = [
    '.tgme_widget_message_photo_wrap',
    '.tgme_widget_message_video_thumb',
    'i.tgme_widget_message_video_thumb',
    '.tgme_widget_message_roundvideo_thumb',
    '.link_preview_image',
  ];

  for (const sel of selectors) {
    const style = $scope.find(sel).first().attr('style') || '';
    const m = style.match(/url\(['"]?(https?:\/\/[^'")]+)['"]?\)/i);
    if (m && ALLOWED_IMAGE_HOST_RE.test(m[1])) {
      return m[1];
    }
  }

  const videoPoster = $scope.find('video[poster]').first().attr('poster') || '';
  if (videoPoster && ALLOWED_IMAGE_HOST_RE.test(videoPoster)) {
    return videoPoster;
  }

  return null;
}

/**
 * Proxies and caches a fresh single cover image directly from a public Telegram post embed.
 * Solves two problems permanently:
 *  1. cdn4.telesco.pe signed URLs expire after ~3-6 hours (returning HTTP 404).
 *  2. Partner subchannel links (e.g. t.me/sensshamans/652) and video posts also get covers,
 *     and images load fast via Vercel Edge CDN even when t.me/telesco.pe is throttled.
 */
export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    return res.end('Method not allowed');
  }

  try {
    const urlObj = new URL(req.url || '', 'http://localhost');
    const post = (urlObj.searchParams.get('post') || '').trim();

    if (!POST_PARAM_RE.test(post)) {
      res.statusCode = 400;
      return res.end('Invalid post parameter');
    }

    const embedUrl = `https://t.me/${post}?embed=1&mode=tme`;
    const embedRes = await fetch(embedUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!embedRes.ok) {
      res.statusCode = 404;
      res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=1800');
      return res.end('Post unreachable');
    }

    const html = await embedRes.text();
    const mediaUrl = extractFirstMediaUrlFromEmbed(html);

    if (!mediaUrl) {
      // Text-only or restricted post (e.g. bastión) -> frontend falls back to velvet theme gradient
      res.statusCode = 404;
      res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=7200');
      return res.end('No media in post');
    }

    const imgRes = await fetch(mediaUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        Referer: 'https://t.me/',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!imgRes.ok) {
      res.statusCode = 502;
      res.setHeader('Cache-Control', 'no-store');
      return res.end('Upstream media fetch failed');
    }

    const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await imgRes.arrayBuffer());

    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    res.setHeader(
      'Cache-Control',
      'public, max-age=86400, s-maxage=259200, stale-while-revalidate=604800'
    );
    return res.end(buf);
  } catch (err) {
    console.error('[api/cover] Error:', err?.message || err);
    res.statusCode = 504;
    res.setHeader('Cache-Control', 'no-store');
    return res.end('Cover fetch timeout');
  }
}
