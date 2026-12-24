import { expect, test } from '@playwright/test';

const extractionFixture = {
  extraction: {
    requestType: 'admissions',
    requesterName: '테스트 담당자',
    requestDateTime: '2026-08-24T09:00:00+09:00',
    studentName: '김테스트',
    programmes: [
      {
        rawUniversityName: 'University of Warwick',
        universityName: 'University of Warwick',
        programmeNameOriginal: 'MSc Computer Science',
        programmeUrl: 'https://warwick.ac.uk/study/postgraduate/courses/msc-computer-science/'
      }
    ],
    extractionWarnings: [],
    sopReview: null
  },
  errors: {}
};

const sopExtractionFixture = {
  extraction: {
    requestType: 'sop_review',
    requesterName: '테스트 담당자',
    requestDateTime: '2026-08-25T09:00:00+09:00',
    studentName: '김테스트',
    programmes: [],
    extractionWarnings: [],
    sopReview: {
      round: 1,
      language: '영문'
    }
  },
  errors: {}
};

const googleStatusFixture = {
  ok: true,
  enabled: true,
  writeEnabled: true,
  ready: true,
  target: {
    name: '26년 9월'
  }
};

const googlePreviewFixture = {
  ok: true,
  target: {
    name: '26년 9월'
  },
  counts: {
    discovered: 3,
    synced: 0,
    unsynced: 3,
    readyPages: 2,
    heldPages: 1,
    outputRows: 1
  },
  rows: [
    {
      outputGroupKey: 'fixture-output-group',
      pageIds: ['work-log-1', 'work-log-2'],
      values: {
        C: 1.5,
        D: '테스트 담당자',
        E: '김테스트',
        F: 'University of Warwick - Computer Science MSc',
        G: '입학 요강'
      }
    }
  ],
  held: [
    {
      title: '입학 요강 보류 그룹',
      pageIds: ['work-log-3'],
      reasons: [
        {
          message: 'Hours를 입력해주세요.'
        }
      ]
    }
  ],
  syncHistory: {
    latestSyncedAt: '2026-08-24T08:30:00+09:00'
  }
};

const notionPreviewFixture = {
  ok: true,
  requestType: 'admissions',
  blockingIssues: [],
  agent: {
    status: 'matched',
    requestedName: '테스트 담당자',
    selected: {
      id: 'agent-1',
      name: '테스트 담당자',
      url: 'https://www.notion.so/agent-1'
    },
    candidates: []
  },
  student: {
    mode: 'new',
    baseName: '김테스트',
    existingFamily: [],
    suggestedStudentName: '김테스트',
    selectedStudentId: null,
    proposedAction: 'create'
  },
  programmes: [
    {
      index: 0,
      university: {
        status: 'matched',
        requestedName: 'University of Warwick',
        selected: {
          id: 'university-1',
          name: 'University of Warwick',
          url: 'https://www.notion.so/university-1'
        },
        candidates: []
      },
      major: {
        status: 'matched',
        requestedOriginalName: 'MSc Computer Science',
        searchKey: 'computer science',
        proposedCreateName: 'Computer Science MSc',
        selected: {
          id: 'major-1',
          name: 'Computer Science MSc',
          url: 'https://www.notion.so/major-1'
        },
        candidates: []
      },
      officialProgrammeName: 'MSc Computer Science',
      programmeUrl: 'https://warwick.ac.uk/study/postgraduate/courses/msc-computer-science/',
      needsMajorNameReview: false,
      degreeNameWarning: null
    }
  ],
  workLog: {
    title: '입학 요강 1',
    titles: ['입학 요강 1'],
    count: 1,
    deadline: '2026-08-26',
    category: '입학 요강',
    requestSeason: '2026/27'
  },
  phase3Plan: {
    canCreate: false,
    reasons: ['Fixture에서는 실제 Notion 쓰기를 사용하지 않습니다.'],
    studentAction: 'create',
    universitiesToCreate: [],
    majorsToCreate: []
  }
};

const notionCreationFixture = {
  ok: true,
  finalStudentName: '김테스트',
  student: {
    id: 'student-created-1',
    name: '김테스트',
    url: 'https://www.notion.so/student-created-1'
  },
  universities: [
    {
      action: 'reuse',
      id: 'university-1',
      name: 'University of Warwick',
      url: 'https://www.notion.so/university-1'
    }
  ],
  majors: [
    {
      action: 'reuse',
      id: 'major-1',
      name: 'Computer Science MSc',
      url: 'https://www.notion.so/major-1'
    }
  ],
  workLogs: [
    {
      id: 'work-log-created-1',
      title: '입학 요강 1',
      url: 'https://www.notion.so/work-log-created-1'
    }
  ]
};

test('Google Sheets 미리보기와 확인 동기화가 격리된 fixture에서 동작한다', async ({ page }) => {
  const api = await installApiFixtures(page);

  await page.goto('/');

  await expect(page).toHaveTitle('JD to Notion');
  await expect(page.locator('#google-sheets-target')).toHaveText('26년 9월');
  await expect(page.locator('#google-sheets-unsynced')).toHaveText('3건');
  await expect(page.locator('#google-sheets-output-rows')).toHaveText('1행');
  await expect(page.locator('#google-sheets-preview')).toContainText('Computer Science MSc');
  await expect(page.locator('#google-sheets-held')).toContainText('Hours를 입력해주세요.');

  const syncButton = page.getByRole('button', { name: '1행 Google Sheets에 전송' });
  await expect(syncButton).toBeEnabled();
  page.once('dialog', async (dialog) => {
    expect(dialog.type()).toBe('confirm');
    expect(dialog.message()).toContain('C:G만 기록하며 A:B는 변경하지 않습니다.');
    await dialog.accept();
  });
  await syncButton.click();

  await expect(page.locator('#google-sheets-result')).toContainText('1행 전송 완료');
  expect(api.syncRequests).toEqual([
    {
      mode: 'controlled',
      confirm: true,
      outputGroupKeys: ['fixture-output-group']
    }
  ]);
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
  await expectNoHorizontalOverflow(page);
});

test('JANDI 분석부터 Notion 미리보기와 Word 준비까지 주요 화면 상태가 이어진다', async ({ page }) => {
  const api = await installApiFixtures(page);

  await page.goto('/');
  await page.locator('#jandi-message').fill('브라우저 회귀 테스트용 JANDI 요청');
  await page.getByRole('button', { name: 'Analyze' }).click();

  await expect(page.locator('#analysis-status')).toContainText('Extraction complete');
  await expect(page.locator('#review-section')).toBeVisible();
  await expect(page.locator('#requester-name')).toHaveValue('테스트 담당자');
  await expect(page.locator('#student-name')).toHaveValue('김테스트');
  await expect(page.locator('#programme-list')).toContainText('Computer Science MSc');
  await expect(page.locator('#word-status')).toHaveText('준비 완료');

  await page.getByRole('button', { name: 'Notion 항목 확인' }).click();

  await expect(page.locator('#notion-status')).toHaveText('연결 및 스키마 정상');
  await expect(page.locator('#notion-preview-status')).toHaveText('미리보기가 끝났습니다.');
  await expect(page.locator('#creation-plan')).toBeVisible();
  await expect(page.locator('#create-notion-button')).toBeDisabled();
  await expect(page.locator('#word-summary')).toContainText('Computer Science MSc');
  await expect(page.locator('#generate-word-button')).toBeEnabled();

  await page.getByRole('button', { name: 'Word 파일 만들기' }).click();

  await expect(page.locator('#word-result')).toContainText('Word 파일 생성 완료');
  await expect(page.locator('#word-result')).toContainText('[2026입학요강] 김테스트님_MSc Computer Science.docx');
  expect(api.wordRequests).toEqual([
    {
      studentName: '김테스트',
      degree: '석사',
      filename: '[2026입학요강] 김테스트님_MSc Computer Science.docx',
      programmeLabel: 'MSc Computer Science',
      programmes: [
        {
          rawUniversityName: 'University of Warwick',
          reviewedMajorName: 'Computer Science MSc',
          programmeUrl: 'https://warwick.ac.uk/study/postgraduate/courses/msc-computer-science/'
        }
      ]
    }
  ]);
  await expectNoHorizontalOverflow(page);

  await page.getByRole('button', { name: 'Clear' }).click();

  await expect(page.locator('#review-section')).toBeHidden();
  await expect(page.locator('#notion-preview-section')).toBeHidden();
  await expect(page.locator('#word-generation-section')).toBeHidden();
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
});

test('요청 검토 패널에서 학과 추가 - 수정 - 삭제와 검증 상태가 이어진다', async ({ page }) => {
  const api = await installApiFixtures(page);

  await page.goto('/');
  await page.locator('#jandi-message').fill('요청 검토 패널 회귀 테스트');
  await page.getByRole('button', { name: 'Analyze' }).click();

  await page.getByRole('button', { name: 'Add programme' }).click();

  await expect(page.locator('#programme-list .programme-row')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Notion 항목 확인' })).toBeDisabled();

  await page.locator('[data-programme-index="1"][data-field="universityName"]').fill('York');
  await page.locator('[data-programme-index="1"][data-field="notionMajorNameOverride"]').fill('MSc Data Science');
  await page.locator('[data-programme-index="1"][data-field="programmeUrl"]').fill('https://www.york.ac.uk/study/postgraduate-taught/courses/msc-data-science/');

  await expect(page.locator('#programme-list .programme-row').nth(1)).toContainText('York - Data Science MSc');
  await expect(page.getByRole('button', { name: 'Notion 항목 확인' })).toBeEnabled();

  await page.getByRole('button', { name: 'Remove programme 2' }).click();

  await expect(page.locator('#programme-list .programme-row')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Notion 항목 확인' })).toBeEnabled();
  expect(api.notionPreviewRequests).toEqual([]);
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
  await expectNoHorizontalOverflow(page);
});

test('URL 학위가 요청글보다 우선하며 Proposed Notion Major name을 직접 수정할 수 있다', async ({ page }) => {
  const conflictingDegreeExtraction = {
    extraction: {
      requestType: 'admissions',
      requesterName: '테스트 담당자',
      requestDateTime: '2026-09-14T21:00:00+09:00',
      studentName: '조명상',
      programmes: [
        {
          universityName: 'University of Birmingham',
          programmeNameOriginal: 'MA Educational Leadership and Management',
          programmeUrl: 'https://www.birmingham.ac.uk/study/postgraduate/subjects/teacher-education-courses/educational-leadership-and-management-ma'
        },
        {
          universityName: 'University of Manchester',
          programmeNameOriginal: 'MSc Educational Leadership',
          programmeUrl: 'https://www.manchester.ac.uk/study/masters/courses/list/08289/ma-educational-leadership/'
        },
        {
          universityName: 'University of Nottingham',
          programmeNameOriginal: 'MA Educational Leadership and Management',
          programmeUrl: 'https://www.nottingham.ac.uk/pgstudy/course/taught/management-msc'
        }
      ],
      extractionWarnings: []
    },
    errors: {}
  };
  const api = await installApiFixtures(page, {
    extractionResponse: conflictingDegreeExtraction
  });

  await page.goto('/');
  await page.locator('#jandi-message').fill('조명상님 학위 충돌 회귀 테스트');
  await page.getByRole('button', { name: 'Analyze' }).click();

  const proposedInputs = page.locator('[data-field="notionMajorNameOverride"]');
  await expect(proposedInputs.nth(0)).toHaveValue('Educational Leadership and Management MA');
  await expect(proposedInputs.nth(1)).toHaveValue('Educational Leadership MA');
  await expect(proposedInputs.nth(2)).toHaveValue('Educational Leadership and Management MSc');
  await expect(page.locator('#programme-list')).toContainText('요청글의 MSc 대신 URL 기준 MA로 자동 보정했습니다.');
  await expect(page.locator('#programme-list')).toContainText('요청글의 MA 대신 URL 기준 MSc로 자동 보정했습니다.');

  const manchesterProposed = proposedInputs.nth(1);
  await manchesterProposed.focus();
  await manchesterProposed.evaluate((input) => {
    input.setSelectionRange(input.value.length - 2, input.value.length);
  });
  await manchesterProposed.press('Delete');
  await expect(manchesterProposed).toHaveValue('Educational Leadership ');
  await manchesterProposed.type('MEd');
  await expect(manchesterProposed).toHaveValue('Educational Leadership MEd');
  await manchesterProposed.press('Tab');

  await expect(page.locator('[data-programme-index="1"][data-field="notionMajorNameOverride"]')).toHaveValue('Educational Leadership MEd');
  await expect(page.locator('#programme-list .programme-row').nth(1)).toContainText('University of Manchester - Educational Leadership MEd');
  await expect(page.locator('#programme-list .programme-row').nth(1)).toContainText('직접 수정한 Notion 학과명을 사용합니다.');
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
  await expectNoHorizontalOverflow(page);
});

test('공식 과정과 원문을 비교하고 직접 수정한 학과명으로 미리보기를 요청한다', async ({ page }) => {
  const extractionResponse = structuredClone(extractionFixture);
  const url = 'https://courses.leeds.ac.uk/g492/advanced-psychology-mpsyc-bsc';
  extractionResponse.extraction.programmes = [{
    rawUniversityName: '리즈대', universityName: 'Leeds', programmeUrl: url,
    programmeNameOriginal: '심리학학사', rawProgrammeName: '심리학학사(6L97)', ucasCode: '6L97',
    officialCourse: { status: 'found', url, name: 'Advanced Psychology MPsyc, BSc', codeStatus: 'matched' }
  }];
  const api = await installApiFixtures(page, { extractionResponse });
  await page.goto('/');
  await page.locator('#jandi-message').fill('UCAS 공식 과정 비교');
  await page.getByRole('button', { name: 'Analyze' }).click();
  const input = page.locator('[data-field="notionMajorNameOverride"]');
  await expect(input).toHaveValue('Advanced Psychology MPsyc, BSc');
  const comparison = page.locator('.course-comparison');
  await expect(comparison).toContainText('공식 페이지 - Advanced Psychology MPsyc, BSc');
  await expect(comparison).toContainText('요청글 - 심리학학사');
  await expect(comparison).toContainText('UCAS 6L97 일치');
  for (const width of [1280, 2048]) {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 1152 });
    await expectNoHorizontalOverflow(page);
    expect(await comparison.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const fields = node.previousElementSibling.getBoundingClientRect();
      const details = node.nextElementSibling.getBoundingClientRect();
      return fields.bottom <= rect.top && rect.bottom <= details.top &&
        node.scrollWidth <= node.clientWidth && node.scrollHeight <= node.clientHeight &&
        parseFloat(getComputedStyle(node).fontSize) >= 14;
    })).toBe(true);
    await page.getByRole('button', { name: 'Notion 항목 확인' }).click({ trial: true });
  }
  await input.fill('Reviewed Psychology BSc');
  await page.getByRole('button', { name: 'Notion 항목 확인' }).click();
  await expect.poll(() => api.notionPreviewRequests.length).toBe(1);
  expect(api.notionPreviewRequests[0].programmes[0]).toMatchObject({
    notionMajorNameOverride: 'Reviewed Psychology BSc', majorSearchKey: 'reviewed psychology bsc',
    programmeNameOriginal: '심리학학사', officialCourse: { name: 'Advanced Psychology MPsyc, BSc' }
  });
  expect(api.sopArmRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
});

test('첫 번호가 누락된 한국어 학교 목록에서 이전 대학이 엑시터로 넘어가지 않는다', async ({ page }) => {
  const api = await installApiFixtures(page, { useRealExtraction: true });
  await page.goto('/');
  await page.locator('#jandi-message').fill([
    '담당자', '2026/12/24 AM 10:34', '[업무요청] 테스트 입학요강 정리요청',
    '안녕하세요, @Marion Lee (정규감수) 님',
    '에딘버러', 'MSc Business Analytics', 'https://www.business-school.ed.ac.uk/msc/business-analytics/entry-requirements',
    '2. 엑시터', 'MSc Business Analytics', 'https://www.exeter.ac.uk/masters-degrees/msc-business-analytics/',
    '3. 리즈', 'Business Analytics and Decision Sciences MSc', 'https://courses.leeds.ac.uk/g503/business-analytics-and-decision-sciences-msc',
    '4. KCL', 'Human Resource Management & Organisational Analysis MSc', 'https://www.kcl.ac.uk/study/postgraduate-taught/courses/human-resource-management-and-organisational-analysis-msc'
  ].join('\n'));
  await page.getByRole('button', { name: 'Analyze' }).click();
  await expect(page.locator('.programme-row')).toHaveCount(4);
  await expect(page.locator('#extraction-warnings')).toBeHidden();
  await expect(page.locator('[data-field="universityName"]').nth(1)).toHaveValue('Exeter');
  await expect(page.locator('.programme-row').nth(1).getByLabel('Original university text')).toHaveValue('엑시터');
  await expectNoHorizontalOverflow(page);
  expect(api.browserErrors).toEqual([]);
});

test('Markdown URL과 같은 줄의 학교 괄호 학과를 분리한다', async ({ page }) => {
  const api = await installApiFixtures(page, { useRealExtraction: true });
  const message = [
    '최승미',
    '2026/09/16 AM 11:21',
    '[업무요청] 오서연 입학요강 정리',
    '@Marion Lee (정규감수) 안녕하세요 :)',
    '27년도 영국 석사 입학요강 3개교 요청 부탁드립니다.',
    '감사합니다!',
    'Durham(International Business MSc) [https://www.durham.ac.uk/business/courses/international-business-n2pd09/](https://www.durham.ac.uk/business/courses/international-business-n2pd09/)',
    'Leeds (International Business) [https://courses.leeds.ac.uk/e763/international-business-msc](https://courses.leeds.ac.uk/e763/international-business-msc)',
    'Warwick (International Trade, Strategy and Operations MSc) [https://warwick.ac.uk/study/postgraduate/courses/msc-international-trade/](https://warwick.ac.uk/study/postgraduate/courses/msc-international-trade/)'
  ].join('\n');

  await page.goto('/');
  await page.locator('#jandi-message').fill(message);
  await page.getByRole('button', { name: 'Analyze' }).click();

  await expect(page.locator('#analysis-status')).toContainText('Extraction complete');
  await expect(page.locator('#programme-list .programme-row')).toHaveCount(3);
  await expect(page.locator('[data-field="notionMajorNameOverride"]').nth(0)).toHaveValue('International Business MSc');
  await expect(page.locator('[data-field="notionMajorNameOverride"]').nth(1)).toHaveValue('International Business MSc');
  await expect(page.locator('[data-field="notionMajorNameOverride"]').nth(2)).toHaveValue('International Trade, Strategy and Operations MSc');
  await expect(page.locator('#programme-list .programme-row').nth(0)).toContainText('Durham - International Business MSc');
  await expect(page.locator('#programme-list .programme-row').nth(1)).toContainText('Leeds - International Business MSc');
  await expect(page.locator('#programme-list .programme-row').nth(2)).toContainText('Warwick - International Trade, Strategy and Operations MSc');
  await expect(page.locator('#programme-list')).not.toContainText('DurhamInternational');
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
  await expectNoHorizontalOverflow(page);
});

test('번호형 학교 줄에서 학과 앞의 공백 없는 하이픈을 제거한다', async ({ page }) => {
  const api = await installApiFixtures(page, { useRealExtraction: true });
  const message = [
    '오유리',
    '2026/10/19 AM 10:50',
    '[업무요청 ] 강예주님 입학요강 정리',
    '',
    '안녕하세요 ^^ @Marion Lee (정규감수)',
    '',
    '강예주님의  Business Analytics 전공',
    '',
    '입학요강 정리 요청 드립니다.',
    '',
    '1.UCL -Business Analytics MSc',
    'https://www.ucl.ac.uk/study/prospective-students/graduate/courses/business-analytics-msc#entry-requirements',
    '',
    '2.Queen Mary -Business Analytics MSc',
    'https://www.qmul.ac.uk/postgraduate/taught/coursefinder/courses/business-analytics-msc/',
    '',
    '3.Bath -Business Analytics MSc',
    'https://www.bath.ac.uk/courses/postgraduate-2027/taught-postgraduate-courses/msc-business-analytics/'
  ].join('\n');

  await page.goto('/');
  await page.locator('#jandi-message').fill(message);
  await page.getByRole('button', { name: 'Analyze' }).click();

  await expect(page.locator('#analysis-status')).toContainText('Extraction complete');
  await expect(page.locator('#programme-list .programme-row')).toHaveCount(3);
  const proposedInputs = page.locator('[data-field="notionMajorNameOverride"]');
  await expect(proposedInputs.nth(0)).toHaveValue('Business Analytics MSc');
  await expect(proposedInputs.nth(1)).toHaveValue('Business Analytics MSc');
  await expect(proposedInputs.nth(2)).toHaveValue('Business Analytics MSc');
  await expect(page.locator('#programme-list .programme-row').nth(0)).toContainText('UCL - Business Analytics MSc');
  await expect(page.locator('#programme-list .programme-row').nth(1)).toContainText('Queen Mary - Business Analytics MSc');
  await expect(page.locator('#programme-list .programme-row').nth(2)).toContainText('Bath - Business Analytics MSc');
  await expect(page.locator('#programme-list')).not.toContainText('-Business Analytics MSc');
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
  await expectNoHorizontalOverflow(page);
});

test('기존 학생 선택은 작업 일지 순번을 다시 계산하고 재조회 선택값을 보존한다', async ({ page }) => {
  const existingStudentPreview = structuredClone(notionPreviewFixture);
  existingStudentPreview.student = {
    mode: 'existing',
    baseName: '김테스트',
    candidates: [
      {
        id: 'student-existing-1',
        name: '김테스트',
        url: 'https://www.notion.so/student-existing-1',
        agentNames: ['테스트 담당자']
      }
    ],
    selectedStudentId: null,
    selection: null,
    proposedAction: 'select'
  };
  existingStudentPreview.workLog = {
    ...existingStudentPreview.workLog,
    title: '기존 학생 선택 필요',
    titles: ['기존 학생 선택 필요']
  };
  existingStudentPreview.phase3Plan = {
    ...existingStudentPreview.phase3Plan,
    studentAction: 'select',
    reasons: ['기존 학생을 선택해야 합니다.']
  };
  const api = await installApiFixtures(page, {
    notionPreviewResponse: existingStudentPreview,
    workLogTitleResponse: {
      ok: true,
      workLog: {
        title: '입학 요강 4',
        titles: ['입학 요강 4'],
        count: 1
      }
    }
  });

  await page.goto('/');
  await page.locator('#jandi-message').fill('기존 학생 선택 회귀 테스트');
  await page.getByRole('button', { name: 'Analyze' }).click();
  await page.getByRole('radio', { name: '기존 고객' }).check();
  await page.getByRole('button', { name: 'Notion 항목 확인' }).click();

  await page.locator('[data-student-selection="student-existing-1"]').check();

  await expect(page.locator('#notion-preview-status')).toHaveText('선택한 학생 기준 작업 일지 순번을 다시 계산했습니다.');
  await expect(page.locator('#work-log-title')).toHaveValue('입학 요강 4');
  expect(api.workLogTitleRequests).toEqual([
    {
      selectedStudentId: 'student-existing-1',
      workLogCount: 1
    }
  ]);

  await page.getByRole('button', { name: 'Notion 항목 다시 확인' }).click();
  await expect(page.locator('#notion-preview-status')).toHaveText('미리보기가 끝났습니다.');
  expect(api.notionPreviewRequests).toHaveLength(2);
  expect(api.notionPreviewRequests[1].selectedStudentId).toBe('student-existing-1');
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
  await expectNoHorizontalOverflow(page);
});

test('새 Notion 학과명 검토가 생성 계획과 Word 준비 상태에 즉시 반영된다', async ({ page }) => {
  const missingMajorPreview = structuredClone(notionPreviewFixture);
  missingMajorPreview.programmes[0].major = {
    status: 'missing',
    requestedOriginalName: 'MSc Computer Science',
    searchKey: 'computer science',
    proposedCreateName: 'Computer Science MSc',
    selected: null,
    candidates: []
  };
  missingMajorPreview.phase3Plan = {
    canCreate: false,
    reasons: ['새 학과명을 확인해야 합니다.'],
    studentAction: 'create',
    universitiesToCreate: [],
    majorsToCreate: ['Computer Science MSc']
  };
  const api = await installApiFixtures(page, {
    notionSchemaResponse: {
      ok: true,
      creationEnabled: true,
      dataSources: {}
    },
    notionPreviewResponse: missingMajorPreview
  });

  await page.goto('/');
  await page.locator('#jandi-message').fill('Notion 미리보기 패널 회귀 테스트');
  await page.getByRole('button', { name: 'Analyze' }).click();
  await page.getByRole('button', { name: 'Notion 항목 확인' }).click();

  const majorNameInput = page.getByLabel('새로 생성할 Notion 학과명');
  const nameConfirmation = page.getByLabel('이 이름으로 생성하는 것을 확인했습니다.');
  await expect(majorNameInput).toHaveValue('Computer Science MSc');
  await expect(nameConfirmation).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Notion에 기록 생성' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Word 파일 만들기' })).toBeDisabled();

  await majorNameInput.fill('Applied Data Science MSc');
  await nameConfirmation.check();

  await expect(page.locator('#creation-readiness')).toHaveText('생성 계획 확인 완료');
  await expect(page.locator('#creation-plan-details')).toContainText('Applied Data Science MSc');
  await expect(page.getByRole('button', { name: 'Notion에 기록 생성' })).toBeEnabled();
  await expect(page.locator('#word-summary')).toContainText('Applied Data Science MSc');
  await expect(page.getByRole('button', { name: 'Word 파일 만들기' })).toBeEnabled();
  expect(api.notionCreateRequests).toEqual([]);
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
  await expectNoHorizontalOverflow(page);
});

test('Notion 생성은 최종 확인 뒤 격리된 fixture에 정확한 payload를 보낸다', async ({ page }) => {
  const enabledPreview = structuredClone(notionPreviewFixture);
  enabledPreview.phase3Plan = {
    canCreate: true,
    reasons: [],
    studentAction: 'create',
    universitiesToCreate: [],
    majorsToCreate: []
  };
  const api = await installApiFixtures(page, {
    notionSchemaResponse: {
      ok: true,
      creationEnabled: true,
      dataSources: {}
    },
    notionPreviewResponse: enabledPreview,
    notionCreationResponse: notionCreationFixture
  });

  await page.goto('/');
  await page.locator('#jandi-message').fill('Notion 생성 컨트롤러 회귀 테스트');
  await page.getByRole('button', { name: 'Analyze' }).click();
  await page.getByRole('button', { name: 'Notion 항목 확인' }).click();

  const createButton = page.getByRole('button', { name: 'Notion에 기록 생성' });
  await expect(page.locator('#creation-readiness')).toHaveText('생성 계획 확인 완료');
  await expect(createButton).toBeEnabled();

  page.once('dialog', async (dialog) => {
    expect(dialog.type()).toBe('confirm');
    expect(dialog.message()).toContain('실제 Notion에 아래 계획을 생성합니다.');
    expect(dialog.message()).toContain('최종 학생명: 김테스트');
    expect(dialog.message()).toContain('작업 일지: 입학 요강 1');
    await dialog.accept();
  });
  await createButton.click();

  await expect(page.locator('#creation-result')).toContainText('Notion 생성 완료');
  await expect(page.locator('#creation-result')).toContainText('작업 일지: 입학 요강 1');
  await expect(page.locator('#notion-preview-status')).toHaveText(
    'Notion 생성과 저장 검증이 완료됐습니다.'
  );
  await expect(page.getByRole('button', { name: 'Notion 생성 완료' })).toBeDisabled();
  expect(api.notionCreateRequests).toHaveLength(1);
  expect(api.notionCreateRequests[0]).toMatchObject({
    requestType: 'admissions',
    clientMode: 'new',
    requesterName: '테스트 담당자',
    studentName: '김테스트',
    selectedStudentId: '',
    extractionWarnings: [],
    programmes: [
      {
        rawUniversityName: 'University of Warwick',
        reviewedMajorName: 'Computer Science MSc',
        majorNameConfirmed: true,
        programmeUrl: 'https://warwick.ac.uk/study/postgraduate/courses/msc-computer-science/'
      }
    ]
  });
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
  await expectNoHorizontalOverflow(page);
});

test('SOP 첨부파일 감시가 arm, 완료 표시, Clear 취소까지 격리되어 동작한다', async ({ page }) => {
  const message = [
    '테스트 담당자',
    '2026/08/25 AM 09:00',
    '[업무요청] 김테스트 SOP 1차 감수',
    '첨부: SOP_1차_초안.docx'
  ].join('\n');
  const api = await installApiFixtures(page, {
    extractionResponse: sopExtractionFixture,
    sopDownloadFixture: {
      arm: {
        id: 'sop-context-1',
        status: 'armed',
        attachmentNames: ['SOP_1차_초안.docx'],
        selectedAttachmentName: 'SOP_1차_초안.docx',
        autoDownloadStatus: 'triggered',
        rosterCheck: 'available'
      },
      status: {
        id: 'sop-context-1',
        status: 'completed',
        originalFilename: 'SOP_1차_초안.docx',
        filename: '김테스트_SOP_1차_초안.docx',
        collisionSuffixApplied: false
      }
    }
  });

  await page.goto('/');
  await page.locator('#jandi-message').fill(message);
  await page.getByRole('button', { name: 'Analyze' }).click();

  await expect(page.locator('#request-type-badge')).toHaveText('SOP 감수');
  await expect(page.locator('#word-generation-section')).toBeHidden();
  await expect(page.locator('#sop-download-status')).toContainText(
    'SOP_1차_초안.docx → 김테스트_SOP_1차_초안.docx'
  );
  await expect(page.locator('#sop-download-status')).toHaveAttribute('data-tone', 'success');
  expect(api.sopArmRequests).toEqual([{
    studentName: '김테스트',
    message,
    autoDownload: true
  }]);
  expect(api.sopStatusRequests).toEqual(['sop-context-1']);

  await page.getByRole('button', { name: 'Clear' }).click();

  await expect(page.locator('#review-section')).toBeHidden();
  expect(api.cancelRequests).toBeGreaterThan(0);
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
  await expectNoHorizontalOverflow(page);
});

test('학업계획서 감수 요청은 URL 없이 SOP와 Jandi Unknown 흐름으로 진행된다', async ({ page }) => {
  const message = [
    '성지혜',
    '2026/11/02 PM 04:54',
    '[업무요청] 박세원 학업계획서 감수요청',
    '안녕하세요 @Marion Lee (정규감수) 님 !',
    '',
    'Arizona State University- honors college로 지원예정인 박세원학생 계획서 감수 요청드립니다. 전공은 BSE Robotics and Autonomous Systems 입니다.',
    '',
    '가이드라인 아래와 같아서 참고부탁드립니다.',
    '',
    '분량 300-500단어인데 내용이 많아서 중요한 내용만 남겨서 작생할수있도록 피드백 부탁드려요.',
    '',
    'Prompt 1',
    'What is a question you find yourself returning to repeatedly? How does your pursuit of an answer, or even just the persistence of the question itself, suggest you are a strong fit for Barrett?',
    '',
    'Barrett이 지향하는 다음 가치를 바탕으로 작성하면 더욱 효과적입니다.',
    '',
    'Courage and Curiosity: 용기와 호기심',
    'Leadership and Agency: 리더십과 주도성'
  ].join('\n');
  const placeholder = {
    id: 'major-placeholder',
    name: 'Unknown',
    url: 'https://www.notion.so/major-placeholder',
    university: {
      id: 'university-placeholder',
      name: 'Jandi',
      url: 'https://www.notion.so/university-placeholder'
    },
    sourceWorkLogs: []
  };
  const api = await installApiFixtures(page, {
    useRealExtraction: true,
    sopDownloadFixture: {
      arm: { id: 'sop-context-study-plan', status: 'armed', attachmentNames: [], rosterCheck: 'available' },
      status: { id: 'sop-context-study-plan', status: 'armed' }
    },
    notionPreviewResponse: {
      ok: true,
      requestType: 'sop_review',
      blockingIssues: [],
      agent: {
        status: 'matched',
        selected: { id: 'agent-1', name: '성지혜', url: 'https://www.notion.so/agent-1' },
        candidates: []
      },
      student: {
        mode: 'new',
        baseName: '박세원',
        existingFamily: [],
        suggestedStudentName: '박세원',
        selectedStudentId: null,
        proposedAction: 'create',
        fallbackReason: 'no-agent-linked-existing-student'
      },
      programmes: [],
      sopReview: {
        candidates: [placeholder],
        selectedMajorId: 'major-placeholder',
        selectionReason: 'placeholder',
        skippedWorkLogCount: 0,
        selected: placeholder,
        isPlaceholder: true,
        placeholderIssue: null
      },
      workLog: {
        title: 'SOP 1차 감수(영문)',
        titles: ['SOP 1차 감수(영문)'],
        count: 1,
        deadline: '2026-11-04',
        category: 'SOP 감수(영문)',
        requestSeason: '2026/27'
      }
    }
  });

  await page.goto('/');
  await page.locator('#jandi-message').fill(message);
  await page.getByRole('button', { name: 'Analyze' }).click();

  await expect(page.locator('#analysis-status')).toContainText('Extraction complete');
  await expect(page.locator('#request-type-badge')).toHaveText('SOP 감수');
  await expect(page.locator('#programme-review-block')).toBeHidden();
  await expect(page.locator('#sop-review-block')).toBeVisible();
  await expect(page.locator('input[name="sop-round"][value="1"]')).toBeChecked();
  await expect(page.locator('input[name="sop-language"][value="영문"]')).toBeChecked();
  await expect(page.locator('#review-section')).not.toContainText('학과 URL이 필요합니다.');
  await expect(page.locator('#review-section')).not.toContainText('URL이 없는 학과명이 있습니다.');

  await page.getByRole('button', { name: 'Notion 항목 확인' }).click();

  await expect(page.locator('input[name="client-type"][value="new"]')).toBeChecked();
  await expect(page.locator('#client-mode-note')).toContainText('Jandi - Unknown');
  await expect(page.locator('#sop-major-selection')).toContainText('학교 - 학과 미확인 - Notion에서 추후 수정');
  await expect(page.locator('body')).not.toContainText('·');
  expect(api.notionPreviewRequests[0]).toMatchObject({
    requestType: 'sop_review',
    clientMode: 'existing',
    studentName: '박세원',
    sopReview: { round: 1, language: '영문' }
  });
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
  await expectNoHorizontalOverflow(page);
});

test('SOP 회차가 충돌해도 학생명과 첨부파일이 확정되면 다운로드를 시작하고 Notion 조회는 막는다', async ({ page }) => {
  const message = [
    '오유리',
    '2026/09/15 PM 04:38',
    '[업무요청] 송모민님 SOP 1차 감수요청',
    '지원하는 송모민님의 SOP 감수요청 드립니다.',
    '송모민 University of Sussex SOP 2차 0915.docx'
  ].join('\n');
  const extractionResponse = {
    extraction: {
      ...sopExtractionFixture.extraction,
      requesterName: '오유리',
      requestDateTime: '2026-09-15T16:38:00+09:00',
      studentName: '송모민',
      sopReview: { round: null, language: '영문' }
    },
    errors: {
      sopReviewRound: 'SOP review round must be 1, 2, or 3 and cannot be ambiguous.'
    }
  };
  const filename = '송모민 University of Sussex SOP 2차 0915.docx';
  const api = await installApiFixtures(page, {
    extractionResponse,
    extractionStatus: 422,
    sopDownloadFixture: {
      arm: {
        id: 'sop-context-round-conflict',
        status: 'armed',
        attachmentNames: [filename],
        selectedAttachmentName: filename,
        autoDownloadStatus: 'triggered',
        rosterCheck: 'available'
      },
      status: {
        id: 'sop-context-round-conflict',
        status: 'completed',
        originalFilename: filename,
        filename
      }
    }
  });

  await page.goto('/');
  await page.locator('#jandi-message').fill(message);
  await page.getByRole('button', { name: 'Analyze' }).click();

  await expect(page.locator('#analysis-status')).toContainText('Extraction needs correction');
  await expect(page.locator('[data-error-for="sopReviewRound"]')).toBeVisible();
  await expect(page.locator('#sop-download-status')).toContainText('파일명 확인 완료');
  await expect(page.getByRole('button', { name: 'Notion 항목 확인' })).toBeDisabled();
  expect(api.sopArmRequests).toEqual([{ studentName: '송모민', message, autoDownload: true }]);
  expect(api.notionPreviewRequests).toEqual([]);
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toHaveLength(1);
  expect(api.browserErrors[0]).toContain('422 (Unprocessable Entity)');
  await expectNoHorizontalOverflow(page);
});

test('SOP 후보가 여러 개면 자동 클릭을 보류하고 수동 선택을 안내한다', async ({ page }) => {
  const message = [
    '테스트 담당자',
    '2026/08/25 AM 09:00',
    '[업무요청] 김테스트 SOP 1차 감수',
    'SOP old.docx',
    'SOP final.pdf'
  ].join('\n');
  const api = await installApiFixtures(page, {
    extractionResponse: sopExtractionFixture,
    sopDownloadFixture: {
      arm: {
        id: 'sop-context-manual',
        status: 'armed',
        attachmentNames: ['SOP old.docx', 'SOP final.pdf'],
        autoDownloadStatus: 'manual',
        autoDownloadReason: 'multiple_sop_candidates',
        rosterCheck: 'complete'
      },
      status: {
        id: 'sop-context-manual',
        status: 'timed_out'
      }
    }
  });

  await page.goto('/');
  await page.locator('#jandi-message').fill(message);
  await page.getByRole('button', { name: 'Analyze' }).click();

  await expect(page.locator('#sop-download-status')).toContainText('자동 다운로드 보류');
  await expect(page.locator('#sop-download-status')).toContainText('SOP old.docx - SOP final.pdf');
  await expect(page.locator('#sop-download-status')).toHaveAttribute('data-tone', 'warning');
  expect(api.sopArmRequests).toEqual([{
    studentName: '김테스트',
    message,
    autoDownload: true
  }]);
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
  await expectNoHorizontalOverflow(page);
});

test('댓글 SOP의 신규 학생은 Jandi Unknown 안내와 함께 자동 전환된다', async ({ page }) => {
  const commentExtraction = {
    extraction: {
      ...sopExtractionFixture.extraction,
      sourceType: 'comment',
      contextFallbacks: ['studentName'],
      sopReview: { round: 2, language: '영문' }
    },
    errors: {}
  };
  const placeholder = {
    id: 'major-placeholder',
    name: 'Unknown',
    url: 'https://www.notion.so/major-placeholder',
    university: {
      id: 'university-placeholder',
      name: 'Jandi',
      url: 'https://www.notion.so/university-placeholder'
    },
    sourceWorkLogs: []
  };
  const api = await installApiFixtures(page, {
    extractionResponse: commentExtraction,
    sopDownloadFixture: {
      arm: { id: 'sop-context-comment', status: 'armed', attachmentNames: [], rosterCheck: 'available' },
      status: { id: 'sop-context-comment', status: 'armed' }
    },
    notionPreviewResponse: {
      ok: true,
      requestType: 'sop_review',
      blockingIssues: [],
      agent: {
        status: 'matched',
        selected: { id: 'agent-1', name: '테스트 담당자', url: 'https://www.notion.so/agent-1' },
        candidates: []
      },
      student: {
        mode: 'new',
        baseName: '김테스트',
        existingFamily: [],
        suggestedStudentName: '김테스트',
        selectedStudentId: null,
        proposedAction: 'create',
        fallbackReason: 'no-agent-linked-existing-student'
      },
      programmes: [],
      sopReview: {
        candidates: [placeholder],
        selectedMajorId: 'major-placeholder',
        selectionReason: 'placeholder',
        skippedWorkLogCount: 0,
        selected: placeholder,
        isPlaceholder: true,
        placeholderIssue: null
      },
      workLog: {
        title: 'SOP 2차 감수(영문)',
        titles: ['SOP 2차 감수(영문)'],
        count: 1,
        deadline: '2026-08-27',
        category: 'SOP 감수(영문)',
        requestSeason: '2026/27'
      }
    }
  });

  await page.goto('/');
  await page.locator('#jandi-message').fill('댓글 SOP fixture');
  await page.getByRole('button', { name: 'Analyze' }).click();
  await expect(page.locator('#request-type-badge')).toHaveText('SOP 감수 - 댓글');
  await page.getByRole('button', { name: 'Notion 항목 확인' }).click();

  await expect(page.locator('input[name="client-type"][value="new"]')).toBeChecked();
  await expect(page.locator('#client-mode-note')).toContainText('Jandi - Unknown');
  await expect(page.locator('#sop-major-selection')).toContainText('학교 - 학과 미확인 - Notion에서 추후 수정');
  await expect(page.locator('#notion-preview')).toContainText('Jandi');
  await expect(page.locator('#notion-preview')).toContainText('Unknown');
  expect(api.notionPreviewRequests[0]).toMatchObject({
    requestType: 'sop_review',
    clientMode: 'existing',
    studentName: '김테스트',
    sopReview: { round: 2, language: '영문' }
  });
  expect(api.unexpectedRequests).toEqual([]);
  expect(api.browserErrors).toEqual([]);
  await expectNoHorizontalOverflow(page);
});

async function installApiFixtures(page, {
  extractionResponse = extractionFixture,
  extractionStatus = 200,
  useRealExtraction = false,
  sopDownloadFixture = null,
  notionSchemaResponse = {
    ok: true,
    creationEnabled: false,
    dataSources: {}
  },
  notionPreviewResponse = notionPreviewFixture,
  notionCreationResponse = null,
  workLogTitleResponse = {
    ok: true,
    workLog: {
      title: '입학 요강 1',
      titles: ['입학 요강 1'],
      count: 1
    }
  }
} = {}) {
  const state = {
    syncRequests: [],
    wordRequests: [],
    notionCreateRequests: [],
    notionPreviewRequests: [],
    workLogTitleRequests: [],
    sopArmRequests: [],
    sopStatusRequests: [],
    cancelRequests: 0,
    unexpectedRequests: [],
    browserErrors: []
  };

  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) {
      state.browserErrors.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => {
    state.browserErrors.push(`pageerror: ${error.message}`);
  });

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const requestKey = `${request.method()} ${pathname}`;

    if (requestKey === 'GET /api/google-sheets/status') {
      await fulfillJson(route, googleStatusFixture);
      return;
    }
    if (requestKey === 'POST /api/google-sheets/preview') {
      await fulfillJson(route, googlePreviewFixture);
      return;
    }
    if (requestKey === 'POST /api/google-sheets/sync') {
      state.syncRequests.push(request.postDataJSON());
      await fulfillJson(route, {
        ok: true,
        target: { name: '26년 9월' },
        writtenRowCount: 1,
        writtenPageCount: 2,
        heldPageCount: 1
      });
      return;
    }
    if (requestKey === 'POST /api/extract') {
      if (useRealExtraction) {
        await route.continue();
        return;
      }
      await fulfillJson(route, extractionResponse, extractionStatus);
      return;
    }
    if (requestKey === 'GET /api/notion/schema') {
      await fulfillJson(route, notionSchemaResponse);
      return;
    }
    if (requestKey === 'POST /api/notion/preview') {
      state.notionPreviewRequests.push(request.postDataJSON());
      await fulfillJson(route, notionPreviewResponse);
      return;
    }
    if (requestKey === 'POST /api/notion/work-log-title') {
      state.workLogTitleRequests.push(request.postDataJSON());
      await fulfillJson(route, workLogTitleResponse);
      return;
    }
    if (requestKey === 'POST /api/notion/create' && notionCreationResponse) {
      state.notionCreateRequests.push(request.postDataJSON());
      await fulfillJson(route, notionCreationResponse);
      return;
    }
    if (requestKey === 'GET /api/word/status') {
      await fulfillJson(route, {
        enabled: true,
        ready: true,
        template: { valid: true, issues: [] },
        output: { writable: true, issues: [] }
      });
      return;
    }
    if (requestKey === 'POST /api/word/generate') {
      const payload = request.postDataJSON();
      state.wordRequests.push(payload);
      await fulfillJson(route, {
        ok: true,
        filename: payload.filename,
        outputPath: `C:\\fixture-output\\${payload.filename}`,
        folderCreated: true,
        folderPath: 'C:\\fixture-output\\김테스트_MSc Computer Science',
        programmeCount: payload.programmes.length
      });
      return;
    }
    if (requestKey === 'POST /api/sop-download/arm' && sopDownloadFixture) {
      state.sopArmRequests.push(request.postDataJSON());
      await fulfillJson(route, sopDownloadFixture.arm);
      return;
    }
    if (requestKey === 'GET /api/sop-download/status' && sopDownloadFixture) {
      state.sopStatusRequests.push(new URL(request.url()).searchParams.get('id'));
      await fulfillJson(route, sopDownloadFixture.status);
      return;
    }
    if (requestKey === 'POST /api/sop-download/cancel') {
      state.cancelRequests += 1;
      await fulfillJson(route, {
        status: 'cancelled',
        reason: 'no_active_download_context'
      });
      return;
    }

    state.unexpectedRequests.push(requestKey);
    await fulfillJson(route, {
      ok: false,
      error: {
        code: 'UNEXPECTED_FIXTURE_REQUEST',
        message: `Unexpected fixture request: ${requestKey}`,
        details: {}
      }
    }, 500);
  });

  return state;
}

async function fulfillJson(route, payload, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify(payload)
  });
}

async function expectNoHorizontalOverflow(page) {
  const hasOverflow = await page.evaluate(() => (
    document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
  ));
  expect(hasOverflow).toBe(false);
}
