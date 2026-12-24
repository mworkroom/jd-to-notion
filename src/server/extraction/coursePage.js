import { lookup } from 'node:dns';
import { get } from 'node:https';
import ipaddr from 'ipaddr.js';
import { resolveUniversityName } from '../universities/universityAliases.js';

const MAX_BYTES = 2_000_000;

export function allowedCoursePage(url, universityName) {
  const match = resolveUniversityName('', url.href);
  return url.protocol === 'https:' && !url.port && !url.username && !url.password
    && match.universityAliasMatchSource === 'domain'
    && match.universityName === universityName;
}

// Validate the actual address used by the socket, including after a redirect.
function publicLookup(hostname, options, callback) {
  lookup(hostname, { family: 4 }, (error, address, family) => {
    if (error) return callback(error);
    if (ipaddr.process(address).range() !== 'unicast') {
      return callback(new Error('Non-public address'));
    }
    callback(null, address, family);
  });
}

export async function readCoursePage(value, universityName, signal) {
  let url = new URL(value);
  for (let hop = 0; hop <= 4; hop++) {
    if (!allowedCoursePage(url, universityName)) throw new Error('Unsupported course URL');
    const response = await new Promise((resolve, reject) => {
      get(url, {
        agent: false, family: 4, lookup: publicLookup, signal,
        headers: { Accept: 'text/html, application/xhtml+xml', 'User-Agent': 'JD-to-Notion/1.0' }
      }, resolve).on('error', reject);
    });
    const { statusCode, headers } = response;
    if ([301, 302, 303, 307, 308].includes(statusCode) && headers.location) {
      response.destroy();
      url = new URL(headers.location, url);
      continue;
    }
    if (statusCode !== 200 || !/^(text\/html|application\/xhtml\+xml)\b/i.test(headers['content-type'])) {
      response.destroy();
      throw new Error('No course HTML');
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of response) {
      size += chunk.length;
      if (size > MAX_BYTES) throw new Error('Course page is too large');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
  }
  throw new Error('Too many redirects');
}
