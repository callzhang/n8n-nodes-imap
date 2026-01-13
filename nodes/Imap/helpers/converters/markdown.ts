/**
 * Markdown and HTML Conversion Utilities
 * Handles conversion between HTML, Markdown, and plain text formats
 */

import { NodeHtmlMarkdown } from 'node-html-markdown';

/**
 * Convert HTML to clean markdown
 * Simple approach: let node-html-markdown do the conversion, then clean up
 */
export function htmlToMarkdown(html: string): string {
  if (!html) return '';

  // Let node-html-markdown do the heavy lifting
  const nhm = new NodeHtmlMarkdown({
    ignore: ['script', 'style', 'meta', 'link', 'head'],
    maxConsecutiveNewlines: 2,
  });

  let markdown = nhm.translate(html);

  // Simple cleanup - remove non-text elements
  markdown = markdown
    // Remove all images
    .replace(/!\[.*?\]\([^)]*\)/g, '[Image]')
    .replace(/\[Image removed - base64 data\]/g, '[Image]')
    .replace(/\[Large image data removed\]/g, '[Image]')

    // Remove excessive separators
    .replace(/-{10,}/g, '---')
    .replace(/\|{10,}/g, '|')

    // Remove excessive line breaks
    .replace(/\n{3,}/g, '\n\n')

    // Remove empty lines with just spaces
    .replace(/^\s+$/gm, '')

    // Remove excessive whitespace
    .replace(/[ \t]+/g, ' ')

    // Clean up blockquotes
    .replace(/^>\s*$/gm, '')
    .replace(/^>\s*\n/gm, '')

    // Simplify long URLs - handle byte code and excessive length
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, text, url) => {
      try {
        const decodedUrl = decodeURIComponent(url);
        if (url.includes('%') && url.length > 200) {
          return text;
        }
        if (decodedUrl.length > 500) {
          return text;
        }
        if (text === url || text.length > 30) {
          return text;
        }
        return match;
      } catch (e) {
        return text;
      }
    })

    // Handle plain URLs in text (not in markdown links)
    .replace(/(https?:\/\/[^\s]+)/g, (match, url) => {
      try {
        const decodedUrl = decodeURIComponent(url);
        if (url.includes('%') && url.length > 200) {
          return '[Long URL]';
        }
        if (decodedUrl.length > 500) {
          return '[Long URL]';
        }
        return match;
      } catch (e) {
        return '[Long URL]';
      }
    })

    // Remove excessive markdown formatting
    .replace(/\*\*\*\*/g, '**')
    .replace(/____/g, '__')

    // Clean up common email formatting issues
    .replace(/Best，/g, 'Best,')
    .replace(/best，/g, 'best,')

    // Final cleanup
    .trim();

  return markdown;
}

/**
 * Clean HTML by removing unreadable tags and attributes
 * Optimized for email content processing
 */
export function cleanHtml(html: string): string {
  if (!html) return '';

  // Remove script and style tags completely
  let cleaned = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
  cleaned = cleaned.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');

  // Remove comments
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, '');

  // Remove base64 images (very large content)
  cleaned = cleaned.replace(/<img[^>]*src\s*=\s*["']data:image\/[^"']*["'][^>]*>/gi, '<img src="[Image removed - base64 data]">');

  // Remove large base64 data URLs
  cleaned = cleaned.replace(/data:image\/[^;]+;base64,[A-Za-z0-9+/=]{100,}/gi, '[Large image data removed]');

  // Clean up URLs with excessive byte code/URL encoding
  cleaned = cleaned.replace(/href\s*=\s*["']([^"']*%[0-9A-Fa-f]{2}[^"']{200,})["']/gi, (match, url) => {
    try {
      const decoded = decodeURIComponent(url);
      if (decoded.length > 500) {
        const truncated = decoded.substring(0, 200) + '...[truncated]';
        return `href="${truncated}"`;
      }
      return match;
    } catch (e) {
      const truncated = url.substring(0, 200) + '...[truncated]';
      return `href="${truncated}"`;
    }
  });

  // Clean up src attributes with excessive byte code
  cleaned = cleaned.replace(/src\s*=\s*["']([^"']*%[0-9A-Fa-f]{2}[^"']{200,})["']/gi, (match, url) => {
    try {
      const decoded = decodeURIComponent(url);
      if (decoded.length > 500) {
        const truncated = decoded.substring(0, 200) + '...[truncated]';
        return `src="${truncated}"`;
      }
      return match;
    } catch (e) {
      const truncated = url.substring(0, 200) + '...[truncated]';
      return `src="${truncated}"`;
    }
  });

  // Remove all style attributes
  cleaned = cleaned.replace(/\s*style\s*=\s*["'][^"']*["']/gi, '');

  // Remove class attributes
  cleaned = cleaned.replace(/\s*class\s*=\s*["'][^"']*["']/gi, '');

  // Remove id attributes
  cleaned = cleaned.replace(/\s*id\s*=\s*["'][^"']*["']/gi, '');

  // Remove other common attributes that don't affect readability
  cleaned = cleaned.replace(/\s*(width|height|border|cellpadding|cellspacing|align|valign)\s*=\s*["'][^"']*["']/gi, '');

  // Convert common tags to simpler equivalents
  cleaned = cleaned.replace(/<div[^>]*>/gi, '<p>');
  cleaned = cleaned.replace(/<\/div>/gi, '</p>');
  cleaned = cleaned.replace(/<span[^>]*>/gi, '');
  cleaned = cleaned.replace(/<\/span>/gi, '');

  // Convert line breaks
  cleaned = cleaned.replace(/<br\s*\/?>/gi, '\n');
  cleaned = cleaned.replace(/<br\s*>/gi, '\n');

  // Remove empty paragraphs
  cleaned = cleaned.replace(/<p[^>]*>\s*<\/p>/gi, '');
  cleaned = cleaned.replace(/<p[^>]*>&nbsp;<\/p>/gi, '');

  // Clean up excessive whitespace
  cleaned = cleaned.replace(/\s+/g, ' ');
  cleaned = cleaned.replace(/\n\s*\n/g, '\n\n');

  return cleaned.trim();
}

/**
 * Convert HTML to plain text
 * Used for generating text content from HTML when no plain text is available
 */
export function htmlToText(html: string): string {
  if (!html) return '';

  // Remove script and style elements completely
  let text = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
  text = text.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');

  // Convert HTML elements to plain text
  text = text
    .replace(/<br[^>]*>/gi, '\n')
    .replace(/<p[^>]*>(.*?)<\/p>/gi, '\n\n$1\n\n')
    .replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/gi, '\n\n$1\n\n')
    .replace(/<div[^>]*>(.*?)<\/div>/gi, '\n$1\n')
    .replace(/<ul[^>]*>(.*?)<\/ul>/gi, '\n$1\n')
    .replace(/<ol[^>]*>(.*?)<\/ol>/gi, '\n$1\n')
    .replace(/<li[^>]*>(.*?)<\/li>/gi, '• $1\n')
    .replace(/<blockquote[^>]*>(.*?)<\/blockquote>/gi, '\n> $1\n')
    .replace(/<a[^>]*href=["']([^"']*)["'][^>]*>(.*?)<\/a>/gi, (match, url, text) => {
      try {
        const decodedUrl = decodeURIComponent(url);
        if (url.includes('%') && url.length > 200) {
          return text;
        }
        if (decodedUrl.length > 500) {
          return text;
        }
        return `${text} (${url})`;
      } catch (e) {
        return text;
      }
    })
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/(https?:\/\/[^\s]+)/g, (match, url) => {
      try {
        const decodedUrl = decodeURIComponent(url);
        if (url.includes('%') && url.length > 200) {
          return '[Long URL]';
        }
        if (decodedUrl.length > 500) {
          return '[Long URL]';
        }
        return match;
      } catch (e) {
        return '[Long URL]';
      }
    })
    .replace(/\n\s*\n\s*\n/g, '\n\n')
    .replace(/^\s+|\s+$/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n /g, '\n')
    .replace(/ \n/g, '\n');

  return text.trim();
}

/**
 * Extract JSON from mixed content that may contain markdown code blocks
 * Handles cases where content starts with ```json but contains mixed data
 */
export function extractJsonFromMixedContent(content: string): { json: any; remainingContent: string } | null {
  if (!content) return null;

  try {
    const parsed = JSON.parse(content);
    return { json: parsed, remainingContent: '' };
  } catch (e) {
    const jsonBlockMatch = content.match(/```json\s*\n?([\s\S]*?)\n?```/);
    if (jsonBlockMatch) {
      try {
        const jsonContent = jsonBlockMatch[1].trim();
        const parsed = JSON.parse(jsonContent);
        const remainingContent = content.replace(jsonBlockMatch[0], '').trim();
        return { json: parsed, remainingContent };
      } catch (e) {
        return null;
      }
    }

    const lines = content.split('\n');
    let jsonLines: string[] = [];
    let jsonEndIndex = -1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (jsonLines.length === 0 && !line) continue;

      if (line.startsWith('{') || line.startsWith('[') || jsonLines.length > 0) {
        jsonLines.push(line);
        try {
          const jsonString = jsonLines.join('\n');
          JSON.parse(jsonString);
          jsonEndIndex = i;
          break;
        } catch (e) {
          // Continue collecting lines
        }
      } else if (jsonLines.length > 0) {
        break;
      }
    }

    if (jsonEndIndex >= 0) {
      try {
        const jsonString = jsonLines.join('\n');
        const parsed = JSON.parse(jsonString);
        const remainingContent = lines.slice(jsonEndIndex + 1).join('\n').trim();
        return { json: parsed, remainingContent };
      } catch (e) {
        return null;
      }
    }

    return null;
  }
}

/**
 * Clean and validate extracted JSON data
 * Removes excessive whitespace and validates structure
 */
export function cleanExtractedJson(jsonData: any): any {
  if (!jsonData || typeof jsonData !== 'object') {
    return jsonData;
  }

  const cleanObject = (obj: any): any => {
    if (Array.isArray(obj)) {
      return obj.map(cleanObject);
    } else if (obj && typeof obj === 'object') {
      const cleaned: any = {};
      for (const [key, value] of Object.entries(obj)) {
        const cleanKey = key.trim();
        if (cleanKey) {
          cleaned[cleanKey] = cleanObject(value);
        }
      }
      return cleaned;
    } else if (typeof obj === 'string') {
      return obj.replace(/\s+/g, ' ').trim();
    }
    return obj;
  };

  return cleanObject(jsonData);
}

/**
 * Alternative implementation using extract-json-from-string package
 */
export function extractJsonWithPackage(content: string): { json: any; remainingContent: string } | null {
  return extractJsonFromMixedContent(content);
}
