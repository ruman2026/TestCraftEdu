import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { visibleNav } from '@/lib/admin-nav';
import { bn } from '@/i18n/bn';
import * as cm from '@/preview/content-admin-mocks';
import { mockUser } from '@/preview/mocks';
import { ContentDashboard } from './content-dashboard';

// ADM-01 (P2-S9a): a dashboard tile, coverage cell or paper link only becomes a link when the viewer's own menu holds
// that screen, so no link on the dashboard ever leads to the 403 page.

const render = (role: Parameters<typeof mockUser>[0], data = cm.MOCK_DASHBOARD) => {
  const { user } = mockUser(role);
  return renderToStaticMarkup(
    createElement(ContentDashboard, { t: bn, data, nav: visibleNav(user) }) as never,
  );
};

describe('ContentDashboard links follow the viewer menu', () => {
  it('a Content Admin reaches exam sources, imports, duplicates and reports', () => {
    const h = render('CONTENT_ADMIN');
    expect(h).toContain('href="/admin/exam-sources');
    expect(h).toContain('href="/admin/duplicates"');
    expect(h).toContain('href="/admin/reports"');
    expect(h).toContain('href="/admin/questions?needs=1"');
  });

  it('a Content Editor sees the same counts but no link into exam sources or imports', () => {
    const h = render('CONTENT_EDITOR', cm.MOCK_DASHBOARD_EDITOR);
    expect(h).not.toContain('/admin/exam-sources');
    expect(h).not.toContain('/admin/imports');
    expect(h).not.toContain('/admin/payments');
    // The editor's own screens stay linked.
    expect(h).toContain('href="/admin/questions?needs=1"');
    expect(h).toContain('href="/admin/duplicates"');
    // The coverage grid is still drawn, as plain figures.
    expect(h).toContain('data-testid="coverage-grid"');
  });
});
