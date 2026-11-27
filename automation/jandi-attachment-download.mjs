// This function is serialized into the JANDI renderer. Keep it self-contained.
export function locateJandiAttachmentDownload({ locator = {}, filename, phase = 'prepare' }) {
  const normalize = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const visible = (element) => {
    const rect = element?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return false;
    for (let current = element; current; current = current.parentElement) {
      const style = getComputedStyle(current);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    }
    return true;
  };
  const cards = [...document.querySelectorAll('.message.article._message')];
  const detailPanels = [...document.querySelectorAll('.detail-container.msg-thread-detail')].filter(visible);
  const card = locator.surface === 'detail'
    ? null
    : (locator.postId ? document.getElementById(locator.postId) : cards[locator.postIndex]);
  const detailPanel = locator.surface === 'detail' ? detailPanels[locator.panelIndex] : null;
  const commentSelector = locator.surface === 'detail' ? '.comment-item' : '.comment-item.article-comment';
  const comments = [...((detailPanel ?? card)?.querySelectorAll(commentSelector) ?? [])];
  const source = locator.sourceType === 'comment'
    ? (locator.commentId
        ? comments.find((comment) => comment.id === locator.commentId)
        : comments[locator.commentIndex])
    : (detailPanel?.querySelector('.file-detail-header.msg-thread-header') ?? card);
  if (!source) return { status: 'not_found', reason: 'source_comment_not_found' };

  const expected = normalize(filename);
  if (!expected) return { status: 'not_found', reason: 'attachment_element_not_found' };
  const scopedElements = [...source.querySelectorAll('*')].filter((element) => (
    locator.sourceType === 'comment'
      ? element.closest(commentSelector) === source
      : !element.closest('.comment-item')
  ));
  const rows = new Set();
  for (const element of scopedElements) {
    // Exact names avoid choosing another attachment whose name contains this one.
    if (normalize(element.textContent) !== expected
      && normalize(element.getAttribute('title')) !== expected) continue;
    const row = element.closest('._attachment-wrap') ?? element.closest('.preview-file-wrap');
    if (row && source.contains(row)) rows.add(row);
  }
  if (rows.size !== 1) {
    return {
      status: 'not_found',
      reason: rows.size > 1 ? 'attachment_element_ambiguous' : 'attachment_element_not_found'
    };
  }
  const [row] = rows;
  if (phase === 'prepare') row.scrollIntoView({ block: 'center', inline: 'nearest' });
  // Use only the per-file original-download control observed in JANDI's DOM.
  // Never click onPreviewClick, a neighbouring attachment, or Download All.
  const control = phase === 'prepare' ? row : row.querySelector('._fileOriginDownload');
  if (!control || !visible(control)) {
    return { status: 'not_found', reason: 'attachment_download_button_not_found' };
  }
  const rect = control.getBoundingClientRect();
  return { status: 'ready', x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

export async function clickJandiAttachmentDownload({ client, locator, filename }) {
  const locate = async (phase) => {
    const response = await client.call('Runtime.evaluate', {
      expression: `(${locateJandiAttachmentDownload.toString()})(${JSON.stringify({ locator, filename, phase })})`,
      returnByValue: true
    });
    return response.result?.result?.value ?? { status: 'not_found', reason: 'attachment_element_not_found' };
  };
  const requireReady = (result) => {
    if (result.status === 'ready') return result;
    const error = new Error(result.reason);
    error.code = 'JANDI_ATTACHMENT_NOT_FOUND';
    throw error;
  };
  const row = requireReady(await locate('prepare'));
  await client.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: row.x, y: row.y });
  // JANDI reveals the arrow on hover; re-read its position after hover/scroll.
  let button;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    button = await locate('download');
    if (button.status === 'ready') break;
    if (button.reason !== 'attachment_download_button_not_found') break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  requireReady(button);
  // Stop if another panel or overlay covers the control instead of clicking it.
  const hit = await client.call('Runtime.evaluate', {
    expression: `(() => {
      const element = document.elementFromPoint(${JSON.stringify(button.x)}, ${JSON.stringify(button.y)});
      return Boolean(element?.closest('._fileOriginDownload'));
    })()`,
    returnByValue: true
  });
  if (!hit.result?.result?.value) requireReady({ status: 'not_found', reason: 'attachment_download_button_obscured' });
  for (const type of ['mousePressed', 'mouseReleased']) {
    await client.call('Input.dispatchMouseEvent', {
      type, x: button.x, y: button.y, button: 'left', clickCount: 1
    });
  }
  return { status: 'clicked', filename, downloadMethod: 'attachment_download_button' };
}
