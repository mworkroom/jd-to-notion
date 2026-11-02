import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const userFacingFiles = [
  '../public/app.js',
  '../public/googleSheetsPanel.js',
  '../public/index.html',
  '../public/notionCreationPanel.js',
  '../public/notionPreviewPanel.js',
  '../public/requestReviewPanel.js',
  '../public/sopDownloadPanel.js',
  '../scripts/sync-google-sheets.ps1',
  '../src/server/notion/sopMajorCandidates.js',
  '../src/server/word/wordGenerationService.js'
];

test('user-facing app text uses hyphens instead of middle dots', async () => {
  for (const relativePath of userFacingFiles) {
    const source = await readFile(new URL(relativePath, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /·/u, `${relativePath} contains a middle dot`);
  }
});
