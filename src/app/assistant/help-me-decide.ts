import { SelectedOptionDto } from '../models/cart-item';
import { OptionDto, OptionGroupDto, ProductDto, ProductMetadata } from '../models/product';
import { SizeOption } from '../models/size-option';
import { PAPER_TIERS, PaperChoice, PaperPage, PaperText, PaperTier, paperBySlug, paperName, papersOfTier } from '../papers/papers';
import { FrameOptionsByValue, isFrameOutOfStock, isMatIncludedWithFrame, sizesInFrame } from '../shared/constants';
import { FitMode, FREE_MIN_SCALE, MAX_SCALE, MIN_SCALE, clampScale } from '../shared/design-geometry';
import { WHITE_BORDER_PRESETS, WhiteBorder, WhiteBorderPresetId } from '../shared/white-border';
import { EffectiveImagePixelsResolver } from '../utils/effective-image-pixels';

/**
 * "Help me decide": what the assistant is told about the print on the page, and what is done with the choices it
 * proposes. Nothing here touches the page: the sidebar hands in a snapshot of itself and gets back a plan, which it
 * carries out the way the customer's own clicks would. Loaded with the chat panel, never with the page.
 */

/** The assistant's key at Assistant.API; its definition is scripts/assistant/definitions/help-me-decide.json */
export const HELP_ME_DECIDE = 'help-me-decide';

/** The service takes at most 16 KB of context; a little under, so a long title never tips it over */
export const CONTEXT_MAX_BYTES = 15_500;

/** The frame option that stands for a print without a frame */
const NO_FRAME = 'Rolled-up';
/** In a paper proposal: our studio picks the paper within the tier */
const STUDIO_PICK = 'studio';
/** The custom size rules of the size picker (size-options.component.ts) */
const CUSTOM_MIN_SIDE = 10;
const CUSTOM_MAX_SHORT = 90;
const CUSTOM_MAX_RATIO = 3;
const FIT_MODES: readonly FitMode[] = ['contain', 'cover', 'free'];
/** How far the artwork may be moved off centre by a proposal, as a share of the print: it always stays in view */
const MAX_PAN = 0.5;
/** What professional upscaling costs, as the page says it (+€4) */
const ENHANCEMENT_PRICE_EUR = 4;

/**
 * `data.proposal` of an answer, as the definition's output schema gives it: every field may be missing or null,
 * which means "leave as it is".
 */
export interface DecideProposal {
  /** A frame's name from the context ('Rolled-up': no frame) */
  frame?: string | null;
  /** Width x height in cm, e.g. '40x60' */
  size?: string | null;
  paperTier?: 'poster' | 'cotton' | null;
  /** A paper's id from the context, or 'studio': the studio picks within the tier */
  paper?: string | null;
  /** With a passe-partout; only in a frame */
  mat?: boolean | null;
  whiteBorder?: WhiteBorderPresetId | null;
  fit?: FitMode | null;
  orientation?: 'portrait' | 'landscape' | null;
  /** Zoom, 1 = as the fit gives it */
  scale?: number | null;
  /** Off centre, as a share of the print's width / height: positive is right / down */
  panX?: number | null;
  panY?: number | null;
}

/** How the artwork sits on the print: Preview & Design's settings */
export interface DecidePlacing {
  fit: FitMode;
  /** The print is turned from the size as it is listed (the session's isLandscape) */
  landscape: boolean;
  scale: number;
  panX: number;
  panY: number;
}

/** The sidebar as it is at one moment: what is chosen, and what there is to choose from */
export interface DecideSnapshot {
  language: string;
  /** Preview & Design is open */
  editing: boolean;
  /** Your design: the customer's own photo, not a work from the catalogue */
  ownImage: boolean;
  product: ProductDto;
  /** The work's title in the visitor's language */
  title: string;
  /** The artwork on the print; empty on Your design until a photo is uploaded */
  imageUrl: string;
  /** What print quality is judged on: the upload, or the product's own image */
  metadata: ProductMetadata | null;
  /** The sizes this work comes in without a frame; a frame narrows them to the framed sizes */
  sizes: SizeOption[];
  /** The sizes under More sizes: without a frame only */
  moreSizes: SizeOption[];
  size: SizeOption | null;
  /** The chosen frame; null without one */
  frame: string | null;
  paper: PaperChoice;
  mat: boolean;
  whiteBorder: WhiteBorder;
  /** The placing now; null while there is no design (no artwork or no size yet) */
  placing: DecidePlacing | null;
  /** The fit a print opens in: another size, frame or mat starts the placing over from it */
  openFit: FitMode;
  /** The design is in a style, which brings its own margins: no white border */
  styled: boolean;
  /** Professional upscaling is offered on this product (Your design) */
  enhancementOffered: boolean;
  enhancementChosen: boolean;
  /** The price of what is chosen now; 0 until it is known */
  price: number;
  /** A design is saved in Preview & Design for the print as chosen now */
  designSaved: boolean;
}

/**
 * The part of a proposal that can be done on this page now, and that changes something. Each field that is set is
 * one change; the sidebar carries them out in its own order (frame, size, paper, mat, then the design).
 */
export interface DecidePlan {
  frame?: { groupIndex: number; optionId: number; value: string };
  size?: SizeOption;
  paper?: PaperChoice;
  mat?: boolean;
  whiteBorder?: WhiteBorderPresetId;
  fit?: FitMode;
  /** The session's isLandscape, to turn the print to */
  landscape?: boolean;
  scale?: number;
  pan?: { x: number; y: number };
  /** The placing these changes start from: the one on the page, or the opening view when the print itself changes */
  from: DecidePlacing | null;
}

/** What the panel needs of the purchase sidebar: to read it, and to have a plan carried out */
export interface DecideHost {
  decideSnapshot(): DecideSnapshot;
  /**
   * Makes the plan's changes the way the customer's own clicks would. Resolves once the page has them: false when
   * nothing could be done
   */
  applyDecision(plan: DecidePlan): Promise<boolean>;
}

/** One line of the proposal card: what it is, what it is now and what it would become */
export interface DecideRow {
  field: 'frame' | 'size' | 'paper' | 'mat' | 'whiteBorder' | 'fit' | 'orientation' | 'scale' | 'pan';
  label: string;
  from: string;
  to: string;
}

type Translate = (key: string, params?: Record<string, string | number>) => string;

const frameGroupIndex = (product: ProductDto) => (product.optionGroups ?? []).findIndex((group) => group.name.toLowerCase() === 'frame');
const paperGroupOf = (product: ProductDto): OptionGroupDto | undefined => (product.optionGroups ?? []).find((group) => group.name.toLowerCase().startsWith('paper'));
const isNoFrame = (value: string | null | undefined) => !value || value.toLowerCase() === NO_FRAME.toLowerCase();
const sizeName = (size: SizeOption) => `${size.val1}x${size.val2}`;
const sameSize = (a: SizeOption, b: SizeOption) => Math.min(a.val1, a.val2) === Math.min(b.val1, b.val2) && Math.max(a.val1, a.val2) === Math.max(b.val1, b.val2);
const round2 = (value: number) => Math.round(value * 100) / 100;
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
/** A proposal's word as it is compared: the model may write a listed value with another capital */
const word = (value: unknown) => (typeof value === 'string' ? value.trim().toLowerCase() : '');

/** The frames the page lists, the print without a frame among them; hidden ones are not there at all */
export function framesOf(product: ProductDto): OptionDto[] {
  const group = product.optionGroups?.[frameGroupIndex(product)];
  return (group?.options ?? []).filter((option) => !FrameOptionsByValue[option.value]?.hidden);
}

/** The sizes a print comes in: in a frame only the framed ones, as the sidebar's own list has it */
export function sizesWhen(sizes: SizeOption[], framed: boolean): SizeOption[] {
  return framed ? sizesInFrame(sizes) : sizes;
}

/** The paper tiers this product is sold in */
export function tiersOf(product: ProductDto): PaperTier[] {
  const group = paperGroupOf(product);
  return PAPER_TIERS.filter((tier) => group?.options.some((option) => option.value === tier.grade));
}

/** '40 x 60 cm', '60×40' or '40x60' as the two sides in whole cm, short side first; null for anything else */
function readSize(text: string): { short: number; long: number } | null {
  const match = /^\s*(\d{1,3})\s*(?:cm)?\s*[x×]\s*(\d{1,3})\s*(?:cm)?\s*$/i.exec(text);
  if (!match) return null;
  const [a, b] = [Number(match[1]), Number(match[2])];
  return { short: Math.min(a, b), long: Math.max(a, b) };
}

/** The size a proposal names, if the print can be had in it: a listed size, and without a frame also More sizes and a custom size */
function findSize(text: string, snapshot: DecideSnapshot, framed: boolean): SizeOption | null {
  const sides = readSize(text);
  if (!sides) return null;
  const wanted: SizeOption = { id: 'custom', name: `${sides.short}x${sides.long}`, val1: sides.short, val2: sides.long };
  const listed = sizesWhen(snapshot.sizes, framed).find((size) => sameSize(size, wanted));
  if (listed || framed) return listed ?? null;
  // More sizes and a size of the customer's own are chosen as a custom size, as the size picker does
  const more = snapshot.moreSizes.find((size) => sameSize(size, wanted));
  if (more) return { ...wanted, name: more.name, val1: more.val1, val2: more.val2 };
  const fits = sides.short >= CUSTOM_MIN_SIDE && sides.short <= CUSTOM_MAX_SHORT && sides.long <= sides.short * CUSTOM_MAX_RATIO;
  return fits ? wanted : null;
}

/** The print is turned when the artwork and the size are not the same way up: how the editor opens it */
function opensLandscape(metadata: ProductMetadata | null, size: SizeOption): boolean {
  if (!metadata) return false;
  const width = parseFloat(metadata.OriginalImageWidth) || 1;
  const height = parseFloat(metadata.OriginalImageHeight) || 1;
  return width > height !== size.val1 > size.val2;
}

const lowestScale = (fit: FitMode, styled: boolean) => (fit === 'free' ? FREE_MIN_SCALE : styled && fit === 'cover' ? 1 : MIN_SCALE);

/**
 * What of a proposal can be done here and now. Whatever cannot be chosen at this moment (a frame that is out of
 * stock, a size the frame does not come in, a mat without a frame) is left out without a word, and so is whatever
 * is already the way the proposal wants it: an empty plan means there is nothing to apply.
 */
export function resolveProposal(raw: unknown, snapshot: DecideSnapshot): DecidePlan {
  const proposal: DecideProposal = raw && typeof raw === 'object' ? (raw as DecideProposal) : {};
  const plan: DecidePlan = { from: snapshot.placing };

  // The frame first: it decides which sizes there are
  let frame = snapshot.frame;
  if (word(proposal.frame)) {
    const option = framesOf(snapshot.product).find((candidate) => candidate.value.toLowerCase() === word(proposal.frame));
    if (option && !isFrameOutOfStock(option.value)) {
      const value = isNoFrame(option.value) ? null : option.value;
      if (value !== frame) plan.frame = { groupIndex: frameGroupIndex(snapshot.product), optionId: option.id, value: option.value };
      frame = value;
    }
  }
  const framed = frame !== null;

  let size = snapshot.size;
  const wantedSize = typeof proposal.size === 'string' ? findSize(proposal.size, snapshot, framed) : null;
  if (wantedSize && (!size || !sameSize(wantedSize, size))) size = plan.size = wantedSize;
  // A frame does not come in every size: the print then takes the first size it does come in, as on the page
  const inFrame = sizesWhen(snapshot.sizes, true);
  if (plan.frame && framed && size && !inFrame.some((candidate) => sameSize(candidate, size!))) size = plan.size = inFrame[0];

  const paper = wantedPaper(proposal, snapshot);
  if (paper && (paper.tier !== snapshot.paper.tier || paper.paper !== snapshot.paper.paper)) plan.paper = paper;

  // A passe-partout lies in a frame only, and some frames never come without theirs
  const matNow = snapshot.frame !== null && snapshot.mat;
  let mat = framed && (isMatIncludedWithFrame(frame) || snapshot.mat);
  if (framed && !isMatIncludedWithFrame(frame) && typeof proposal.mat === 'boolean') {
    if (proposal.mat !== mat) plan.mat = proposal.mat;
    mat = proposal.mat;
  }

  // The design: only where there is one, and from the view the print opens in once the print itself changes
  if (!snapshot.placing || !size) return plan;
  const printChanges = !!plan.frame || !!plan.size || mat !== matNow;
  const from: DecidePlacing = printChanges ? { fit: snapshot.openFit, landscape: opensLandscape(snapshot.metadata, size), scale: mat ? 0.92 : 1, panX: 0, panY: 0 } : snapshot.placing;
  plan.from = from;

  const border = WHITE_BORDER_PRESETS.find((preset) => preset.id === word(proposal.whiteBorder))?.id;
  if (!snapshot.styled && border && border !== snapshot.whiteBorder.presetId) plan.whiteBorder = border;

  let fit = from.fit;
  const wantedFit = FIT_MODES.find((mode) => mode === word(proposal.fit));
  if (wantedFit && wantedFit !== fit) fit = plan.fit = wantedFit;

  // Which way up the print hangs; a square has no way up
  const way = word(proposal.orientation);
  if ((way === 'portrait' || way === 'landscape') && size.val1 !== size.val2) {
    const turned = (way === 'landscape') !== size.val1 > size.val2;
    if (turned !== from.landscape) plan.landscape = turned;
  }

  // Another fit centres the artwork at its own zoom, and turning the print centres it, as their buttons do
  const scaleFrom = plan.fit ? 1 : from.scale;
  const panFrom = plan.fit || plan.landscape !== undefined ? { x: 0, y: 0 } : { x: from.panX, y: from.panY };
  if (finite(proposal.scale)) {
    const scale = round2(Math.max(lowestScale(fit, snapshot.styled), clampScale(proposal.scale, fit)));
    if (Math.abs(scale - clampScale(scaleFrom, fit)) > 0.005) plan.scale = scale;
  }
  if (finite(proposal.panX) || finite(proposal.panY)) {
    const within = (value: unknown, otherwise: number) => (finite(value) ? round2(Math.max(-MAX_PAN, Math.min(MAX_PAN, value))) : otherwise);
    const pan = { x: within(proposal.panX, panFrom.x), y: within(proposal.panY, panFrom.y) };
    if (Math.abs(pan.x - panFrom.x) > 0.005 || Math.abs(pan.y - panFrom.y) > 0.005) plan.pan = pan;
  }
  return plan;
}

/** The paper a proposal asks for, if it is on the menu: a paper by its id (its tier comes with it), or a tier with the studio's pick */
function wantedPaper(proposal: DecideProposal, snapshot: DecideSnapshot): PaperChoice | null {
  const tiers = tiersOf(snapshot.product);
  const slug = word(proposal.paper);
  const paper = slug && slug !== STUDIO_PICK ? paperBySlug(slug) : undefined;
  if (paper) {
    const tier = tiers.find((candidate) => candidate.id === paper.price);
    return tier && papersOfTier(tier).includes(paper) ? { tier, paper } : null;
  }
  const tier = tiers.find((candidate) => candidate.id === word(proposal.paperTier)) ?? (slug === STUDIO_PICK ? snapshot.paper.tier : undefined);
  if (!tier || !tiers.includes(tier)) return null;
  // A tier on its own keeps the paper already chosen in it; another tier starts with the studio's pick
  if (slug !== STUDIO_PICK && tier === snapshot.paper.tier) return null;
  return { tier, paper: null };
}

/** True when a plan changes nothing: there is no card to show */
export function isEmptyPlan(plan: DecidePlan): boolean {
  return planFields(plan).length === 0;
}

/** The names of what a plan changes, for the outcome and the statistics */
export function planFields(plan: DecidePlan): DecideRow['field'][] {
  const fields: [DecideRow['field'], unknown][] = [
    ['frame', plan.frame],
    ['size', plan.size],
    ['paper', plan.paper],
    ['mat', plan.mat],
    ['whiteBorder', plan.whiteBorder],
    ['fit', plan.fit],
    ['orientation', plan.landscape],
    ['scale', plan.scale],
    ['pan', plan.pan],
  ];
  return fields.filter(([, value]) => value !== undefined).map(([field]) => field);
}

/** What a plan changes, in a few plain values: sent with the "applied" outcome */
export function planSummary(plan: DecidePlan): Record<string, string | number | boolean> {
  return {
    ...(plan.frame ? { frame: plan.frame.value } : {}),
    ...(plan.size ? { size: sizeName(plan.size) } : {}),
    ...(plan.paper ? { paperTier: plan.paper.tier.id, paper: plan.paper.paper?.slug ?? STUDIO_PICK } : {}),
    ...(plan.mat !== undefined ? { mat: plan.mat } : {}),
    ...(plan.whiteBorder ? { whiteBorder: plan.whiteBorder } : {}),
    ...(plan.fit ? { fit: plan.fit } : {}),
    ...(plan.landscape !== undefined ? { turned: plan.landscape } : {}),
    ...(plan.scale !== undefined ? { scale: plan.scale } : {}),
    ...(plan.pan ? { panX: plan.pan.x, panY: plan.pan.y } : {}),
  };
}

/** The card's lines: each change beside what is there now, in the words the page itself uses */
export function planRows(plan: DecidePlan, snapshot: DecideSnapshot, t: Translate): DecideRow[] {
  const rows: DecideRow[] = [];
  const frameLabel = (value: string | null) => t(`name.${isNoFrame(value) ? NO_FRAME : value}`);
  const paperLabel = (choice: PaperChoice) => (choice.paper ? paperName(choice.paper) : t(`papers.tier.${choice.tier.id}.studio`));
  const sizeLabel = (size: SizeOption | null) => (size ? `${size.val1} × ${size.val2} cm` : '');
  const matLabel = (mat: boolean) => t(mat ? 'mat.with' : 'mat.without');
  const size = plan.size ?? snapshot.size;
  const way = (landscape: boolean) => t(size && landscape !== size.val1 > size.val2 ? 'assistant.decide.landscape' : 'assistant.decide.portrait');
  const percent = (scale: number) => `${Math.round(scale * 100)}%`;
  const place = (x: number, y: number) => {
    const parts = [x ? `${x > 0 ? '→' : '←'} ${Math.round(Math.abs(x) * 100)}%` : '', y ? `${y > 0 ? '↓' : '↑'} ${Math.round(Math.abs(y) * 100)}%` : ''].filter(Boolean);
    return parts.length ? parts.join(' · ') : t('assistant.decide.centred');
  };
  const from = plan.from;

  if (plan.frame) rows.push({ field: 'frame', label: t('product.frame'), from: frameLabel(snapshot.frame), to: frameLabel(plan.frame.value) });
  if (plan.size) rows.push({ field: 'size', label: t('product.size'), from: sizeLabel(snapshot.size), to: sizeLabel(plan.size) });
  if (plan.paper) rows.push({ field: 'paper', label: t('product.paper'), from: paperLabel(snapshot.paper), to: paperLabel(plan.paper) });
  if (plan.mat !== undefined) rows.push({ field: 'mat', label: t('design.matArea'), from: matLabel(!plan.mat), to: matLabel(plan.mat) });
  if (plan.whiteBorder) {
    const now = snapshot.whiteBorder.presetId;
    rows.push({ field: 'whiteBorder', label: t('design.whiteBorder'), from: t(`design.border.${now ?? 'custom'}`), to: t(`design.border.${plan.whiteBorder}`) });
  }
  if (!from) return rows;
  if (plan.fit) rows.push({ field: 'fit', label: t('assistant.decide.fit'), from: t(`design.${from.fit}`), to: t(`design.${plan.fit}`) });
  if (plan.landscape !== undefined) rows.push({ field: 'orientation', label: t('assistant.decide.orientation'), from: way(from.landscape), to: way(plan.landscape) });
  if (plan.scale !== undefined) rows.push({ field: 'scale', label: t('design.zoom'), from: percent(plan.fit ? 1 : from.scale), to: percent(plan.scale) });
  const recentred = !!plan.fit || plan.landscape !== undefined;
  if (plan.pan) rows.push({ field: 'pan', label: t('assistant.decide.position'), from: recentred ? place(0, 0) : place(from.panX, from.panY), to: place(plan.pan.x, plan.pan.y) });
  return rows;
}

// ---------------------------------------------------------------------------------------------------------------
// Prices

/** One priced combination: a size on both paper tiers, without a frame or in one */
export interface DecidePriceRow {
  size: string;
  /** Missing: without a frame */
  frame?: string;
  mat?: boolean;
  poster?: number;
  cotton?: number;
}

/** A combination to price, and the row its price lands in */
export interface DecidePriceAsk {
  row: DecidePriceRow;
  tier: PaperTier['id'];
  item: { productId: string; selectedOptions: SelectedOptionDto[] };
}

/**
 * Everything the assistant may quote a price for: the usual sizes and More sizes without a frame, and every frame
 * that can be ordered now in its sizes, with and without a passe-partout. Priced the way the page prices a choice
 * (paper, frame, mat, size), our studio picking the paper: every paper of a tier costs the same.
 */
export function priceAsks(snapshot: DecideSnapshot): DecidePriceAsk[] {
  const { product } = snapshot;
  const group = (name: string) => (product.optionGroups ?? []).find((candidate) => candidate.name.toLowerCase().startsWith(name));
  const paper = paperGroupOf(product);
  const sizeOption = group('size')?.options[0];
  const matOption = group('including mat')?.options[0];
  const frames = framesOf(product);
  const noFrame = frames.find((frame) => isNoFrame(frame.value));
  if (!paper || !sizeOption) return [];

  const asks: DecidePriceAsk[] = [];
  const add = (size: SizeOption, frame: OptionDto, mat: boolean) => {
    const framed = !isNoFrame(frame.value);
    const row: DecidePriceRow = { size: sizeName(size), ...(framed ? { frame: frame.value, mat } : {}) };
    const specs = { spec1: size.val1.toString(), spec2: size.val2.toString() };
    for (const tier of tiersOf(product)) {
      const option = paper.options.find((candidate) => candidate.value === tier.grade)!;
      const selectedOptions = [
        { optionId: option.id, optionName: tier.studioChoiceName, ...specs, spec3: tier.studioChoiceName },
        { optionId: frame.id, optionName: frame.value, ...specs },
        ...(mat && matOption ? [{ optionId: matOption.id, optionName: 'Include Mat', spec1: 'true' }] : []),
        { optionId: sizeOption.id, optionName: size.name, ...specs },
      ] as SelectedOptionDto[];
      asks.push({ row, tier: tier.id, item: { productId: product.id.toString(), selectedOptions } });
    }
  };

  if (noFrame) for (const size of [...snapshot.sizes, ...snapshot.moreSizes.filter((more) => !snapshot.sizes.some((size) => sameSize(size, more)))]) add(size, noFrame, false);
  for (const frame of frames) {
    if (isNoFrame(frame.value) || isFrameOutOfStock(frame.value)) continue;
    for (const size of sizesWhen(snapshot.sizes, true)) {
      if (!isMatIncludedWithFrame(frame.value)) add(size, frame, false);
      if (matOption) add(size, frame, true);
    }
  }
  return asks;
}

/** The asks with their answers (in the same order; null: no price) as the rows of the price table */
export function priceRows(asks: DecidePriceAsk[], prices: (number | null)[]): DecidePriceRow[] {
  const rows: DecidePriceRow[] = [];
  asks.forEach((ask, index) => {
    const price = prices[index];
    if (price == null) return;
    ask.row[ask.tier] = price;
    if (!rows.includes(ask.row)) rows.push(ask.row);
  });
  return rows;
}

// ---------------------------------------------------------------------------------------------------------------
// Context

/** A paper's texts in the visitor's language (paper-text.ts) */
export type PaperTextOf = (paper: PaperPage, language: string) => PaperText;

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const bytesOf = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;

/**
 * What the assistant is told with every message: what is chosen now, everything that can be chosen in the words
 * the page uses, how sharp the image prints at each size, and the prices. Written for a model to read: keys are
 * plain English, values are the ids a proposal answers with. Kept under the service's 16 KB. `photoAttached`: the
 * customer's photo goes along with this very message.
 */
export function buildDecideContext(snapshot: DecideSnapshot, prices: DecidePriceRow[], t: Translate, paperTextOf: PaperTextOf, photoAttached = false): Record<string, unknown> {
  const { product, size, placing } = snapshot;
  const pixels = snapshot.imageUrl ? EffectiveImagePixelsResolver.resolve(snapshot.metadata) : null;
  const known = pixels && pixels.mode !== 'unknown' ? pixels : null;
  const ppi = (candidate: SizeOption | null) => (known ? EffectiveImagePixelsResolver.printPpi(known, candidate) : null);
  const enhancedPpi = (candidate: SizeOption | null) => (known && snapshot.ownImage ? EffectiveImagePixelsResolver.printPpi(EffectiveImagePixelsResolver.enhance(known), candidate) : null);
  const inFrame = sizesWhen(snapshot.sizes, true);
  const frames = framesOf(product);
  const canFrame = frames.some((frame) => !isNoFrame(frame.value) && !isFrameOutOfStock(frame.value));
  const artist = product.attributeDetails?.find((attribute) => attribute.group === 'Artist')?.name ?? '';
  const orientationOf = (landscape: boolean) => (!size || size.val1 === size.val2 ? 'square' : landscape !== size.val1 > size.val2 ? 'landscape' : 'portrait');
  const sizeRow = (candidate: SizeOption) => ({
    size: sizeName(candidate),
    ...(candidate.id === 'original' ? { note: 'the size of the original artwork' } : {}),
    ...(ppi(candidate) !== null ? { ppi: ppi(candidate) } : {}),
    ...(enhancedPpi(candidate) !== null ? { ppiWithUpscaling: enhancedPpi(candidate) } : {}),
  });

  const context: Record<string, unknown> = {
    language: snapshot.language,
    where: snapshot.editing ? 'in Preview & Design (the editor is open)' : 'on the product page',
    product: snapshot.ownImage
      ? // Said only of a picture that really goes along with this message: it is sent once in a conversation, and not at all where the browser cannot make the small copy
        { kind: 'own photo (Your design)', photoUploaded: !!snapshot.imageUrl, ...(snapshot.imageUrl && photoAttached ? { note: 'the photo is attached to this message' } : {}) }
      : {
          kind: 'catalogue artwork',
          title: snapshot.title,
          ...(artist && !/^unknown/i.test(artist) ? { artist } : {}),
          ...(product.metadata?.Date?.trim() ? { year: product.metadata.Date.trim() } : {}),
          ...(product.metadata?.Dimensions?.trim() && product.metadata.Dimensions.trim().toLowerCase() !== 'null' ? { originalSize: product.metadata.Dimensions.trim().slice(0, 80) } : {}),
        },
    current: {
      size: size ? sizeName(size) : null,
      frame: snapshot.frame ?? NO_FRAME,
      paperTier: snapshot.paper.tier.id,
      paper: snapshot.paper.paper?.slug ?? STUDIO_PICK,
      mat: snapshot.frame !== null && snapshot.mat,
      whiteBorder: snapshot.whiteBorder.presetId ?? `custom (${snapshot.whiteBorder.xCm} cm sides, ${snapshot.whiteBorder.yCm} cm top and bottom)`,
      ...(placing ? { fit: placing.fit, orientation: orientationOf(placing.landscape), scale: round2(placing.scale), panX: round2(placing.panX), panY: round2(placing.panY) } : {}),
      ...(snapshot.styled ? { designStyle: 'a design style is on: it has its own margins, so no white border' } : {}),
      ...(ppi(size) !== null ? { ppi: ppi(size) } : {}),
      ...(snapshot.enhancementOffered ? { upscaling: snapshot.enhancementChosen } : {}),
      ...(snapshot.price > 0 ? { priceEur: snapshot.price } : {}),
      designSaved: snapshot.designSaved,
    },
    options: {
      sizes: snapshot.sizes.map((candidate) => ({ ...sizeRow(candidate), inFrame: canFrame && inFrame.includes(candidate) })),
      moreSizes: { note: 'without a frame only', sizes: snapshot.moreSizes.filter((more) => !snapshot.sizes.some((candidate) => sameSize(candidate, more))).map(sizeRow) },
      customSize: `without a frame only: whole centimetres, each side at least ${CUSTOM_MIN_SIDE}, the short side at most ${CUSTOM_MAX_SHORT}, the long side at most ${CUSTOM_MAX_RATIO} times the short side; its price shows on the page once chosen`,
      frames: frames.map((frame) => ({
        frame: frame.value,
        label: t(`name.${frame.value}`),
        ...(isNoFrame(frame.value) ? { note: 'no frame: the print on its own' } : {}),
        ...(isFrameOutOfStock(frame.value) ? { outOfStock: true } : {}),
        ...(isMatIncludedWithFrame(frame.value) ? { note: 'always comes with its passe-partout' } : {}),
      })),
      framedSizes: canFrame ? inFrame.map(sizeName) : [],
      mat: canFrame ? 'a white passe-partout (mat) around the print; in a frame only' : 'in a frame only; no frame can be ordered now',
      paperTiers: tiersOf(product).map((tier) => ({
        paperTier: tier.id,
        name: t(`papers.tier.${tier.id}.name`),
        quality: t(`papers.tier.${tier.id}.grade`),
        print: t(`papers.tier.${tier.id}.print`),
      })),
      papers: [
        { paper: STUDIO_PICK, name: 'the studio picks the paper that suits the image, within the chosen paperTier; same price' },
        ...tiersOf(product).flatMap((tier) =>
          papersOfTier(tier).map((paper) => {
            const text = paperTextOf(paper, snapshot.language);
            return {
              paper: paper.slug,
              name: paperName(paper),
              paperTier: tier.id,
              weight: `${paper.weightGsm} g/m²`,
              kind: text.kind,
              surface: text.surface,
              idealFor: text.idealFor,
              about: plain(text.lead),
              lessSuitedWhen: plain(text.lessFor),
            };
          }),
        ),
      ],
      ...(placing
        ? {
            design: {
              note: snapshot.editing ? 'set in Preview & Design, which is open' : 'set in Preview & Design; applying one of these opens it, and the customer saves the design there',
              whiteBorder: snapshot.styled
                ? []
                : WHITE_BORDER_PRESETS.map((preset) => ({
                    whiteBorder: preset.id,
                    label: t(`design.border.${preset.id}`),
                    ...(preset.ratio ? { width: `${Math.round(preset.ratio * 100)}% of the short side` } : {}),
                  })),
              whiteBorderNote: 'blank paper around the image, inside the print size: the image gets smaller, the print does not',
              fit: [
                { fit: 'contain', label: t('design.contain'), meaning: 'the whole image shows; paper stays blank where the shapes differ' },
                { fit: 'cover', label: t('design.cover'), meaning: 'the image fills the print; what falls outside the edges is still there and can be dragged into view' },
                { fit: 'free', label: t('design.free'), meaning: 'the image can be placed and sized freely' },
              ],
              fitNote: 'fit modes only place the image on the print; the artwork itself is never cropped',
              orientation: !size || size.val1 === size.val2 ? [] : ['portrait', 'landscape'],
              scale: { min: lowestScale(placing.fit, snapshot.styled), max: MAX_SCALE, note: '1 is the image as the fit places it' },
              pan: { min: -MAX_PAN, max: MAX_PAN, note: 'share of the print width (panX, positive is right) and height (panY, positive is down); 0 is centred' },
            },
          }
        : {}),
    },
    ...(known
      ? {
          image: { widthPx: known.widthPx, heightPx: known.heightPx, ...(known.mode === 'exact' ? {} : { note: 'the pixels the print is made from, as the studio prepares the file' }) },
          sharpness: 'ppi is pixels per inch at that print size: 300 or more is excellent, 200 or more very good, 150 to 199 may look a little soft up close, under 150 looks soft or pixelated',
        }
      : {}),
    ...(snapshot.enhancementOffered
      ? {
          upscaling: {
            name: t('enhancement.include'),
            priceEur: ENHANCEMENT_PRICE_EUR,
            what: 'the studio upscales and sharpens the photo before printing; the customer switches it on themselves on the page',
            chosen: snapshot.enhancementChosen,
          },
        }
      : {}),
    prices: {
      currency: 'EUR',
      note: 'per print, VAT included; poster and cotton are the two paperTiers and every paper within a tier costs the same. A combination that is not listed has no price here',
      rows: prices,
    },
  };

  return trimToFit(context);
}

/** The service refuses a context over 16 KB: the least needed parts go first, in order, until it fits */
function trimToFit(context: Record<string, unknown>): Record<string, unknown> {
  if (bytesOf(context) <= CONTEXT_MAX_BYTES) return context;
  const options = context['options'] as { papers: Record<string, unknown>[]; moreSizes: { sizes: Record<string, unknown>[] } };
  const prices = context['prices'] as { rows: DecidePriceRow[] };
  const listed = new Set((context['options'] as { sizes: { size: string }[] }).sizes.map((size) => size.size));
  const cuts: (() => void)[] = [
    () => options.papers.forEach((paper) => delete paper['lessSuitedWhen']),
    () => (prices.rows = prices.rows.filter((row) => row.frame || listed.has(row.size))),
    () => options.papers.forEach((paper) => delete paper['about']),
    () => (options.moreSizes.sizes = []),
    () => (prices.rows = prices.rows.filter((row) => !row.frame)),
  ];
  for (const cut of cuts) {
    cut();
    if (bytesOf(context) <= CONTEXT_MAX_BYTES) break;
  }
  return context;
}
