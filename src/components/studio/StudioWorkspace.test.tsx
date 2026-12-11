import { Profiler } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { journalEntries, portfolioProjects, siteSettings } from '../../data/portfolio';
import type { JournalEntry, PortfolioProject, SiteSettings } from '../../domain/content';
import {
  archiveContent,
  getLatestSiteRebuildStatus,
  getSiteRebuildStatus,
  loadAdminJournal,
  loadAdminProjects,
  loadInquiries,
  loadSiteSettings,
  requestSiteRebuild,
  seedFallbackContent,
  type SiteRebuildStatusResult,
} from '../../lib/firebase/adminRepository';
import { StudioWorkspace } from './StudioWorkspace';

vi.mock('../../lib/firebase/adminRepository', () => ({
  archiveContent: vi.fn(() => Promise.resolve()),
  getLatestSiteRebuildStatus: vi.fn(),
  getSiteRebuildStatus: vi.fn(() => Promise.resolve({
    ok: true,
    targetRevision: 7,
    state: 'active',
    requestedRevision: 7,
    hookAcceptedRevision: 7,
    activeRevision: 7,
    queueStatus: 'hook-accepted',
    deploymentStatus: 'active',
    failureCode: null,
    activeDeploymentId: 'manual-deployment',
  })),
  loadAdminJournal: vi.fn(),
  loadAdminProjects: vi.fn(),
  loadInquiries: vi.fn(),
  loadSiteSettings: vi.fn(),
  requestSiteRebuild: vi.fn(() => Promise.resolve({
    ok: true,
    status: 'hook-accepted',
    requestId: 'manual-rebuild-request',
    revision: 7,
    acceptedRevision: 7,
    coalesced: false,
  })),
  restoreContent: vi.fn(() => Promise.resolve()),
  seedFallbackContent: vi.fn(() => Promise.resolve({
    ok: true,
    manifestHash: 'manifest-hash',
    ids: ['projects/draw-or-die', 'journal/mekan-ve-arayuz-arasinda'],
    createdCount: 2,
    skippedCount: 0,
  })),
}));

vi.mock('./ProjectEditor', () => ({
  ProjectEditor: ({
    initial,
    onSaved,
  }: {
    initial: PortfolioProject | null;
    onSaved: (project: PortfolioProject) => void;
  }) => (
    <button type="button" onClick={() => initial && onSaved(initial)}>
      Test projesini kaydet
    </button>
  ),
}));

vi.mock('./JournalEditor', () => ({
  JournalEditor: ({
    initial,
    onSaved,
  }: {
    initial: JournalEntry | null;
    onSaved: (entry: JournalEntry) => void;
  }) => (
    <button type="button" onClick={() => initial && onSaved(initial)}>
      Test yazısını kaydet
    </button>
  ),
}));

vi.mock('./SettingsEditor', () => ({
  SettingsEditor: ({
    initial,
    onSaved,
  }: {
    initial: SiteSettings;
    onSaved: (settings: SiteSettings) => void;
  }) => (
    <button type="button" onClick={() => onSaved(initial)}>
      Test ayarlarını kaydet
    </button>
  ),
}));

describe('StudioWorkspace rebuild ownership', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(loadAdminJournal).mockResolvedValue({
      valid: journalEntries[0] ? [journalEntries[0]] : [],
      invalid: [],
    });
    vi.mocked(loadAdminProjects).mockResolvedValue({
      valid: portfolioProjects[0] ? [portfolioProjects[0]] : [],
      invalid: [],
    });
    vi.mocked(loadInquiries).mockResolvedValue({
      valid: [],
      invalid: [],
      nextCursor: null,
      hasMore: false,
    });
    vi.mocked(loadSiteSettings).mockResolvedValue(siteSettings);
    vi.mocked(getLatestSiteRebuildStatus).mockResolvedValue({
      ok: true,
      targetRevision: 0,
      state: 'idle',
      requestedRevision: 0,
      hookAcceptedRevision: 0,
      activeRevision: 0,
      queueStatus: 'unknown',
      deploymentStatus: 'unknown',
      failureCode: null,
      activeDeploymentId: null,
    });
  });

  it('lets server onWrite own save, settings, archive, and seed rebuilds while preserving explicit manual rebuild', async () => {
    const project = portfolioProjects[0];
    const entry = journalEntries[0];
    if (!project || !entry) throw new Error('Expected content fixtures.');

    render(<StudioWorkspace userEmail="admin@example.com" onLogout={vi.fn()} />);

    await waitFor(() => expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Bekleyen otomatik rebuild yok.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Durumu yenile' }));
    await waitFor(() => expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole('button', { name: /Projects/ }));
    await screen.findByRole('button', { name: new RegExp(project.title.tr) });
    fireEvent.click(screen.getByRole('button', { name: new RegExp(project.title.tr) }));
    vi.mocked(getLatestSiteRebuildStatus).mockResolvedValue({
      ok: true,
      targetRevision: 8,
      state: 'awaiting-hook',
      requestedRevision: 8,
      hookAcceptedRevision: 7,
      activeRevision: 7,
      queueStatus: 'queued',
      deploymentStatus: 'active',
      failureCode: null,
      activeDeploymentId: 'deployment-7',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Test projesini kaydet' }));
    await waitFor(() => expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(3));
    expect(await screen.findByText('Otomatik rebuild dayanıklı kuyrukta.')).toBeInTheDocument();
    vi.mocked(getLatestSiteRebuildStatus).mockResolvedValue({
      ok: true,
      targetRevision: 8,
      state: 'active',
      requestedRevision: 8,
      hookAcceptedRevision: 8,
      activeRevision: 8,
      queueStatus: 'hook-accepted',
      deploymentStatus: 'active',
      failureCode: null,
      activeDeploymentId: 'deployment-8',
    });
    expect(await screen.findByText('Otomatik rebuild canlı olarak doğrulandı.', {}, { timeout: 3000 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Journal/ }));
    await screen.findByRole('button', { name: new RegExp(entry.title.tr) });
    fireEvent.click(screen.getByRole('button', { name: new RegExp(entry.title.tr) }));
    fireEvent.click(screen.getByRole('button', { name: 'Test yazısını kaydet' }));

    fireEvent.click(screen.getByRole('button', { name: /Settings/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Test ayarlarını kaydet' }));

    fireEvent.click(screen.getByRole('button', { name: /Projects/ }));
    await screen.findByRole('button', { name: 'Arşivle' });
    fireEvent.click(screen.getByRole('button', { name: 'Arşivle' }));
    const dialog = await screen.findByRole('dialog', { name: 'İçeriği arşivle' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Arşivle' }));

    await waitFor(() => expect(archiveContent).toHaveBeenCalledWith('projects', project.slug));
    expect(screen.getByText(/Proje arşivlendi; rebuild sunucu tarafındaki dayanıklı içerik senkronizasyon kuyruğuna alındı/)).toBeInTheDocument();
    expect(screen.getByText(/Proje arşivlendi/)).toHaveTextContent('canlı dağıtım onayı değildir');
    expect(requestSiteRebuild).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Overview/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Riskli işlemi aç' }));
    fireEvent.change(screen.getByLabelText('Onay ifadesi'), { target: { value: 'SEED' } });
    fireEvent.click(screen.getByRole('button', { name: 'Riski kabul et ve yaz' }));

    await waitFor(() => expect(seedFallbackContent).toHaveBeenCalledTimes(1));
    const seedSuccess = await screen.findByText(/2 eksik başlangıç kaydı oluşturuldu/);
    expect(seedSuccess).toHaveTextContent('sunucu tarafındaki dayanıklı içerik senkronizasyon kuyruğuna alındı');
    expect(seedSuccess).toHaveTextContent('canlı dağıtım onayı değildir');
    expect(requestSiteRebuild).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Manuel rebuild iste' }));
    await waitFor(() => expect(requestSiteRebuild).toHaveBeenCalledWith({ reason: 'manual' }));
    expect(await screen.findByText(/Rebuild hook’u kabul edildi/)).toBeInTheDocument();
    await waitFor(() => expect(getSiteRebuildStatus).toHaveBeenCalledWith(7), { timeout: 3000 });
    expect(await screen.findByText('Statik dağıtım canlı olarak doğrulandı.')).toBeInTheDocument();
  }, 15_000);

  it('exposes #main-content landmark, matching skip link, and a single h1 across views', async () => {
    const { container } = render(<StudioWorkspace userEmail="admin@example.com" onLogout={vi.fn()} />);
    await waitFor(() => expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(1));

    const main = container.querySelector('main');
    expect(main).toHaveAttribute('id', 'main-content');
    expect(main).toHaveAttribute('tabindex', '-1');
    const skipLink = screen.getByRole('link', { name: 'Ana içeriğe geç' });
    expect(skipLink).toHaveAttribute('href', '#main-content');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /Projects/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Projects' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /Journal/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Journal' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /Inbox/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Inbox' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('does not mutate live-region text during routine 15s background polls when status is unchanged', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      // Idle polling settles; an in-progress rebuild keeps the 15s background poll alive.
      vi.mocked(getLatestSiteRebuildStatus).mockResolvedValue(makeRebuildStatus({
        targetRevision: 11, state: 'awaiting-hook', requestedRevision: 11, hookAcceptedRevision: 10,
        activeRevision: 10, queueStatus: 'queued', deploymentStatus: 'active',
      }));
      render(<StudioWorkspace userEmail="admin@example.com" onLogout={vi.fn()} />);
      await waitFor(() => expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(1));

      const liveRegion = screen.getByRole('status');
      let mutations = 0;
      const observer = new MutationObserver(() => {
        mutations += 1;
      });
      observer.observe(liveRegion, { childList: true, characterData: true, subtree: true });

      await vi.advanceTimersByTimeAsync(15_000);
      await waitFor(() => expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(2));
      await vi.advanceTimersByTimeAsync(15_000);
      await waitFor(() => expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(3));

      observer.disconnect();
      expect(mutations).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

const makeRebuildStatus = (
  overrides: Partial<SiteRebuildStatusResult> = {},
): SiteRebuildStatusResult => ({
  ok: true,
  targetRevision: 0,
  state: 'idle',
  requestedRevision: 0,
  hookAcceptedRevision: 0,
  activeRevision: 0,
  queueStatus: 'unknown',
  deploymentStatus: 'unknown',
  failureCode: null,
  activeDeploymentId: null,
  ...overrides,
});

const setDocumentHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('StudioWorkspace bounded rebuild polling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    setDocumentHidden(false);
    vi.mocked(loadAdminJournal).mockResolvedValue({
      valid: journalEntries[0] ? [journalEntries[0]] : [],
      invalid: [],
    });
    vi.mocked(loadAdminProjects).mockResolvedValue({
      valid: portfolioProjects[0] ? [portfolioProjects[0]] : [],
      invalid: [],
    });
    vi.mocked(loadInquiries).mockResolvedValue({
      valid: [],
      invalid: [],
      nextCursor: null,
      hasMore: false,
    });
    vi.mocked(loadSiteSettings).mockResolvedValue(siteSettings);
    vi.mocked(getLatestSiteRebuildStatus).mockResolvedValue(makeRebuildStatus());
  });

  afterEach(() => {
    setDocumentHidden(false);
    vi.useRealTimers();
  });

  it.each<SiteRebuildStatusResult>([
    makeRebuildStatus({ state: 'idle' }),
    makeRebuildStatus({
      targetRevision: 8,
      state: 'active',
      requestedRevision: 8,
      hookAcceptedRevision: 8,
      activeRevision: 8,
      queueStatus: 'hook-accepted',
      deploymentStatus: 'active',
      activeDeploymentId: 'deployment-8',
    }),
    makeRebuildStatus({
      targetRevision: 9,
      state: 'hook-failed',
      requestedRevision: 9,
      hookAcceptedRevision: 8,
      activeRevision: 8,
      queueStatus: 'failed',
      deploymentStatus: 'active',
      failureCode: 'hook-timeout',
    }),
    makeRebuildStatus({
      targetRevision: 10,
      state: 'deploy-failed',
      requestedRevision: 10,
      hookAcceptedRevision: 10,
      activeRevision: 8,
      queueStatus: 'hook-accepted',
      deploymentStatus: 'finalize-failed',
      failureCode: 'deploy-error',
    }),
  ])('stops after one poll on terminal state "$state" across a simulated 1-hour idle session', async (terminalResult) => {
    vi.mocked(getLatestSiteRebuildStatus).mockResolvedValue(terminalResult);

    render(<StudioWorkspace userEmail="admin@example.com" onLogout={vi.fn()} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(1);

    // Advance 1 full hour (previously emitted 240 redundant 15s polls).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(1);
  });

  it('emits zero polls while the tab is hidden and re-checks a settled state once per return', async () => {
    setDocumentHidden(true);

    render(<StudioWorkspace userEmail="admin@example.com" onLogout={vi.fn()} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(0);

    // Becoming visible runs the pending initial poll once, then settles on idle.
    await act(async () => {
      setDocumentHidden(false);
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(1);

    // Returning to a settled terminal state re-checks exactly once, then settles again.
    await act(async () => {
      setDocumentHidden(true);
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
      setDocumentHidden(false);
      await vi.advanceTimersByTimeAsync(60 * 1000);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(2);
  });

  it('pauses active background polling while hidden and resumes immediately when visible', async () => {
    vi.mocked(getLatestSiteRebuildStatus).mockResolvedValue(makeRebuildStatus({
      targetRevision: 11,
      state: 'awaiting-hook',
      requestedRevision: 11,
      hookAcceptedRevision: 10,
      activeRevision: 10,
      queueStatus: 'queued',
      deploymentStatus: 'active',
    }));

    render(<StudioWorkspace userEmail="admin@example.com" onLogout={vi.fn()} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(1);

    // Hide tab for 10 minutes: zero background polls while hidden.
    await act(async () => {
      setDocumentHidden(true);
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(1);

    // Complete rebuild while hidden, then return to tab: immediate check settles on active.
    vi.mocked(getLatestSiteRebuildStatus).mockResolvedValue(makeRebuildStatus({
      targetRevision: 11,
      state: 'active',
      requestedRevision: 11,
      hookAcceptedRevision: 11,
      activeRevision: 11,
      queueStatus: 'hook-accepted',
      deploymentStatus: 'active',
      activeDeploymentId: 'deployment-11',
    }));
    await act(async () => {
      setDocumentHidden(false);
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Otomatik rebuild canlı olarak doğrulandı.')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(2);
  });

  it('suppresses background polls during manual deploys and refreshes once when manual monitoring ends', async () => {
    vi.mocked(getSiteRebuildStatus)
      .mockResolvedValueOnce(makeRebuildStatus({
        targetRevision: 7,
        state: 'deploying',
        requestedRevision: 7,
        hookAcceptedRevision: 7,
        activeRevision: 6,
        queueStatus: 'hook-accepted',
        deploymentStatus: 'preparing',
      }))
      .mockResolvedValueOnce(makeRebuildStatus({
        targetRevision: 7,
        state: 'deploying',
        requestedRevision: 7,
        hookAcceptedRevision: 7,
        activeRevision: 6,
        queueStatus: 'hook-accepted',
        deploymentStatus: 'finalizing',
      }))
      .mockResolvedValueOnce(makeRebuildStatus({
        targetRevision: 7,
        state: 'active',
        requestedRevision: 7,
        hookAcceptedRevision: 7,
        activeRevision: 7,
        queueStatus: 'hook-accepted',
        deploymentStatus: 'active',
        activeDeploymentId: 'manual-deployment-7',
      }));

    render(<StudioWorkspace userEmail="admin@example.com" onLogout={vi.fn()} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(1);

    // Start manual rebuild.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Manuel rebuild iste' }));
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(requestSiteRebuild).toHaveBeenCalledWith({ reason: 'manual' });

    // During manual monitoring (1.5s + 5s), only getSiteRebuildStatus runs; 0 background polls.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500 + 5000);
    });
    expect(getSiteRebuildStatus).toHaveBeenCalledTimes(2);
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(1);

    // Prepare updated latest status and finish manual deploy on next 5s tick.
    vi.mocked(getLatestSiteRebuildStatus).mockResolvedValue(makeRebuildStatus({
      targetRevision: 7,
      state: 'active',
      requestedRevision: 7,
      hookAcceptedRevision: 7,
      activeRevision: 7,
      queueStatus: 'hook-accepted',
      deploymentStatus: 'active',
      activeDeploymentId: 'manual-deployment-7',
    }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(getSiteRebuildStatus).toHaveBeenCalledTimes(3);
    expect(screen.getByText('Statik dağıtım canlı olarak doğrulandı.')).toBeInTheDocument();
    // Exactly one background refresh after manual monitoring ends.
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(2);

    // No further background polls afterwards.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(2);
  });

  it('performs one final manual status check on visibility after being hidden past the 15-minute timeout', async () => {
    vi.mocked(getSiteRebuildStatus)
      .mockResolvedValueOnce(makeRebuildStatus({
        targetRevision: 7,
        state: 'deploying',
        requestedRevision: 7,
        hookAcceptedRevision: 7,
        activeRevision: 6,
        queueStatus: 'hook-accepted',
        deploymentStatus: 'preparing',
      }))
      .mockResolvedValueOnce(makeRebuildStatus({
        targetRevision: 7,
        state: 'active',
        requestedRevision: 7,
        hookAcceptedRevision: 7,
        activeRevision: 7,
        queueStatus: 'hook-accepted',
        deploymentStatus: 'active',
        activeDeploymentId: 'manual-after-hidden',
      }));

    render(<StudioWorkspace userEmail="admin@example.com" onLogout={vi.fn()} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Manuel rebuild iste' }));
      await vi.advanceTimersByTimeAsync(100);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(getSiteRebuildStatus).toHaveBeenCalledTimes(1);

    // Hide tab for 20 minutes (> 15-minute manual deploy timeout): zero polls while hidden.
    await act(async () => {
      setDocumentHidden(true);
      await vi.advanceTimersByTimeAsync(20 * 60 * 1000);
    });
    expect(getSiteRebuildStatus).toHaveBeenCalledTimes(1);

    // Becoming visible runs one final check and reports deployed instead of timing out.
    await act(async () => {
      setDocumentHidden(false);
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(getSiteRebuildStatus).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Statik dağıtım canlı olarak doğrulandı.')).toBeInTheDocument();
  });

  it('discovers post-save rebuilds within 3 seconds even with initial onWrite lag and stops once terminal', async () => {
    const project = portfolioProjects[0];
    if (!project) throw new Error('Expected project fixture.');

    render(<StudioWorkspace userEmail="admin@example.com" onLogout={vi.fn()} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(1);

    // Navigate to project editor.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Projects/ }));
      await vi.advanceTimersByTimeAsync(100);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(project.title.tr) }));
      await vi.advanceTimersByTimeAsync(100);
    });

    // Simulate Firestore onWrite lag: first poll after save is still idle,
    // second poll (1.5s) sees awaiting-hook, third poll (3s) sees active.
    vi.mocked(getLatestSiteRebuildStatus)
      .mockResolvedValueOnce(makeRebuildStatus({ state: 'idle' }))
      .mockResolvedValueOnce(makeRebuildStatus({
        targetRevision: 12,
        state: 'awaiting-hook',
        requestedRevision: 12,
        hookAcceptedRevision: 11,
        activeRevision: 11,
        queueStatus: 'queued',
        deploymentStatus: 'active',
      }))
      .mockResolvedValueOnce(makeRebuildStatus({
        targetRevision: 12,
        state: 'active',
        requestedRevision: 12,
        hookAcceptedRevision: 12,
        activeRevision: 12,
        queueStatus: 'hook-accepted',
        deploymentStatus: 'active',
        activeDeploymentId: 'deployment-12',
      }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Test projesini kaydet' }));
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(3);
    expect(screen.getByText('Otomatik rebuild dayanıklı kuyrukta.')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(4);
    expect(screen.getByText('Otomatik rebuild canlı olarak doğrulandı.')).toBeInTheDocument();

    // Stops immediately after transitioning from in-progress to active, even though < 30s elapsed.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(4);
  });

  it('caps background read failures at 3 consecutive attempts and preserves manual Durumu yenile retry', async () => {
    vi.mocked(getLatestSiteRebuildStatus).mockRejectedValue(new Error('network-down'));

    render(<StudioWorkspace userEmail="admin@example.com" onLogout={vi.fn()} />);

    // 1st failure at t=0, 2nd at t=15s, 3rd at t=30s -> stops.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(3);

    // No further automatic retries over 1 hour.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(3);

    // Explicit user retry recovers.
    vi.mocked(getLatestSiteRebuildStatus).mockResolvedValue(makeRebuildStatus({ state: 'idle' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Durumu yeniden oku' }));
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(4);
    expect(screen.getByText('Bekleyen otomatik rebuild yok.')).toBeInTheDocument();
  });

  it('avoids extra renders when background poll responses are unchanged', async () => {
    const inProgress = makeRebuildStatus({
      targetRevision: 15,
      state: 'awaiting-hook',
      requestedRevision: 15,
      hookAcceptedRevision: 14,
      activeRevision: 14,
      queueStatus: 'queued',
      deploymentStatus: 'active',
    });
    vi.mocked(getLatestSiteRebuildStatus).mockImplementation(() => Promise.resolve({ ...inProgress }));

    const onRender = vi.fn();
    render(
      <Profiler id="studio-workspace" onRender={onRender}>
        <StudioWorkspace userEmail="admin@example.com" onLogout={vi.fn()} />
      </Profiler>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(1);
    const rendersAfterInitialLoad = onRender.mock.calls.length;

    // Advance through 3 unchanged 15s background poll ticks: zero extra renders.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000);
    });
    expect(getLatestSiteRebuildStatus).toHaveBeenCalledTimes(4);
    expect(onRender.mock.calls.length).toBe(rendersAfterInitialLoad);
    expect(screen.getByRole('button', { name: 'Durumu yenile' })).toBeEnabled();
  });
});
