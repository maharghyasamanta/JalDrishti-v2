import { parseXml, childOf, childrenOf, textOf, decodeEntities } from './xml.js';

const SACHET_FEED_MARKER_RE = /(?:CAP Disaster Alert Feeds|CAP Integrated Alert System Warning Updates|sachet\.ndma\.gov\.in\/cap_public_website\/(?:FetchXMLFile|rss\/rss_india\.xml))/i;
const DD_PAIR_RE = /<dd\b[^>]*>\s*<a\b[^>]*href=(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>\s*<\/dd>(?:\s*<dt\b[^>]*>([\s\S]*?)<\/dt>)?/gi;

function stripTagsAndDecode(raw) {
  return decodeEntities(String(raw || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ')).replace(/\s+/g, ' ').trim();
}

function parseSachetHtmlFeed(html) {
  if (typeof html !== 'string' || !SACHET_FEED_MARKER_RE.test(html)) return null;
  const dlMatch = /<dl\b[^>]*>([\s\S]*?)<\/dl>/i.exec(html);
  if (!dlMatch) return null;

  const items = [];
  DD_PAIR_RE.lastIndex = 0;
  let m;
  while ((m = DD_PAIR_RE.exec(dlMatch[1])) !== null) {
    const link = decodeEntities(String(m[1] || m[2] || '').trim());
    let guid = '';
    if (link) {
      try { guid = new URL(link).searchParams.get('identifier') || ''; } catch { /* ignore */ }
    }
    if (!guid) continue;
    items.push({
      guid,
      link,
      title: stripTagsAndDecode(m[3]),
      pubDate: stripTagsAndDecode(m[4]),
      author: '',
    });
  }
  return items;
}

/** Parse the SACHET RSS feed (XML RSS 2.0 or SACHET server-rendered HTML feed). Rejects HTML error pages. */
export function parseRss(xml) {
  try {
    const root = parseXml(xml);
    if (root.name !== 'rss' || !childOf(root, 'channel')) throw new Error('Upstream response is not an RSS feed');
    const channel = childOf(root, 'channel');
    return childrenOf(channel, 'item').map((it) => {
      const link = textOf(it, 'link');
      let guid = textOf(it, 'guid');
      if (!guid && link) {
        try { guid = new URL(link).searchParams.get('identifier') || ''; } catch { /* ignore */ }
      }
      return { guid, link, title: textOf(it, 'title'), pubDate: textOf(it, 'pubDate'), author: textOf(it, 'author') };
    });
  } catch (err) {
    const htmlItems = parseSachetHtmlFeed(xml);
    if (htmlItems !== null) return htmlItems;
    throw err;
  }
}

