import test from 'node:test';
import assert from 'node:assert/strict';
import { mockExtractJandiMessage as extract, validateExtraction } from '../src/server/extraction/mockExtractor.js';
import { allowedCoursePage } from '../src/server/extraction/coursePage.js';
import { enrichCourses, parseCoursePage } from '../src/server/extraction/officialCourses.js';
import { validatePreviewRequest } from '../src/server/notion/notionPreviewService.js';
import { validateCreationRequest } from '../src/server/notion/notionCreationService.js';
import { getMajorSearchKey } from '../src/shared/normalization.js';
import { isSopReviewRequest } from '../src/shared/sopReview.js';

const header = [
  '테스트담당',
  '2026/12/24 AM 08:43',
  '[업무요청] 테스트님 입학요강 요청 (UCAS)',
  '안녕하세요! @Marion Lee (정규감수)'
];
const ucas = [
  ...header,
  '브리스톨대 심리학학사(C801)',
  'https://www.bristol.ac.uk/study/undergraduate/2027/psychology/bsc-psychology',
  '리즈대 심리학학사(6L97) https://courses.leeds.ac.uk/g492/advanced-psychology-mpsyc-bsc',
  '리버풀대 심리학학사',
  '(C800) https://www.liverpool.ac.uk/courses/psychology-bsc-hons',
  '노팅엄대 철학과심리학 학사(V505) https://www.nottingham.ac.uk/studywithus/ugstudy/courses/UG/Philosophy-and-Psychology-BA-Jt-Hons.html',
  '퀸메리런던대 심리학 학사 (C800)',
  'https://www.qmul.ac.uk/undergraduate/coursefinder/courses/2027/psychology'
].join('\n');
const options = '<h1>Psychology</h1><h3 class="option-header ucas-C800" data-option="C800">Psychology <span>BSc (Hons)</span></h3>' +
  '<h3 class="option-header ucas-C80Y" data-option="C80Y">Psychology with Year Abroad BSc (Hons)</h3>';
const pages = {
  Bristol: '<meta name="ucas_code" content="C801"><h1>BSc Psychology (C801)</h1>',
  Leeds: '<h1>Advanced Psychology MPsyc, BSc</h1><dl><dt class="uol-key-facts__term">UCAS code</dt><dd>6L97</dd></dl>' +
    '<h2>Related courses</h2><dt>UCAS code</dt><dd>C800</dd>',
  Liverpool: '<title>Psychology BSc (Hons) | Courses | University of Liverpool</title><h1>Psychology</h1>UCAS code C800',
  Nottingham: '<meta property="og:title" content="Philosophy and Psychology BA Jt (Hons) | University of Nottingham"><p>UCAS code V505</p>',
  'Queen Mary': options
};

test('UCAS rows compare official names, preserve Korean source, and use identical preview and creation keys', async () => {
  const data = extract(ucas);
  assert.equal(data.requestType, 'admissions');
  await enrichCourses(data, async (_, university) => pages[university]);
  assert.deepEqual(validateExtraction(data), {});
  assert.deepEqual(data.extractionWarnings, []);
  assert.deepEqual(data.programmes.map(p => p.ucasCode), ['C801', '6L97', 'C800', 'V505', 'C800']);
  assert.ok(data.programmes.every(p => p.officialCourse.codeStatus === 'matched' && p.officialNameDiffers));
  assert.equal(data.programmes[1].rawProgrammeName, '심리학학사(6L97)');
  assert.equal(data.programmes[2].programmeNameOriginal, '심리학학사');
  const names = ['Psychology BSc', 'Advanced Psychology MPsyc, BSc', 'Psychology BSc',
    'Philosophy and Psychology BA Jt', 'Psychology BSc'];
  const request = { ...data, clientMode: 'new' };
  for (const result of [data, validatePreviewRequest(request), validateCreationRequest(request)]) {
    assert.deepEqual(result.programmes.map(p => p.notionMajorNameProposed), names);
    assert.deepEqual(result.programmes.map(p => p.majorSearchKey), names.map(getMajorSearchKey));
  }
  assert.notEqual(getMajorSearchKey('Psychology MSc'), getMajorSearchKey('Psychology BSc'));
  assert.equal(getMajorSearchKey('BSc Psychology'), getMajorSearchKey('Psychology BSc (Hons)'));
  request.programmes[1].notionMajorNameOverride = 'Manual BSc';
  assert.equal(validatePreviewRequest(request).programmes[1].notionMajorNameProposed, 'Manual BSc');
});

test('SOP excludes mentions, URL contents and Philosophy but retains Korean-adjacent review rounds', () => {
  assert.equal(isSopReviewRequest('감수 Philosophy and Psychology'), false);
  assert.equal(isSopReviewRequest('감수 https://example.org/sop/files'), false);
  assert.equal(isSopReviewRequest('입학요강 SOP 필요 여부 @담당자 (정규감수)'), false);
  assert.equal(isSopReviewRequest('SOP2차감수 부탁드립니다.'), true);
  assert.equal(isSopReviewRequest('PS 감수'), true);
});

test('Korean headings reset the previous university even without an alias, a first number or punctuation', async () => {
  for (const first of ['', '1', '1 ', '1. ']) {
    const data = extract([...header, first + '에딘버러', 'MSc Business Analytics',
      'https://www.business-school.ed.ac.uk/msc/business-analytics/entry-requirements',
      '2. 엑시터', 'MSc Business Analytics', 'https://www.exeter.ac.uk/masters-degrees/msc-business-analytics/',
      '3. 리즈', 'Business Analytics and Decision Sciences MSc', 'https://courses.leeds.ac.uk/g503/business-analytics-and-decision-sciences-msc',
      '4. KCL', 'Human Resource Management & Organisational Analysis MSc', 'https://www.kcl.ac.uk/study/postgraduate-taught/courses/human-resource-management-and-organisational-analysis-msc'
    ].join('\n'));
    assert.deepEqual(data.extractionWarnings, []);
    assert.deepEqual(data.programmes.map(p => p.rawUniversityName), ['에딘버러', '엑시터', '리즈', 'KCL']);
    assert.deepEqual(data.programmes.map(p => p.universityName), ['Edinburgh', 'Exeter', 'Leeds', 'KCL']);
    await enrichCourses(data, async (_, university) => ({
      Edinburgh: '<h1>Business Analytics entry requirements</h1>',
      Exeter: '<title>MSc Business Analytics | University of Exeter</title>',
      Leeds: '<h1>Business Analytics and Decision Sciences MSc</h1>',
      KCL: '<h1>Study</h1><h1>Human Resource Management &amp; Organisational Analysis MSc</h1>'
    })[university]);
    assert.ok(data.programmes.every(p => p.officialCourse.status === 'found' && !p.officialNameDiffers));
  }
});

test('URL-only rows survive lookup failures and duplicate pages are read once per request', async () => {
  const data = extract([...header, 'https://www.bristol.ac.uk/bsc-psychology',
    'https://www.exeter.ac.uk/failed', 'https://www.bristol.ac.uk/bsc-psychology',
    'https://example.org/unknown'].join('\n'));
  let calls = 0;
  await enrichCourses(data, async (_, university) => {
    calls++;
    if (university === 'Exeter') throw new Error('timeout');
    return pages[university];
  });
  assert.equal(calls, 2);
  assert.deepEqual(data.programmes.map(p => p.officialCourse.status), ['found', 'unavailable', 'found', 'unsupported']);
  assert.deepEqual(data.extractionWarnings.map(w => w.programmeIndex), [1, 3]);
  assert.equal(data.programmes[0].notionMajorNameProposed, 'Psychology BSc');
});

test('UCAS options require a unique code and an edited URL invalidates an earlier page match', async () => {
  assert.equal(parseCoursePage(pages.Leeds, 'C800').status, 'mismatch');
  assert.equal(parseCoursePage(options).status, 'ambiguous');
  assert.equal(parseCoursePage(options, 'C80Y').name, 'Psychology with Year Abroad BSc (Hons)');
  assert.equal(parseCoursePage('<title>Access Denied</title>').status, 'unrecognized');
  const data = extract([...header, 'Psychology BSc (C999) https://www.qmul.ac.uk/psychology'].join('\n'));
  await enrichCourses(data, async () => options);
  assert.equal(data.programmes[0].officialCourse.status, 'mismatch');
  assert.equal(data.programmes[0].notionMajorNameProposed, '');
  assert.throws(() => validatePreviewRequest({ ...data, clientMode: 'new' }));
  const programme = data.programmes[0];
  programme.officialCourse = { url: programme.programmeUrl, status: 'found', name: 'Other BSc' };
  programme.programmeUrl += '/new';
  assert.equal(validatePreviewRequest({ ...data, clientMode: 'new' }).programmes[0].notionMajorNameProposed, 'Psychology BSc');
});

test('only HTTPS on the same registered university is eligible on every hop', () => {
  assert.equal(allowedCoursePage(new URL('https://courses.leeds.ac.uk/course'), 'Leeds'), true);
  for (const url of ['http://leeds.ac.uk', 'https://www.leeds.ac.uk:8123', 'https://localhost',
    'https://127.0.0.1/', 'https://leeds.ac.uk.example.org', 'https://user@leeds.ac.uk', 'https://www.exeter.ac.uk']) {
    assert.equal(allowedCoursePage(new URL(url), 'Leeds'), false);
  }
});
