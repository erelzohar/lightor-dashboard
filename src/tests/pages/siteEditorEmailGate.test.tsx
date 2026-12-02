import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import SiteEditor from '../../pages/SiteEditor';

/**
 * LT-746: with no site yet, an owner who has proven neither the email nor a
 * phone types the email's code before the builder opens; everyone else gets
 * the builder, and an account with a site the editor.
 */
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'he' } }) }));
const owner = vi.hoisted(() => ({ user: {} as Record<string, unknown> }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ auth: { user: owner.user } }) }));
vi.mock('../../contexts/ThemeContext', () => ({ useTheme: () => ({ direction: 'rtl' }) }));
vi.mock('../../pages/SiteBuilder', () => ({ default: () => <iframe title="builder-frame" data-testid="site-builder" /> }));
vi.mock('../../components/auth/EmailCodeGate', () => ({ default: () => <div data-testid="email-code-gate" /> }));
const state = vi.hoisted(() => ({ webConfig: { data: null as unknown, loading: false, error: null } }));
vi.mock('../../hooks/useAppSelector', () => ({
  useAppSelector: (selector: (s: typeof state) => unknown): unknown => selector(state),
}));
vi.mock('../../store/slices/webConfigSlice', () => ({
  fetchWebConfig: vi.fn(() => ({ type: 'webConfig/fetch' })),
  updateWebConfig: vi.fn(),
}));
vi.mock('../../hooks/useAppDispatch', () => ({ useAppDispatch: () => vi.fn() }));
vi.mock('../../services/entitlementsApi', () => ({ fetchMyEntitlements: vi.fn(async () => null) }));
vi.mock('../../services/imagesApi', () => ({ uploadImage: vi.fn(), deleteImage: vi.fn(async () => undefined) }));
vi.mock('../../services/appointmentsApi', () => ({ updateAppointmentType: vi.fn(async () => ({})) }));
vi.mock('../../services/aiApi', () => ({
  aiService: { editElement: vi.fn(), editSite: vi.fn(), draftSection: vi.fn(), restyle: vi.fn() },
  trimHistory: (m: unknown[]) => m,
}));

const base = { _id: 'u1', email: 'owner@example.com', role: 'user', boardingStatus: 'new' };

describe('SiteEditor before a site exists', () => {
  beforeEach(() => {
    state.webConfig.data = null;
  });

  it('shows the code screen, not the builder, to an unverified email with no phone', () => {
    owner.user = { ...base, isVerified: false };
    render(<SiteEditor />);
    expect(screen.getByTestId('email-code-gate')).toBeInTheDocument();
    expect(screen.queryByTitle('builder-frame')).toBeNull();
  });

  it('opens the builder for a verified email', () => {
    owner.user = { ...base, isVerified: true };
    render(<SiteEditor />);
    expect(screen.getByTitle('builder-frame')).toBeInTheDocument();
    expect(screen.queryByTestId('email-code-gate')).toBeNull();
  });

  it('opens the builder for an unverified email with a proven phone', () => {
    owner.user = { ...base, isVerified: false, phoneVerifiedAt: '2026-12-01T10:00:00.000Z' };
    render(<SiteEditor />);
    expect(screen.getByTitle('builder-frame')).toBeInTheDocument();
  });

  it('opens the builder for an admin', () => {
    owner.user = { ...base, role: 'admin', isVerified: false };
    render(<SiteEditor />);
    expect(screen.getByTitle('builder-frame')).toBeInTheDocument();
  });

  it('waits for the site of an account that has one, with no code screen', () => {
    owner.user = { ...base, isVerified: false, webConfig_id: 'wc1' };
    render(<SiteEditor />);
    expect(screen.queryByTestId('email-code-gate')).toBeNull();
    expect(screen.queryByTitle('builder-frame')).toBeNull();
  });
});
