import {
  AMBIGUOUS_DEGREE_PATTERNS,
  DEGREE_LABELS,
  DEGREE_LABEL_TYPOS,
  canonicalDegreeLabel
} from './degreeLabels.js';

const SORTED_LABELS = [...DEGREE_LABELS, ...DEGREE_LABEL_TYPOS].sort((a, b) => b.length - a.length);
const DEGREE_PATTERN = SORTED_LABELS.map(escapeRegExp).join('|');
const URL_DEGREE_LABELS = new Map(
  DEGREE_LABELS.map((label) => [label.toLowerCase(), label])
);

export function normalizeWhitespace(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

export function normalizeForComparison(value) {
  return normalizeWhitespace(value).toLowerCase();
}

export function normalizeUniversityName(value) {
  return normalizeForComparison(value);
}

export function splitProgrammeName(programmeName) {
  const normalized = normalizeProgrammeNameForMatching(programmeName);
  const ambiguous = AMBIGUOUS_DEGREE_PATTERNS.some((pattern) => pattern.test(normalized));

  if (!normalized) {
    return {
      subject: '',
      degreeLabel: null,
      degreePosition: 'none',
      ambiguous
    };
  }

  const atStart = normalized.match(new RegExp(`^(${DEGREE_PATTERN})\\b\\s+(.+)$`, 'i'));
  if (atStart) {
    return {
      subject: removeLeadingDegreeConnector(atStart[2]),
      degreeLabel: canonicalDegreeLabel(atStart[1]),
      degreePosition: 'start',
      ambiguous
    };
  }

  const inParenthesesAtEnd = normalized.match(new RegExp(`^(.+?)\\s*\\((${DEGREE_PATTERN})\\)\\s*$`, 'i'));
  if (inParenthesesAtEnd) {
    return {
      subject: normalizeWhitespace(inParenthesesAtEnd[1]),
      degreeLabel: canonicalDegreeLabel(inParenthesesAtEnd[2]),
      degreePosition: 'end-parentheses',
      ambiguous
    };
  }

  const atEnd = normalized.match(new RegExp(`^(.+?)\\s+(${DEGREE_PATTERN})\\s*$`, 'i'));
  if (atEnd) {
    return {
      subject: normalizeWhitespace(atEnd[1]),
      degreeLabel: canonicalDegreeLabel(atEnd[2]),
      degreePosition: 'end',
      ambiguous
    };
  }

  return {
    subject: normalized,
    degreeLabel: null,
    degreePosition: 'none',
    ambiguous
  };
}

function normalizeProgrammeNameForMatching(value) {
  return normalizeWhitespace(value)
    .replace(/\s*\([^)]*[\p{Script=Hangul}][^)]*\)/gu, '')
    .replace(/\b(BSc|BA(?: Jt)?)\s*\(Hons\)/gi, '$1');
}

function removeLeadingDegreeConnector(value) {
  // In forms such as "MA in History", "in" connects the degree to the subject.
  // Keep "in" when it belongs inside the subject, as in "Childhood in Society MA".
  return normalizeWhitespace(value).replace(/^in\s+/i, '');
}

export function getMajorSearchKey(programmeName) {
  const { subject, degreeLabel } = splitProgrammeName(programmeName);
  // Undergraduate titles previously retained their degree in the identity.
  // Keep Psychology BSc distinct from Psychology MSc at the same university.
  return normalizeForComparison(['BA', 'BA Jt', 'BSc', 'MPsyc', 'MPsyc, BSc'].includes(degreeLabel)
    ? subject + ' ' + degreeLabel
    : subject);
}

export function getProposedMajorName(programmeName, preferredDegreeLabel = null) {
  const normalized = normalizeWhitespace(programmeName);
  const parsed = splitProgrammeName(normalized);
  const degreeLabel = canonicalDegreeLabel(preferredDegreeLabel) ?? parsed.degreeLabel;

  if (!degreeLabel || !parsed.subject) {
    return normalized;
  }

  // Creation names keep the degree label, but normalize leading and parenthesized labels to the preferred end position.
  return normalizeWhitespace(`${parsed.subject} ${degreeLabel}`);
}

export function getProgrammeUrlDegreeLabels(programmeUrl) {
  const normalized = normalizeWhitespace(programmeUrl);
  if (!normalized) {
    return [];
  }

  try {
    const pathname = decodeURIComponent(new URL(normalized).pathname).toLowerCase();
    const labels = pathname
      .split(/[^a-z0-9]+/u)
      .map((token) => URL_DEGREE_LABELS.get(token))
      .filter(Boolean);
    return [...new Set(labels)];
  } catch {
    return [];
  }
}

export function deriveProgrammeFields(programme) {
  const programmeNameOriginal = programme.programmeNameOriginal ?? '';
  const course = programme.officialCourse?.url === programme.programmeUrl ? programme.officialCourse : null;
  const official = course?.status === 'found'
    ? normalizeWhitespace(course.name)
    : '';
  const needsChoice = ['ambiguous', 'mismatch'].includes(course?.status);
  const effectiveProgrammeName = needsChoice ? '' : official || programmeNameOriginal;
  const parsed = splitProgrammeName(effectiveProgrammeName);
  const urlDegreeLabels = getProgrammeUrlDegreeLabels(programme.programmeUrl);
  const hasCompleteDegree = (official && parsed.degreeLabel) || ['BA Jt', 'MPsyc, BSc'].includes(parsed.degreeLabel);
  const urlDegreeLabel = !hasCompleteDegree && !parsed.ambiguous && urlDegreeLabels.length === 1
    ? urlDegreeLabels[0]
    : null;
  const inferredDegreeLabel = !parsed.degreeLabel
    && urlDegreeLabel
    ? urlDegreeLabel
    : null;
  const correctedDegree = parsed.degreeLabel
    && urlDegreeLabel
    && parsed.degreeLabel !== urlDegreeLabel
    ? {
        requestedDegreeLabel: parsed.degreeLabel,
        urlDegreeLabel
      }
    : null;
  const hasManualOverride = typeof programme.notionMajorNameOverride === 'string';
  const manual = hasManualOverride ? normalizeWhitespace(programme.notionMajorNameOverride) : null;
  const notionMajorNameOverride = manual === null || /\(Hons\)/i.test(manual)
    ? manual : getProposedMajorName(manual);
  const written = splitProgrammeName(programmeNameOriginal);
  const retainedDegree = official && !parsed.degreeLabel && !urlDegreeLabels.length
    && normalizeForComparison(written.subject) === normalizeForComparison(parsed.subject)
    ? written.degreeLabel : null;
  const automaticallyProposedName = getProposedMajorName(effectiveProgrammeName, urlDegreeLabel ?? retainedDegree);
  const notionMajorNameProposed = hasManualOverride
    ? notionMajorNameOverride
    : automaticallyProposedName;
  const degreeReviewReason = retainedDegree ? null : getDegreeReviewReason({
    parsed, urlDegreeLabels: hasCompleteDegree ? [] : urlDegreeLabels
  });

  return {
    ...programme,
    effectiveProgrammeName: effectiveProgrammeName || notionMajorNameOverride || '',
    officialNameDiffers: Boolean(official && programmeNameOriginal &&
      normalizeForComparison(getProposedMajorName(programmeNameOriginal)) !== normalizeForComparison(automaticallyProposedName)),
    majorSearchKey: getMajorSearchKey(notionMajorNameProposed),
    notionMajorNameProposed,
    notionMajorNameOverride,
    inferredDegreeLabel,
    correctedDegree,
    urlDegreeLabels,
    degreeReviewReason: hasManualOverride ? null : degreeReviewReason,
    needsMajorNameReview: hasManualOverride ? false : Boolean(degreeReviewReason)
  };
}

function getDegreeReviewReason({ parsed, urlDegreeLabels }) {
  if (parsed.ambiguous) {
    return 'programme-degree-ambiguous';
  }
  if (urlDegreeLabels.length > 1) {
    return 'url-degree-ambiguous';
  }
  if (!parsed.degreeLabel && urlDegreeLabels.length === 0) {
    return 'degree-missing';
  }
  return null;
}

export function suggestNextStudentName(baseName, existingNames = []) {
  const cleanBase = normalizeWhitespace(baseName);
  if (!cleanBase) {
    return '';
  }

  const familyPattern = new RegExp(`^${escapeRegExp(cleanBase)}(?:\\s+([A-Z]+))?$`);
  let highest = 0;

  for (const name of existingNames) {
    const match = normalizeWhitespace(name).match(familyPattern);
    if (!match) {
      continue;
    }

    const suffixValue = match[1] ? suffixToNumber(match[1]) : 1;
    highest = Math.max(highest, suffixValue);
  }

  if (highest === 0) {
    return cleanBase;
  }

  return `${cleanBase} ${numberToSuffix(highest + 1)}`;
}

export function suffixToNumber(suffix) {
  return String(suffix)
    .toUpperCase()
    .split('')
    .reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0);
}

export function numberToSuffix(value) {
  let remaining = value;
  let suffix = '';

  while (remaining > 0) {
    const offset = (remaining - 1) % 26;
    suffix = String.fromCharCode(65 + offset) + suffix;
    remaining = Math.floor((remaining - 1) / 26);
  }

  return suffix;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
