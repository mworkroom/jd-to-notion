import { expect, test } from '@playwright/test';
import { clickJandiAttachmentDownload } from '../automation/jandi-attachment-download.mjs';

// Synthetic JANDI DOM only: clicks record IDs in memory, never download files.
const attachment = (id, filename = 'SOP.docx', button = true) => `
  <div class="_attachment-wrap" data-file="${id}">
    <div class="preview-file-wrap">
      <div class="preview-type-file" ng-click="onPreviewClick($event,attach.id)">
        <span class="filename">${filename}</span>
        <div class="controls">
          ${button ? '<div class="icon-btn-box _fileOriginDownload"><i class="icon-ic-download"></i></div>' : ''}
          <div class="_fileMore">...</div>
        </div>
      </div>
    </div>
  </div>`;

async function renderFixture(page, content) {
  await page.setContent(`<!doctype html><html><head><title>JANDI download fixture</title>
    <style>
      body { font: 16px sans-serif; margin: 24px; }
      .message, .detail-container { width: 720px; }
      ._attachment-wrap { margin: 12px; padding: 16px; background: #eee; }
      .preview-type-file { display: flex; align-items: center; justify-content: space-between; }
      .controls { display: flex; opacity: 0; }
      ._attachment-wrap:hover .controls { opacity: 1; }
      ._fileOriginDownload, ._fileMore { width: 40px; height: 32px; cursor: pointer; }
      .icon-ic-download { display: block; width: 100%; height: 100%; }
    </style></head><body>${content}
    <script>
      window.downloadClicks = [];
      window.previewClicks = 0;
      window.allClicks = 0;
      document.querySelectorAll('._fileOriginDownload').forEach(button => {
        button.addEventListener('click', event => {
          event.stopPropagation();
          window.downloadClicks.push(button.closest('._attachment-wrap').dataset.file);
        });
      });
      document.querySelectorAll('.preview-type-file').forEach(preview => {
        preview.addEventListener('click', () => { window.previewClicks += 1; });
      });
      document.querySelectorAll('.file-group-download-all-button').forEach(button => {
        button.addEventListener('click', () => { window.allClicks += 1; });
      });
    </script></body></html>`);
  // Reveal controls through the same CDP mouse events as the real inspector.
  return page.context().newCDPSession(page);
}

const scopes = [
  {
    name: 'main post',
    locator: { surface: 'main', sourceType: 'post', postId: 'post-1' },
    content: `<article id="post-1" class="message article _message">
      ${attachment('reference', 'OtherSOP.docx')}${attachment('target')}
      <button class="file-group-download-all-button">전체 저장</button>
      <div class="comment-item article-comment" id="comment-1">${attachment('comment')}</div>
    </article>`
  },
  {
    name: 'main comment',
    locator: { surface: 'main', sourceType: 'comment', postId: 'post-1', commentId: 'comment-2' },
    content: `<article id="post-1" class="message article _message">
      ${attachment('parent')}
      <div class="comment-item article-comment" id="comment-1">${attachment('other-comment')}</div>
      <div class="comment-item article-comment" id="comment-2">${attachment('target')}</div>
    </article>`
  },
  {
    name: 'detail post',
    locator: { surface: 'detail', sourceType: 'post', panelIndex: 0 },
    content: `<section class="detail-container msg-thread-detail">
      <header class="file-detail-header msg-thread-header">${attachment('target')}</header>
      <div class="comment-item" id="comment-1">${attachment('comment')}</div>
    </section>`
  },
  {
    name: 'detail comment without an ID',
    locator: { surface: 'detail', sourceType: 'comment', panelIndex: 0, commentId: '', commentIndex: 1 },
    content: `<section class="detail-container msg-thread-detail">
      <header class="file-detail-header msg-thread-header">${attachment('parent')}</header>
      <div class="comment-item">${attachment('other-comment')}</div>
      <div class="comment-item">${attachment('target')}</div>
    </section>`
  }
];

for (const scope of scopes) {
  test(`JANDI direct download bypasses broken preview in ${scope.name}`, async ({ page }) => {
    const session = await renderFixture(page, scope.content);
    const result = await clickJandiAttachmentDownload({
      client: { call: async (method, params) => ({ result: await session.send(method, params) }) },
      locator: scope.locator,
      filename: 'SOP.docx'
    });
    expect(result.downloadMethod).toBe('attachment_download_button');
    expect(await page.evaluate(() => ({
      downloads: window.downloadClicks, previews: window.previewClicks, all: window.allClicks
    }))).toEqual({ downloads: ['target'], previews: 0, all: 0 });
  });
}

test('JANDI direct download scrolls to a PDF and re-reads the hover control position', async ({ page }) => {
  const session = await renderFixture(page, `<div style="height:1800px"></div>
    <article id="post-1" class="message article _message">${attachment('target', 'SOP.pdf')}</article>
    <style>._attachment-wrap:hover .controls { transform: translateX(-60px); }</style>`);
  await clickJandiAttachmentDownload({
    client: { call: async (method, params) => ({ result: await session.send(method, params) }) },
    locator: { surface: 'main', sourceType: 'post', postId: 'post-1' },
    filename: 'SOP.pdf'
  });
  expect(await page.evaluate(() => window.downloadClicks)).toEqual(['target']);
  expect(await page.evaluate(() => window.previewClicks)).toBe(0);
});

for (const scenario of [
  {
    name: 'missing individual arrow',
    content: attachment('target', 'SOP.docx', false),
    reason: 'attachment_download_button_not_found'
  },
  {
    name: 'ambiguous duplicate filename',
    content: attachment('first') + attachment('second'),
    reason: 'attachment_element_ambiguous'
  },
  {
    name: 'filename substring only',
    content: attachment('wrong', 'OtherSOP.docx'),
    reason: 'attachment_element_not_found'
  },
  {
    name: 'stale comment ID',
    content: `<div class="comment-item article-comment" id="new-comment">${attachment('wrong')}</div>`,
    locator: { surface: 'main', sourceType: 'comment', postId: 'post-1', commentId: 'old-comment', commentIndex: 0 },
    reason: 'source_comment_not_found'
  },
  {
    name: 'covered download arrow',
    content: `${attachment('target')}<div style="position:fixed;inset:0;z-index:10;background:white"></div>`,
    reason: 'attachment_download_button_not_found'
  }
]) {
  test(`JANDI direct download stops safely for ${scenario.name}`, async ({ page }) => {
    const session = await renderFixture(page,
      `<article id="post-1" class="message article _message">${scenario.content}
       <button class="file-group-download-all-button">전체 저장</button></article>`);
    await expect(clickJandiAttachmentDownload({
      client: { call: async (method, params) => ({ result: await session.send(method, params) }) },
      locator: scenario.locator ?? { surface: 'main', sourceType: 'post', postId: 'post-1' },
      filename: 'SOP.docx'
    })).rejects.toThrow(scenario.reason);
    expect(await page.evaluate(() => ({
      downloads: window.downloadClicks, previews: window.previewClicks, all: window.allClicks
    }))).toEqual({ downloads: [], previews: 0, all: 0 });
  });
}
