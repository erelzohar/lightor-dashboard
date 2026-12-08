import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ExternalLink, LayoutGrid, Layers, Loader2, Monitor, Palette, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Plus, Redo2, RotateCcw, Save, Smartphone, Undo2, X, CheckCircle2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { AxiosError } from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useUnsavedChangesGuard } from '../contexts/LeaveGuardContext';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { useAppSelector } from '../hooks/useAppSelector';
import { fetchWebConfig, updateWebConfig } from '../store/slices/webConfigSlice';
import { updateAppointmentType } from '../services/appointmentsApi';
import { deleteImage } from '../services/imagesApi';
import globals from '../services/globals';
import { removedStoredImages, storedImageName, unreferencedImages } from '../utils/aiReconcile';
import { isSiteLive } from '../utils/siteLive';
import { useDraft, type DraftUpdate } from '../hooks/useDraft';
import { usePreviewBridge, type SiteField, type SiteSelection } from '../hooks/usePreviewBridge';
import { switchFade, useDeviceSwitch } from '../hooks/useDeviceSwitch';
import { PhoneSurround, SCREEN_RADIUS, phoneBox, usePhoneScale } from '../components/siteEditor/phoneShell';
import { getAt, patchBlock, removeAt, setAt } from '../utils/editorPaths';
import { heroLookOf } from '../utils/editorOptions';
import { fieldInfo, galleryItemPath, sectionFieldsFromConfig } from '../utils/editorFields';
import { addGalleryPhoto, addSection, availabilityOf, cleanForSave, moveBlockTo, rowsOf, withBlocks, type SectionRow } from '../utils/siteSections';
import { aiService } from '../services/aiApi';
import { isAccountNotVerified, isAiBusy } from '../lib/aiErrors';
import { fetchMyEntitlements } from '../services/entitlementsApi';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import TextPanel from '../components/siteEditor/TextPanel';
import ButtonStyleSelect from '../components/siteEditor/ButtonStyleSelect';
import { TitleHeadlineChoices } from '../components/siteEditor/HeadlineChoices';
import ImagePanel from '../components/siteEditor/ImagePanel';
import SectionPanel from '../components/siteEditor/SectionPanel';
import PagePanel from '../components/siteEditor/PagePanel';
import SectionsPanel from '../components/siteEditor/SectionsPanel';
import AddSectionPanel from '../components/siteEditor/AddSectionPanel';
import { ProductPagePanel, ProductsPagePanel, previewProductsOf } from '../components/siteEditor/ProductDesign';
import { BlogPagePanel, PostPagePanel, previewPostsOf } from '../components/siteEditor/BlogDesign';
import { withBlogSection } from '../utils/blogLooks';
import { fieldLabel, sectionLabel, vocabLang } from '../components/siteEditor/labels';
import SiteBuilder from './SiteBuilder';
import EmailCodeGate from '../components/auth/EmailCodeGate';
import type { WebConfig } from '../types';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/segmented-tabs';
import { publicSiteUrlOf, siteUrlOf } from '../utils/siteUrl';
import { isLeadsSite } from '../utils/siteMode';
import { pop } from '../components/ui/pop-button';
import { usePhoneBar } from '../contexts/PhoneBarContext';
import { useIsPhone } from '../hooks/useIsPhone';
import { navTile, TAB_ITEM, TAB_IDLE, TAB_ACTIVE } from '../components/layout/navTiles';
import { cn } from '../lib/utils';

const CLIENT_APP_URL =
  (import.meta.env.VITE_CLIENT_APP_URL as string | undefined) || 'http://localhost:5174';

/** LT-758 (round 5): the pictures of the before/after pairs. */
const pairPicturesOf = (config: WebConfig): string[] =>
  (config.blocks ?? []).flatMap((b) => (b.type === 'beforeAfter' && Array.isArray(b.props?.pairs)
    ? (b.props.pairs as Array<{ before?: unknown; after?: unknown }>).flatMap((p) => [p?.before, p?.after]).filter((n): n is string => typeof n === 'string')
    : []));

/** Every picture on the site, once. */
const siteImagesOf = (config: WebConfig): string[] => {
  const names = [
    config.logoImageName,
    config.components?.hero?.heroImageSrc,
    ...(config.components?.portfolio?.items ?? []).map((i) => i.url),
    ...(config.appointmentTypes ?? []).map((a) => a.image ?? ''),
    ...pairPicturesOf(config),
  ].filter((n): n is string => !!n);
  return Array.from(new Set(names));
};

/** LT-758 (round 5): a before/after picture is one of the site's own uploads (the server takes no other). */
const UPLOAD_NAME = /^[A-Za-z0-9_-]+\.(webp|png|jpe?g)$/i;
const isOwnUpload = (ref: string): boolean => UPLOAD_NAME.test(storedImageName(ref, globals.imagesUrl) ?? '');
const isPairPicture = (path: string): boolean => /^blocks\.[^.]+\.props\.pairs\.\d+\.(before|after)$/.test(path);

/**
 * LT-249 — the site editor (lightor-ai-split-plan.md §4). The live site in a
 * preview; a click on any text, picture or section selects it here; the panel
 * edits it by hand or with the AI; every change lands in one draft with undo
 * and redo; one Save publishes. A business without a site yet builds it with
 * the signup wizard, framed (SiteBuilder, LT-388).
 */
const SiteEditor: React.FC = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { auth } = useAuth();
  const webConfig = useAppSelector((state) => state.webConfig.data);
  // LT-610: a page with a blog holds its section from the start (the site draws it so).
  const editable = useMemo(() => (webConfig ? withBlogSection(webConfig) : webConfig), [webConfig]);
  // Every page names the window (LT-444): without this the tab kept the
  // previous page's title, here and in the builder for a business with no site.
  document.title = t('siteEditor.title');

  useEffect(() => {
    if (auth.user?.webConfig_id && !webConfig) dispatch(fetchWebConfig(auth.user.webConfig_id));
  }, [auth.user?.webConfig_id, webConfig, dispatch]);

  if (!webConfig?._id) {
    if (auth.user?.webConfig_id) {
      return <div className="flex-1 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
    }
    // LT-746: the server builds no site for an owner who has proven neither the
    // email nor a phone; the code from the email comes first, then the builder.
    const user = auth.user;
    if (user && user.role !== 'admin' && !user.isVerified && !user.phoneVerifiedAt) return <EmailCodeGate />;
    return <SiteBuilder />;
  }
  return <Editor key={webConfig._id} saved={editable ?? webConfig} />;
};

const Editor: React.FC<{ saved: WebConfig }> = ({ saved }) => {
  const { t, i18n } = useTranslation();
  const lang = vocabLang(i18n.language);
  const { direction } = useTheme();
  const { auth } = useAuth();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const draft = useDraft<WebConfig>(saved);
  // LT-514: what an image can be swapped for: every picture the site has had
  // in this visit. Only those in the draft right now lost the one just
  // replaced, one picture per pick, with no way back to it. Pictures deleted
  // on a save or a discard leave the list.
  const [seenImages, setSeenImages] = useState(() => siteImagesOf(draft.value));
  const imagesNow = siteImagesOf(draft.value);
  if (imagesNow.some((name) => !seenImages.includes(name))) {
    setSeenImages(Array.from(new Set([...seenImages, ...imagesNow])));
  }
  const forgetImages = (names: string[]) => setSeenImages((seen) => seen.filter((name) => !names.includes(name)));
  const baseRef = useRef<WebConfig>(saved);
  const [selection, setSelection] = useState<SiteSelection | null>(null);
  const [pageOpen, setPageOpen] = useState(false);
  const { device, picked: pickedDevice, hidden: switchingDevice, switchTo: setDevice } = useDeviceSwitch<'desktop' | 'phone'>('desktop');
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const uploads = useRef<Set<string>>(new Set());
  const iframeRef = useRef<HTMLIFrameElement>(null);
  // LT-768: the phone at a phone's proportions, scaled down to the room the workspace has.
  const workspaceRef = useRef<HTMLDivElement>(null);
  const phoneScale = usePhoneScale(workspaceRef, device === 'phone');

  // A request typed in the floating assistant (it still lands here until Lighty, phase 2).
  // Forgotten once sent (LT-315): the design tab re-mounts its chat on every
  // tab switch or selection, and each new chat would send it again.
  const [initialMessage, setInitialMessage] = useState(() => (location.state as { floatingMessage?: string } | null)?.floatingMessage);
  const initialMessageSent = useCallback(() => setInitialMessage(undefined), []);
  // LT-252: with nothing selected the panel is the whole site — its sections, or its design.
  // It opens on the design (LT-386, Erel); a phone opens no panel until a tab is tapped.
  // LT-545: 'page' is the design of the page the preview shows, on the products' own pages.
  const [siteTab, setSiteTab] = useState<'sections' | 'design' | 'page'>('design');
  // The add-section list, placed below a section (`after`) or where each one belongs (null).
  const [adding, setAdding] = useState<{ after: string | null } | null>(null);
  // The section the AI is drafting for the owner.
  const [drafting, setDrafting] = useState<string | null>(null);
  // An add waits for its draft; it lands on the draft as it is by then.
  const draftRef = useRef(draft.value);
  draftRef.current = draft.value;
  useEffect(() => {
    if (initialMessage) {
      window.history.replaceState({}, '');
      setPageOpen(true);
    }
  }, [initialMessage]);

  // Built safely (LT-315, L2): the preview's origin is also the only origin
  // the editor's bridge trusts. LT-661: the frame stays on the Lightor
  // address whatever domain the owner connected (the edge leaves a framed
  // request there, and the domain cannot be framed by the dashboard); only
  // the link a person opens goes to the domain (`publicSite`).
  const liveSite = siteUrlOf(saved.subDomain);
  const publicSite = publicSiteUrlOf(saved);
  const previewUrl = import.meta.env.PROD && liveSite ? liveSite : CLIENT_APP_URL;
  const siteOrigin = useMemo(() => new URL(previewUrl).origin, [previewUrl]);

  // LT-594 (Erel): on a wide screen the panel can step aside so the site shows bigger; whatever is
  // picked to edit (a click on the site, a tab) brings it back.
  const [panelHidden, setPanelHidden] = useState(false);
  const select = useCallback((next: SiteSelection | null) => {
    setSelection(next);
    setAdding(null);
    if (next) {
      setPageOpen(false);
      setPanelHidden(false);
    }
  }, []);
  // On a phone the panel opens over the lower screen: bring what was tapped to the top.
  const scrollRef = useRef<(target: { path?: string | null; section?: string | null; block?: 'start' | 'center' }) => void>(() => undefined);
  const selectFromSite = useCallback((next: SiteSelection | null) => {
    select(next);
    if (next && window.innerWidth < 768) {
      scrollRef.current(next.kind === 'section' ? { section: next.section, block: 'start' } : { path: next.path, block: 'start' });
    }
  }, [select]);
  // LT-312: a Plus site's corner is Lighty, not the contact button — the
  // preview shows it as the live site does (the draft itself carries no plan).
  const [plus, setPlus] = useState(false);
  // LT-570: on a plan without the paid designs the site shows their sections'
  // defaults; the preview says so too (`motion: false`), as the server does.
  const [paidDesigns, setPaidDesigns] = useState(true);
  useEffect(() => {
    let live = true;
    void fetchMyEntitlements().then((e) => {
      if (!live) return;
      setPlus(!!e && e.plan !== 'free');
      setPaidDesigns(e?.limits?.motionDesigns !== false);
    });
    return () => { live = false; };
  }, []);
  const previewConfig = useMemo(
    () => ({ ...draft.value, ...(plus ? { assistant: true } : {}), ...(paidDesigns ? {} : { motion: false }) }),
    [draft.value, plus, paidDesigns]
  );
  const bridge = usePreviewBridge({ iframeRef, siteOrigin, config: previewConfig, selection, onSelect: selectFromSite });
  scrollRef.current = bridge.scrollTo;

  // ── LT-545: the site's pages (Erel: design the products' page and a product's page) ──
  // The preview shows one page at a time; the switcher moves it, and the panel
  // offers what can be designed on the page it shows.
  const framePath = bridge.path;
  const pageKind: 'home' | 'products' | 'product' | 'blog' | 'post' = framePath === '/products' ? 'products'
    : framePath.startsWith('/products/') ? 'product'
    : framePath === '/blog' ? 'blog'
    : framePath.startsWith('/blog/') ? 'post'
    : 'home';
  const productSlug = pageKind === 'product' ? decodeURIComponent(framePath.slice('/products/'.length)) : null;
  const hasPages = !!draft.value.products?.pages;
  const previewProducts = previewProductsOf(draft.value);
  // LT-610: the blog's two pages, on a site with a blog (Pro, a post out).
  const previewPosts = previewPostsOf(draft.value);
  const hasBlog = previewPosts.length > 0;
  const goPage = (kind: string) => {
    const to = kind === 'products' ? '/products'
      : kind === 'product' && previewProducts[0] ? `/products/${encodeURIComponent(previewProducts[0].slug)}`
      : kind === 'blog' ? '/blog'
      : kind === 'post' && previewPosts[0] ? `/blog/${encodeURIComponent(previewPosts[0].slug)}`
      : '/';
    if (to !== framePath) bridge.go(to);
  };
  // Another page: nothing of the last one stays selected, and the panel shows the new one's choices.
  useEffect(() => {
    setSelection(null);
    setAdding(null);
    setSiteTab((tab) => (pageKind === 'home' ? (tab === 'page' ? 'design' : tab) : 'page'));
  }, [pageKind]);
  // A site whose products lost their pages (one product left, a plan without them) is shown its home.
  const goFrame = bridge.go;
  useEffect(() => {
    const productsPage = pageKind === 'products' || pageKind === 'product';
    const blogPage = pageKind === 'blog' || pageKind === 'post';
    if ((productsPage && !hasPages) || (blogPage && !hasBlog)) goFrame('/');
  }, [hasPages, hasBlog, pageKind, goFrame]);

  const update = useCallback((next: DraftUpdate<WebConfig>, mergeKey?: string) => draft.set(next, mergeKey), [draft]);
  // LT-320: a gallery photo uploaded here lands on the draft as it is once the
  // upload is done — through the updater (LT-315), so edits made while it
  // uploaded stay.
  const addPhoto = (imageName: string) => {
    uploads.current.add(imageName);
    update((prev) => addGalleryPhoto(prev, imageName));
  };
  // On the draft as it is when the value lands (LT-315): an upload or an AI
  // answer can arrive after other edits, which must not be reverted.
  const setField = (path: string, value: unknown) => update((prev) => setAt(prev, path, value), path);

  // ── LT-252: the page's sections ──
  const rows = useMemo(() => rowsOf(draft.value, bridge.layout), [draft.value, bridge.layout]);

  // A selection whose section is gone (removed, or undone back to a legacy page) closes -
  // a field of it too (LT-429: undoing an added section left its field open, typing into nothing).
  useEffect(() => {
    const id = selection?.section ?? null;
    if (!id || id === 'navbar' || id === 'contactButton') return;
    const blocks = draft.value.blocks;
    if (blocks?.length ? !blocks.some((b) => b.id === id) : /^b\d+$/.test(id)) setSelection(null);
  }, [draft.value, selection]);

  /**
   * The draft with blocks — a legacy page turns into the blocks it is drawn
   * as — with the selection following its section to its new block.
   */
  const blocksNow = () => {
    const { config, idOf } = withBlocks(draftRef.current, bridge.layout);
    const idFor = (section: string | null | undefined) => (section ? idOf[section] ?? section : null);
    if (selection?.section && idOf[selection.section]) {
      const id = idOf[selection.section];
      const type = config.blocks?.find((b) => b.id === id)?.type ?? null;
      setSelection((s) => (s ? { ...s, section: id, sectionType: type } : s));
    }
    return { config, idFor };
  };

  const selectRow = (row: SectionRow) => {
    // A legacy page's sections are drawn under their own names until it has blocks.
    const section = row.key ?? row.id;
    const sectionType = row.key ?? row.type;
    select({ kind: 'section', path: null, section, sectionType, fields: sectionFieldsFromConfig(draft.value, section, sectionType) });
    bridge.scrollTo({ section, block: 'start' });
  };

  const toggleRow = (row: SectionRow) => {
    const { config } = blocksNow();
    const block = config.blocks?.find((b) => b.id === row.id);
    if (!block) return;
    const mod = { ...(block.mod ?? {}) };
    if (mod.hidden) delete mod.hidden; else mod.hidden = true;
    update(patchBlock(config, block.id, { mod }));
  };

  const moveRow = (row: SectionRow, to: number) => update(moveBlockTo(blocksNow().config, row.id, to));

  /** The selected section one place up or down — never above the opening or below the footer. */
  const moveSelected = (by: -1 | 1) => {
    const { config, idFor } = blocksNow();
    const blocks = config.blocks ?? [];
    const id = idFor(selection?.section);
    const at = blocks.findIndex((b) => b.id === id);
    if (!id || at === -1) return;
    const lo = blocks[0]?.type === 'hero' ? 1 : 0;
    const hi = blocks[blocks.length - 1]?.type === 'footer' ? blocks.length - 2 : blocks.length - 1;
    const to = Math.min(Math.max(at + by, lo), hi);
    if (to !== at) update(moveBlockTo(config, id, to));
    else if (config !== draftRef.current) update(config);
  };

  const addNewSection = async (type: string, at: number) => {
    if (drafting || !availabilityOf(draftRef.current, type, rows.length).ok) return;
    let content: Record<string, unknown> | null = null;
    if (availabilityOf(draftRef.current, type, 0).source === 'ai') {
      setDrafting(type);
      try {
        content = await aiService.draftSection(type);
      } catch (err) {
        // The section still comes, with its fields open for the owner.
        const status = (err as AxiosError)?.response?.status;
        toast.error(t(isAccountNotVerified(err) ? 'common.aiNotVerified' : isAiBusy(err) ? 'common.aiBusy' : status === 429 ? 'siteEditor.sections.aiBudget' : 'siteEditor.sections.aiFailed'));
      } finally {
        setDrafting(null);
      }
    }
    const { config } = blocksNow();
    const added = addSection(config, type, at, content);
    update(added.config);
    select(added.openPath
      ? { kind: 'text', path: added.openPath, section: added.id, sectionType: type }
      : { kind: 'section', path: null, section: added.id, sectionType: type, fields: sectionFieldsFromConfig(added.config, added.id, type) });
    bridge.scrollTo({ section: added.id, block: 'start' });
  };

  // Undo / redo from the keyboard, unless the owner is typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      if (e.shiftKey) draft.redo(); else draft.undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [draft]);

  useEffect(() => {
    if (!draft.dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draft.dirty]);
  // Leaving for another page of the dashboard asks first too (LT-267).
  useUnsavedChangesGuard(draft.dirty);

  /** Uploads of this session that none of `kept` uses any more go (best effort). */
  const dropUnusedUploads = async (...kept: WebConfig[]) => {
    const used = kept.map((k) => JSON.stringify(k)).join('\n');
    const unused = Array.from(uploads.current).filter((name) => !used.includes(name));
    uploads.current = new Set(Array.from(uploads.current).filter((name) => used.includes(name)));
    await Promise.all(unused.map((name) => deleteImage(name).catch(() => undefined)));
    forgetImages(unused);
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    // What this save sends. The owner may go on editing while it runs.
    const sent = draft.value;
    try {
      // Empty FAQ items, reviews and steps left by an added section stay behind (LT-252).
      const d = cleanForSave(sent);
      const before = baseRef.current;
      // Services first: the config's answer below brings them back populated.
      const changedServices = (d.appointmentTypes ?? []).filter((s) => {
        const was = (before.appointmentTypes ?? []).find((b) => b._id === s._id);
        return was && (was.name !== s.name || was.price !== s.price || (was.image ?? '') !== (s.image ?? ''));
      });
      await Promise.all(changedServices.map((s) => updateAppointmentType(s._id, { name: s.name, price: s.price, image: s.image })));

      // Only what the editor edits travels: the rest of the config is not ours to resend.
      // LT-556: the site's type too when Lighty changed it here at the owner's
      // request, the only place it changes now (Settings shows it).
      const typeChanged = isLeadsSite(d) !== isLeadsSite(before);
      const payload: Partial<WebConfig> & { _id: string } = {
        _id: saved._id,
        businessName: d.businessName,
        logoImageName: d.logoImageName,
        components: d.components,
        pallete: d.pallete,
        ...(d.design !== undefined ? { design: d.design } : {}),
        ...(d.blocks !== undefined ? { blocks: d.blocks } : {}),
        ...(typeChanged ? { conversion: isLeadsSite(d) ? 'lead' as const : 'book' as const } : {}),
      };
      const result = await dispatch(updateWebConfig(payload));
      if (updateWebConfig.rejected.match(result)) throw new Error(result.error?.message ?? 'Web config update refused');
      const stored = result.payload as WebConfig;

      // A photo gone from the gallery may still be the hero, the logo or a
      // service's picture: only what nothing saved uses any more is deleted
      // (LT-315). The draft rides along for the services' pictures.
      const removed = unreferencedImages(
        removedStoredImages(
          (before.components?.portfolio?.items ?? []).map((i) => i.url),
          (stored.components?.portfolio?.items ?? []).map((i) => i.url),
          globals.imagesUrl
        ),
        stored,
        d,
        draftRef.current
      );
      await Promise.all(removed.map((name) => deleteImage(name).catch(() => undefined)));
      forgetImages(removed);
      // Edits made while saving count as in use too (LT-315).
      await dropUnusedUploads(stored, draftRef.current);

      baseRef.current = stored;
      // Nothing changed meanwhile: start over from the stored config. Edits
      // made while saving stay, with their undo history, and still need a
      // save (LT-315 — the reset used to throw them away).
      if (draftRef.current === sent) {
        draft.reset(stored);
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 2000);
      } else {
        draft.rebase(stored);
      }
    } catch (err) {
      console.error('Site editor save failed:', err);
      toast.error(t('siteEditor.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const discard = async () => {
    setConfirmDiscard(false);
    setSelection(null);
    setAdding(null);
    draft.reset(baseRef.current);
    await dropUnusedUploads(baseRef.current);
  };

  const backToSection = () => {
    if (!selection?.section) return;
    select({
      kind: 'section',
      path: null,
      section: selection.section,
      sectionType: selection.sectionType,
      fields: sectionFieldsFromConfig(draft.value, selection.section, selection.sectionType),
    });
  };

  const openField = (field: SiteField) => {
    const next: SiteSelection = { kind: field.kind, path: field.path, section: selection?.section ?? null, sectionType: selection?.sectionType ?? null };
    select(next);
    bridge.scrollTo({ path: field.path, block: window.innerWidth < 768 ? 'start' : 'center' });
  };

  const panel = () => {
    if (adding) {
      return <AddSectionPanel config={draft.value} rows={rows} after={adding.after} drafting={drafting} onAdd={(type, at) => void addNewSection(type, at)} />;
    }
    if (!selection) {
      return (
        <>
          {/* In the phone's bar each of the two has its own icon (LT-509). */}
          {!inBar && (
            <Tabs value={siteTab} onValueChange={(key) => setSiteTab(key as 'sections' | 'design' | 'page')} className="mb-4">
              <TabsList className="grid grid-cols-2">
                {/* LT-545: the products' pages have no sections: their own design instead. */}
                {pageKind === 'home'
                  ? <TabsTrigger value="sections">{t('siteEditor.sections.tab')}</TabsTrigger>
                  : <TabsTrigger value="page">{t('siteEditor.pages.tab')}</TabsTrigger>}
                <TabsTrigger value="design">{t('siteEditor.pageSettings')}</TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          {siteTab === 'page' && pageKind === 'products' ? (
            <ProductsPagePanel config={draft.value} onUpdate={update} />
          ) : siteTab === 'page' && pageKind === 'product' ? (
            <ProductPagePanel config={draft.value} onUpdate={update} slug={productSlug} onPreview={(slug) => bridge.go(`/products/${encodeURIComponent(slug)}`)} />
          ) : siteTab === 'page' && pageKind === 'blog' ? (
            <BlogPagePanel config={draft.value} onUpdate={update} />
          ) : siteTab === 'page' && pageKind === 'post' ? (
            <PostPagePanel config={draft.value} onUpdate={update} />
          ) : siteTab === 'sections' ? (
            <SectionsPanel
              rows={rows}
              selectedId={null}
              onSelect={selectRow}
              onToggleHidden={toggleRow}
              onMove={moveRow}
              onAdd={() => setAdding({ after: null })}
            />
          ) : (
            <PagePanel config={draft.value} onUpdate={update} initialMessage={initialMessage} onInitialMessageSent={initialMessageSent} />
          )}
        </>
      );
    }
    if (selection.kind === 'section' && selection.section) {
      const section = selection.section;
      return (
        <SectionPanel
          config={draft.value}
          section={section}
          sectionType={selection.sectionType}
          fields={selection.fields ?? sectionFieldsFromConfig(draft.value, section, selection.sectionType)}
          onUpdate={update}
          onSelectField={openField}
          onMove={moveSelected}
          onAddBelow={() => setAdding({ after: section })}
          onAddPhoto={addPhoto}
        />
      );
    }
    const path = selection.path ?? '';
    if (selection.kind === 'image' || fieldInfo(path).kind === 'image') {
      const galleryItem = galleryItemPath(path);
      return (
        <ImagePanel
          path={path}
          value={String(getAt(draft.value, path) ?? '')}
          siteImages={isPairPicture(path) ? seenImages.filter(isOwnUpload) : seenImages}
          onChange={(name) => setField(path, name)}
          onUploaded={(name) => uploads.current.add(name)}
          onRemove={galleryItem ? () => { update((prev) => removeAt(prev, galleryItem)); setSelection(null); } : undefined}
          onAddPhoto={galleryItem ? addPhoto : undefined}
        />
      );
    }
    return (
      <TextPanel
        path={path}
        value={String(getAt(draft.value, path) ?? '')}
        onChange={(value) => setField(path, value)}
        onApplyAi={(values) => update((prev) => {
          let next = prev;
          for (const [p, v] of Object.entries(values)) next = setAt(next, p, v);
          return next;
        })}
      >
        {/* LT-758: the opening's title offers how it moves beside its words (the same list as the opening's panel). */}
        {path === 'components.hero.title' && selection.sectionType === 'hero' && (
          <TitleHeadlineChoices
            value={getAt(draft.value, 'design.headlineMotion') as string | undefined}
            heroLayout={heroLookOf(draft.value, selection.section)}
            onChange={(v) => setField('design.headlineMotion', v)}
          />
        )}
        {/* LT-693 (Erel): the opening's main button offers its design beside its words. The menu's button keeps its own look. */}
        {path === 'components.hero.cta' && selection.sectionType === 'hero' && (
          <ButtonStyleSelect
            id="site-editor-button-style"
            label={t('siteEditor.text.buttonDesign')}
            value={String(getAt(draft.value, 'design.buttonStyle') ?? '')}
            color={String(getAt(draft.value, 'pallete.colorPrimary') ?? '#7c3aed')}
            held={!paidDesigns}
            // LT-768: only the styles this opening draws (on a photo an outline or a bare word is the solid button).
            heroLayout={heroLookOf(draft.value, selection.section)}
            onChange={(v) => setField('design.buttonStyle', v || undefined)}
          />
        )}
      </TextPanel>
    );
  };

  const heading = adding
    ? t('siteEditor.sections.add')
    : !selection
      ? (siteTab === 'page' && pageKind !== 'home' ? t(`siteEditor.pages.${pageKind}`) : t('siteEditor.site'))
      : selection.kind === 'section'
        ? sectionLabel(selection.sectionType ?? selection.section, lang)
        : fieldLabel(t, selection.path ?? '');
  const Back = direction === 'rtl' ? ChevronRight : ChevronLeft;
  const sheetOpen = !!selection || pageOpen || !!adding;
  // Back: from the add list to where it opened, from a field to its section, from a section to the site's sections.
  const goBack = () => {
    if (adding) setAdding(null);
    else if (selection && selection.kind !== 'section' && selection.section) backToSection();
    else {
      setSelection(null);
      setSiteTab('sections');
      setPageOpen(true);
    }
  };
  const closePanel = () => {
    setSelection(null);
    setAdding(null);
    setPageOpen(false);
  };
  // Another panel opens at its top (on a phone the sheet kept the last one's
  // scroll), and unfolded: on a phone the sheet folds down to its header, to
  // see the page behind it (LT-252).
  const panelScrollRef = useRef<HTMLDivElement>(null);
  const [folded, setFolded] = useState(false);
  const panelKey = `${adding ? 'add' : ''}|${selection?.kind ?? ''}|${selection?.section ?? ''}|${selection?.path ?? ''}|${siteTab}`;
  useEffect(() => {
    if (panelScrollRef.current) panelScrollRef.current.scrollTop = 0;
    setFolded(false);
  }, [panelKey]);
  const iconButton = 'p-2 rounded-full text-gray-500 dark:text-slate-400 hover:text-primary hover:bg-violet-50 dark:hover:bg-violet-900/20 disabled:opacity-40 disabled:hover:bg-transparent';

  // LT-380: on a phone the tab bar itself is the editing menu: its row holds
  // the editor's tabs (and "More", for the other pages) and the panel opens
  // inside it, growing it upwards, as "More" does (LT-378). Desktop keeps the
  // panel beside the preview.
  const phoneBar = usePhoneBar();
  const isPhone = useIsPhone();
  const inBar = isPhone && !!phoneBar;
  const setBarEditing = phoneBar?.setEditing;
  const setBarMenuOpen = phoneBar?.setMenuOpen;
  useEffect(() => {
    if (!inBar || !setBarEditing) return;
    setBarEditing(true);
    return () => setBarEditing(false);
  }, [inBar, setBarEditing]);
  const openSite = (tab: 'sections' | 'design' | 'page') => {
    setBarMenuOpen?.(false);
    const showing = sheetOpen && !adding && (tab === 'sections' ? !!selection || siteTab === 'sections' : !selection && siteTab === tab);
    if (showing) {
      closePanel();
      return;
    }
    setSelection(null);
    setAdding(null);
    setSiteTab(tab);
    setPageOpen(true);
    setPanelHidden(false);
  };
  const toggleAdd = () => {
    setBarMenuOpen?.(false);
    // The lit tab again closes the panel, as the other tabs do.
    if (adding) {
      closePanel();
      return;
    }
    setSelection(null);
    setAdding({ after: null });
    setPanelHidden(false);
  };
  const designTab = { id: 'design', label: t('siteEditor.pageSettings'), Icon: Palette, tile: 'from-pink-400 to-fuchsia-500', active: sheetOpen && !adding && !selection && siteTab === 'design', onClick: () => openSite('design') };
  // LT-545: on the products' pages, the page's own design and the site's; there are no sections to add.
  const editTabs = pageKind === 'home' ? [
    { id: 'sections', label: t('siteEditor.sections.tab'), Icon: Layers, tile: 'from-violet-400 to-violet-600', active: sheetOpen && !adding && (!!selection || siteTab === 'sections'), onClick: () => openSite('sections') },
    designTab,
    { id: 'add', label: t('siteEditor.sections.add'), Icon: Plus, tile: 'from-emerald-400 to-green-500', active: !!adding, onClick: toggleAdd },
  ] : [
    { id: 'page', label: t('siteEditor.pages.tab'), Icon: LayoutGrid, tile: 'from-amber-400 to-orange-500', active: sheetOpen && !selection && siteTab === 'page', onClick: () => openSite('page') },
    designTab,
  ];

  // LT-545 (Erel: the site's own link, elegantly): the live page the preview shows, as saved.
  const livePage = publicSite ? `${publicSite}${framePath === '/' ? '' : framePath}` : null;
  const liveLabel = livePage ? livePage.replace(/^https:\/\//, '') : '';
  // LT-724: the address is there before the site answers (an email not yet verified, no phone):
  // the dot goes grey and says so; the link stays as it is.
  const siteLive = isSiteLive(auth.user);
  const liveHint = t(siteLive ? 'siteEditor.liveSiteHint' : 'siteEditor.notLiveYet');
  const liveDot = `h-1.5 w-1.5 rounded-full shrink-0 ${siteLive ? 'bg-emerald-500' : 'bg-gray-400 dark:bg-slate-500'}`;
  const pageCount = 1 + (hasPages ? 2 : 0) + (hasBlog ? 2 : 0);
  const pageSwitcher = (short: boolean) => (
    <Tabs value={pageKind} onValueChange={goPage}>
      <TabsList className={`grid ${pageCount === 5 ? 'grid-cols-5' : 'grid-cols-3'}`} aria-label={t('siteEditor.pages.label')}>
        <TabsTrigger value="home">{t(short ? 'siteEditor.pages.homeShort' : 'siteEditor.pages.home')}</TabsTrigger>
        {hasPages && <TabsTrigger value="products">{t(short ? 'siteEditor.pages.productsShort' : 'siteEditor.pages.products')}</TabsTrigger>}
        {hasPages && <TabsTrigger value="product">{t('siteEditor.pages.product')}</TabsTrigger>}
        {/* LT-610: the blog's page and a post's. */}
        {hasBlog && <TabsTrigger value="blog">{t('siteEditor.pages.blog')}</TabsTrigger>}
        {hasBlog && <TabsTrigger value="post">{t('siteEditor.pages.post')}</TabsTrigger>}
      </TabsList>
    </Tabs>
  );

  const panelHeader = (
    <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-gray-100 dark:border-slate-700/50 shrink-0">
      <div className="flex items-center gap-1 min-w-0">
        {(adding || selection) && (
          <button type="button" onClick={goBack} className={iconButton} title={t('siteEditor.back')} aria-label={t('siteEditor.back')}>
            <Back className="w-4 h-4" />
          </button>
        )}
        <div className="min-w-0">
          {selection && selection.kind !== 'section' && selection.sectionType && (
            <p className="text-[11px] text-gray-400 dark:text-slate-500 truncate">{sectionLabel(selection.sectionType, lang)}</p>
          )}
          <h2 className="font-semibold text-gray-800 dark:text-white truncate">{heading}</h2>
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          className={`${iconButton} md:hidden`}
          onClick={() => setFolded((f) => !f)}
          aria-expanded={!folded}
          title={t(folded ? 'siteEditor.unfold' : 'siteEditor.fold')}
          aria-label={t(folded ? 'siteEditor.unfold' : 'siteEditor.fold')}
        >
          {folded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {(selection || pageOpen || adding) && (
          <button type="button" className={iconButton} onClick={closePanel} title={t('siteEditor.close')} aria-label={t('siteEditor.close')}>
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
  const panelBody = (
    <div ref={panelScrollRef} className={`flex-1 min-h-0 overflow-y-auto p-4 ${folded ? 'hidden md:block' : ''}`}>
      {/* The products' pages have nothing to click and edit (LT-545): their panel says what they offer. */}
      {!selection && !adding && pageKind === 'home' && <p className="mb-4 text-xs text-gray-500 dark:text-slate-400">{t('siteEditor.hint')}</p>}
      {panel()}
    </div>
  );

  return (
    <div className="flex flex-col h-[calc(100%+2rem)] md:h-[calc(100%+3rem)] -m-4 md:-m-6 overflow-hidden bg-gradient-to-br from-violet-50 via-slate-50 to-indigo-50/70 dark:from-slate-950 dark:via-violet-950/10 dark:to-slate-950">
      {/* ── Top bar ── LT-586 (Erel): on a wide screen the page switcher has a middle column of its own, so
          nothing beside it (the live link that grows and shrinks with the page, the unsaved note, the save
          button's words) moves it. */}
      <header className={`h-14 md:h-16 flex items-center justify-between gap-2 px-3 md:px-6 shrink-0 ${hasPages || hasBlog ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_auto_minmax(max-content,1fr)] xl:gap-4' : ''}`} data-testid="editor-bar">
        <div className="flex items-center gap-2 min-w-0">
          <Palette className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            {/* On the narrowest phones the button's word wins the room (LT-549): the title stays for screen readers. */}
            <h1 className="font-semibold text-gray-800 dark:text-white text-[15px] truncate max-[359px]:sr-only">{t('siteEditor.title')}</h1>
            {/* Under the title where the bar is narrow; a pill beside it on a wide screen. */}
            {livePage && (
              <a href={livePage} target="_blank" rel="noopener noreferrer" title={liveHint} data-testid="live-site-link-short" data-live={siteLive} className="xl:hidden flex items-center gap-1 text-[11px] leading-tight text-gray-500 dark:text-slate-400 hover:text-primary transition-colors">
                <span className={liveDot} aria-hidden="true" />
                {!siteLive && <span className="sr-only">{liveHint}</span>}
                <span dir="ltr" className="truncate">{liveLabel}</span>
                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              </a>
            )}
          </div>
          {draft.dirty && <span className="hidden sm:inline whitespace-nowrap text-xs text-amber-600 dark:text-amber-400">• {t('siteEditor.unsaved')}</span>}
          {livePage && (
            <a
              href={livePage}
              target="_blank"
              rel="noopener noreferrer"
              title={liveHint}
              data-testid="live-site-link"
              data-live={siteLive}
              className="hidden xl:inline-flex items-center gap-2 min-w-0 max-w-[22rem] rounded-full border border-gray-200/80 dark:border-slate-700 bg-white/70 dark:bg-slate-800/70 px-3 py-1.5 text-xs text-gray-600 dark:text-slate-300 hover:text-primary hover:border-primary/40 transition-colors"
            >
              <span className={liveDot} aria-hidden="true" />
              {!siteLive && <span className="sr-only">{liveHint}</span>}
              <span dir="ltr" className="truncate">{liveLabel}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </a>
          )}
        </div>
        {/* In the bar where it has room (a wide screen); under it otherwise. */}
        {(hasPages || hasBlog) && <div className="hidden xl:block shrink-0" data-tour="editor-pages" data-testid="page-switcher">{pageSwitcher(false)}</div>}
        <div className="flex items-center gap-1 xl:justify-self-end">
          <div className="hidden md:flex items-center gap-1 me-2">
            {!inBar && (
              <button
                type="button"
                className={`${iconButton} ${panelHidden ? 'text-primary' : ''}`}
                onClick={() => setPanelHidden((h) => !h)}
                title={t(panelHidden ? 'siteEditor.showPanel' : 'siteEditor.hidePanel')}
                aria-label={t(panelHidden ? 'siteEditor.showPanel' : 'siteEditor.hidePanel')}
                aria-pressed={panelHidden}
                data-testid="panel-toggle"
              >
                {/* The panel is at the row's end: the right in LTR, the left in RTL. */}
                {direction === 'rtl'
                  ? (panelHidden ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />)
                  : (panelHidden ? <PanelRightOpen className="w-4 h-4" /> : <PanelRightClose className="w-4 h-4" />)}
              </button>
            )}
            <button type="button" className={`${iconButton} ${pickedDevice === 'desktop' ? 'text-primary' : ''}`} onClick={() => setDevice('desktop')} title={t('siteEditor.desktop')} aria-label={t('siteEditor.desktop')} aria-pressed={pickedDevice === 'desktop'}>
              <Monitor className="w-4 h-4" />
            </button>
            <button type="button" className={`${iconButton} ${pickedDevice === 'phone' ? 'text-primary' : ''}`} onClick={() => setDevice('phone')} title={t('siteEditor.phone')} aria-label={t('siteEditor.phone')} aria-pressed={pickedDevice === 'phone'}>
              <Smartphone className="w-4 h-4" />
            </button>
          </div>
          <button type="button" className={iconButton} onClick={draft.undo} disabled={!draft.canUndo} title={t('siteEditor.undo')} aria-label={t('siteEditor.undo')}>
            <Undo2 className="w-4 h-4" />
          </button>
          <button type="button" className={iconButton} onClick={draft.redo} disabled={!draft.canRedo} title={t('siteEditor.redo')} aria-label={t('siteEditor.redo')}>
            <Redo2 className="w-4 h-4" />
          </button>
          {/* On a phone with the tab bar, its "sections" tab opens the site (LT-380). */}
          {!inBar && (
            <button type="button" className={`${iconButton} md:hidden`} onClick={() => { setSelection(null); setAdding(null); setPageOpen((v) => !v); }} title={t('siteEditor.site')} aria-label={t('siteEditor.site')}>
              <Layers className="w-4 h-4" />
            </button>
          )}
          <button type="button" className={iconButton} onClick={() => setConfirmDiscard(true)} disabled={!draft.dirty || saving} title={t('siteEditor.discard')} aria-label={t('siteEditor.discard')}>
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-tour="editor-save"
            // The full name from a tablet up, one word on a phone (LT-549).
            aria-label={justSaved ? t('siteEditor.saved') : saving ? t('siteEditor.saving') : t('siteEditor.save')}
            onClick={() => void save()}
            disabled={!draft.dirty || saving}
            className={`ms-1 inline-flex items-center gap-2 whitespace-nowrap px-4 py-2 rounded-full text-sm font-medium disabled:opacity-50 ${justSaved ? pop('success') : pop()}`}
          >
            {justSaved ? <CheckCircle2 className="w-4 h-4" /> : saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {/* LT-549 (Erel): the button says it publishes, a phone too: its own short word, and the two states are short everywhere. */}
            {justSaved || saving ? (
              <span>{justSaved ? t('siteEditor.saved') : t('siteEditor.saving')}</span>
            ) : (<>
              <span className="hidden sm:inline">{t('siteEditor.save')}</span>
              <span className="sm:hidden">{t('siteEditor.saveShort')}</span>
            </>)}
          </button>
        </div>
      </header>

      {(hasPages || hasBlog) && <div className="xl:hidden px-3 pb-2 md:px-5 md:max-w-md" data-tour="editor-pages" data-testid="page-switcher-short">{pageSwitcher(true)}</div>}

      {/* ── Workspace ── */}
      <div className="flex-1 flex overflow-hidden md:px-5 md:pb-5 md:gap-4 relative">
        <section className="flex-1 flex flex-col overflow-hidden md:rounded-3xl md:border md:border-white/60 dark:md:border-slate-700/50 bg-white/50 dark:bg-slate-800/50">
          <div ref={workspaceRef} className="flex-1 relative overflow-hidden bg-gray-100 dark:bg-slate-900" data-testid="preview-workspace">
            {/* LT-324: the register's iPhone. One box around the iframe in both
                modes (a remount would reload the site): the phone restyles it
                and adds its marks; the glow, shadow and buttons sit behind it.
                LT-768: both scaled together to the room there is. */}
            {device === 'phone' && <PhoneSurround scale={phoneScale} style={switchFade(switchingDevice)} />}
            <div
              className="absolute overflow-hidden bg-white"
              data-testid="preview-box"
              style={{
                ...(device === 'phone' ? phoneBox(phoneScale) : { inset: 0 }),
                ...switchFade(switchingDevice),
              }}
            >
              <iframe
                ref={iframeRef}
                src={previewUrl}
                onLoad={bridge.onLoad}
                title={t('siteEditor.previewTitle')}
                className="absolute inset-0 w-full h-full border-0 block"
                // LT-768: the screen's corners on the frame itself too, the other half of WebKit's clip (phoneBox); a style only, never a remount.
                style={device === 'phone' ? { borderRadius: SCREEN_RADIUS } : undefined}
              />
            </div>
            {!bridge.ready && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/70 dark:bg-slate-900/70" role="status">
                <Loader2 className="w-5 h-5 animate-spin text-primary me-2" />
                <span className="text-sm text-gray-500 dark:text-slate-400">{t('siteEditor.loading')}</span>
              </div>
            )}
          </div>
        </section>

        {/* ── Panel: beside the preview from md up; on a phone inside the tab bar (LT-380), or a bottom sheet without one ── */}
        {!inBar && (
        <aside
          data-tour="editor-panel"
          className={`${sheetOpen ? 'flex' : 'hidden'} ${panelHidden ? 'md:hidden' : 'md:flex'} flex-col fixed md:static inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-auto z-40 max-h-[62vh] md:max-h-none md:w-[380px] shrink-0 rounded-t-3xl md:rounded-3xl bg-white dark:bg-slate-900 md:bg-white/80 md:dark:bg-slate-800/80 shadow-2xl md:shadow-lg border-t md:border border-gray-100 dark:border-slate-700/50 overflow-hidden`}
          aria-label={heading}
        >
          {panelHeader}
          {panelBody}
        </aside>
        )}
      </div>

      {inBar && phoneBar?.rowEl && createPortal(
        editTabs.map(({ id, label, Icon, tile, active, onClick }) => (
          <button
            key={id}
            type="button"
            onClick={onClick}
            aria-pressed={active}
            data-testid={`edit-tab-${id}`}
            className={cn(TAB_ITEM, active ? TAB_ACTIVE : TAB_IDLE)}
          >
            {navTile(id, Icon, 'group-aria-pressed/tab:ring-2 group-aria-pressed/tab:ring-violet-400/80', tile)}
            <span className="truncate max-w-full px-1">{label}</span>
          </button>
        )),
        phoneBar.rowEl
      )}
      {inBar && phoneBar?.panelEl && createPortal(
        <AnimatePresence initial={false}>
          {sheetOpen && (
            <motion.div
              key="editor-panel"
              role="region"
              aria-label={heading}
              data-testid="editor-panel"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ height: { type: 'spring', stiffness: 420, damping: 38 }, opacity: { duration: 0.15 } }}
              className="overflow-hidden"
            >
              <div className="flex flex-col" style={{ maxHeight: 'min(62vh, calc(100svh - env(safe-area-inset-top) - 10rem))' }}>
                {panelHeader}
                {panelBody}
              </div>
              {/* Where the bar's own row starts. */}
              <div className="mx-2 mb-1 border-t border-gray-100 dark:border-white/10" aria-hidden="true" />
            </motion.div>
          )}
        </AnimatePresence>,
        phoneBar.panelEl
      )}

      <ConfirmDialog
        open={confirmDiscard}
        title={t('siteEditor.discardTitle')}
        message={t('siteEditor.discardBody')}
        confirmLabel={t('siteEditor.discard')}
        cancelLabel={t('siteEditor.keepEditing')}
        danger
        onConfirm={() => void discard()}
        onClose={() => setConfirmDiscard(false)}
      />
    </div>
  );
};

export default SiteEditor;
