import { DomUtils, parseDocument } from 'htmlparser2';
import { deriveProgrammeFields, normalizeWhitespace, splitProgrammeName } from '../../shared/normalization.js';
import { allowedCoursePage } from './coursePage.js';

function textOf(node) {
  return normalizeWhitespace(DomUtils.textContent(node));
}

function cleanTitle(value) {
  return normalizeWhitespace(value)
    .split(/\s*[|]\s*|\s+[–—-]\s+(?=.*(?:University|College|School of|U[A-Z]{2,}))/i)[0]
    .replace(/\s+(?:entry requirements|fees and funding|how to apply)$/i, '')
    .replace(/\s*\([A-Z0-9]{4}\)$/i, (suffix) => /\d/.test(suffix) ? '' : suffix)
    .trim();
}

function isUsableTitle(name) {
  return name.length >= 3 && name.length <= 180
    && !/^(?:study|courses?|undergraduate|postgraduate|entry requirements|fees|how to apply|home|search|university of .+|.+ university)$/i.test(name)
    && !/access denied|page not found|404|just a moment|forbidden|captcha|verify you are human|cookie policy|sign in/i.test(name);
}

export function parseCoursePage(html, code = '') {
  const root = parseDocument(html);
  const elements = (tag) => DomUtils.getElementsByTagName(tag, root.children);
  const headings = elements('h1').map(textOf);
  const meta = elements('meta');
  const options = elements('h3').filter((node) =>
    /^[A-Z0-9]{4}$/i.test(node.attribs['data-option']) && /\bucas-/i.test(node.attribs.class));
  const option = options.find((node) => node.attribs['data-option'].toUpperCase() === code);
  const codes = new Set(options.map((node) => node.attribs['data-option'].toUpperCase()));
  for (const node of meta) {
    if (/^(?:allucascodes|programmecode|ucas[_-]?code)$/i.test(node.attribs.name)) {
      for (const token of (node.attribs.content ?? '').toUpperCase().split(/[\s,]+/)) {
        if (/^[A-Z0-9]{4}$/.test(token) && /\d/.test(token) && /[A-Z]/.test(token)) codes.add(token);
      }
    }
  }
  // Leeds also lists UCAS codes for unrelated recommendations below the course.
  for (const term of elements('dt')) {
    if (!/key-facts/i.test(term.attribs.class) || !/^UCAS code$/i.test(textOf(term))) continue;
    const value = DomUtils.nextElementSibling(term);
    if (value?.name === 'dd' && /^[A-Z0-9]{4}$/i.test(textOf(value))) codes.add(textOf(value).toUpperCase());
  }
  if (!codes.size) {
    const body = elements('body')[0] ?? root;
    const content = DomUtils.getElements({ tag_type: 'text' }, body.children)
      .filter((node) => !['script', 'style'].includes(node.parent?.name))
      .map((node) => node.data).join(' ').replace(/\s+/g, ' ');
    for (const match of content.matchAll(/\bUCAS\s*\(?\s*code\s*:?\s*([A-Z0-9]{4})(?![a-z0-9])/gi)) {
      if (/\d/.test(match[1]) && /[a-z]/i.test(match[1])) codes.add(match[1].toUpperCase());
    }
  }
  const pageCodes = [...codes];
  const codeStatus = !code ? null : !codes.size ? 'unverified' : codes.has(code) ? 'matched' : 'mismatch';
  const titles = [
    ...headings,
    ...meta.filter((node) => node.attribs.property === 'og:title').map((node) => node.attribs.content),
    ...elements('title').slice(0, 1).map(textOf)
  ].map(cleanTitle).filter(isUsableTitle);
  const withDegree = titles.find((name) => splitProgrammeName(name).degreeLabel);
  const name = option ? cleanTitle(textOf(option)) : withDegree || titles[0] || '';
  const info = { name, codeStatus, pageCodes };
  if (codeStatus === 'mismatch') return { ...info, status: 'mismatch' };
  if (codes.size > 1 && !option) return { ...info, status: 'ambiguous' };
  if (!isUsableTitle(name)) return { ...info, status: 'unrecognized', name: '' };
  return { ...info, status: 'found' };
}

export async function enrichCourses(extraction, readPage) {
  const cache = new Map();
  const deadline = AbortSignal.timeout(12_000);
  const queue = extraction.programmes.values();
  async function worker() {
    for (const programme of queue) {
      const url = programme.programmeUrl;
      let result;
      try {
        if (!allowedCoursePage(new URL(url), programme.universityName)) {
          result = { status: 'unsupported' };
        } else {
          if (!cache.has(url)) {
            const signal = AbortSignal.any([deadline, AbortSignal.timeout(8_000)]);
            cache.set(url, readPage(url, programme.universityName, signal));
          }
          result = parseCoursePage(await cache.get(url), programme.ucasCode);
        }
      } catch {
        result = { status: 'unavailable' };
      }
      if (result.status === 'found' && !splitProgrammeName(result.name).degreeLabel) {
        // A bare page heading can also be a navigation label or an error page.
        const subject = splitProgrammeName(programme.programmeNameOriginal).subject;
        const words = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        const title = words(result.name);
        if (!title || (title !== words(subject) && !words(new URL(url).pathname).includes(title))) {
          result.status = 'unrecognized';
        }
      }
      programme.officialCourse = { url, ...result };
      Object.assign(programme, deriveProgrammeFields(programme));
    }
  }
  await Promise.all(Array.from({ length: Math.min(5, extraction.programmes.length) }, worker));
  extraction.extractionWarnings = extraction.extractionWarnings.filter((warning) =>
    warning.code !== 'orphan_url' || !extraction.programmes[warning.programmeIndex]?.notionMajorNameProposed);
}
