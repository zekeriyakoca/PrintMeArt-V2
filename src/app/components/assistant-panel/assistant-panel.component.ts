import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, model, signal, TemplateRef, untracked, viewChild } from '@angular/core';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { AssistantMemoryService } from '../../services/assistant/assistant-memory.service';
import { AssistantError, AssistantFailure, AssistantImage, AssistantService } from '../../services/assistant/assistant.service';
import { ScrollLockService } from '../../services/scroll-lock/scroll-lock.service';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { TranslationService } from '../../services/i18n/translation.service';
import { IconComponent } from '../shared/icon/icon.component';

/** One line of the conversation */
export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** What the assistant answered besides its text; the page's own template draws it (a proposal, a list of works) */
  data: Record<string, unknown> | null;
}

/** What the page's template for `data` is given: `let-data`, `let-message="message"`, `let-conversationId="conversationId"` */
export interface AssistantDataContext {
  $implicit: Record<string, unknown>;
  message: AssistantMessage;
  conversationId: string | null;
}

/**
 * Gives the page's state as it is at the moment a message is sent; at most 16 KB as JSON. It is told whether a
 * picture goes along with this very message, so it never says of one that is not there
 */
export type AssistantContextProvider = (sent: { withImage: boolean }) => unknown | Promise<unknown>;
/** Gives the picture the assistant may look at, or null while there is none; asked with each message until one has gone along */
export type AssistantImageProvider = () => Promise<AssistantImage | null>;

/** From this many messages left, the panel says how many there are */
const REMAINING_HINT_FROM = 3;
/** From here up the panel is a card in a corner and the page stays in use; below, it is a full-screen sheet (Tailwind's sm) */
const CARD_MIN_WIDTH_PX = 640;
/** The box grows with what is typed, up to this height */
const FIELD_MAX_HEIGHT_PX = 128;

/** Room left above an answer scrolled to the top of the list */
const ANSWER_GAP_PX = 12;

let instances = 0;

/**
 * The chat panel of an AI assistant: a card in the bottom right corner on desktop, a full-screen sheet on phones. It knows nothing
 * of prints: the page gives it the assistant's key, a title, a function that describes the page as it is now, and a
 * template for what the assistant answers besides text. The answer is not streamed, so a turn shows "thinking" until
 * it is there.
 *
 * It stays on the page once made (closed, it is off screen), so a conversation is still there when it is opened again.
 * Fetched only when first opened: use it inside `@defer`.
 */
@Component({
  selector: 'app-assistant-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, IconComponent, NgTemplateOutlet],
  templateUrl: './assistant-panel.component.html',
  // A key typed in the panel is the panel's alone: the editor underneath has shortcuts on plain letters (R, C, 0)
  host: { '(keydown)': '$event.stopPropagation()' },
})
export class AssistantPanelComponent {
  /** Which assistant answers, e.g. 'help-me-decide' */
  readonly assistantKey = input.required<string>();
  readonly title = input.required<string>();
  readonly contextProvider = input.required<AssistantContextProvider>();
  readonly imageProvider = input<AssistantImageProvider | null>(null);
  /** Draws a message's `data` under its text; without one, only the text shows */
  readonly dataTemplate = input<TemplateRef<AssistantDataContext> | null>(null);
  /** The assistant's opening line, shown before anything is sent; it is the panel's own and never sent */
  readonly greeting = input('');
  /** Where on the page it was opened from, for the statistics */
  readonly source = input('');
  /**
   * Words the page puts in the box as the panel opens (what was searched for): a draft only, nothing is sent until
   * the visitor sends it
   */
  readonly seed = input('');
  /**
   * What the conversation is about, where the page has such a thing (the product's id). When it becomes another, the
   * conversation starts over: what was said about one artwork is not carried to the next
   */
  readonly topic = input<string | number | null>(null);
  /** A few questions to start from, shown under the greeting until the first message; a tap sends one */
  readonly suggestions = input<string[]>([]);
  /**
   * Keep the conversation when the page the panel lives on is left and come back to (the list of prints). Not for a
   * panel with a topic: that one belongs to its page
   */
  readonly remember = input(false);
  /** The service's limit on one message */
  readonly maxMessageChars = input(500);
  readonly open = model(false);

  private readonly assistant = inject(AssistantService);
  private readonly memory = inject(AssistantMemoryService);
  private readonly analytics = inject(AnalyticsService);
  private readonly i18n = inject(TranslationService);
  private readonly document = inject(DOCUMENT);
  private readonly scrollLock = inject(ScrollLockService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly closeButton = viewChild.required<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly field = viewChild.required<ElementRef<HTMLTextAreaElement>>('field');

  /** Names the dialog; a page can hold more than one panel */
  readonly titleId = `assistant-panel-title-${instances++}`;

  readonly messages = signal<AssistantMessage[]>([]);
  readonly draft = signal('');
  /** A message is on its way and its answer is not there yet */
  readonly pending = signal(false);
  /** Why the last message got no answer; said in the panel, in friendly words */
  readonly notice = signal<AssistantFailure | null>(null);
  readonly conversationId = signal<string | null>(null);
  /** Messages left in this conversation, once the service has said so */
  private readonly remaining = signal<number | null>(null);
  /** The service takes one picture per conversation: once it has gone along, no other is sent */
  private imageSent = false;
  /** The draft the page last put in the box, so opening again does not put it back over what the visitor typed since */
  private seeded = '';
  private sequence = 0;
  /** Counted up when the conversation starts over */
  private conversation = 0;
  /** The topic the conversation so far is about */
  private lastTopic: string | number | null = null;

  /** This conversation takes no more messages: a new one can be started */
  readonly conversationFull = computed(() => this.notice() === 'conversation_limit' || this.remaining() === 0);
  /** No more messages today */
  readonly dayFull = computed(() => this.notice() === 'daily_limit');
  readonly canType = computed(() => !this.conversationFull() && !this.dayFull());
  readonly canSend = computed(() => this.canType() && !this.pending() && this.draft().trim().length > 0);
  /** Said only near the end, so a conversation does not stop without warning */
  readonly remainingHint = computed(() => {
    const left = this.remaining();
    return left !== null && left > 0 && left <= REMAINING_HINT_FROM ? left : null;
  });
  /** The line under the conversation when something stands in the way; a full conversation has its own */
  readonly noticeKey = computed(() => {
    if (this.conversationFull()) return 'assistant.conversationFull';
    const notice = this.notice();
    return notice ? `assistant.notice.${notice}` : null;
  });

  /** On the page and moved to <body>: from here the panel can slide in */
  private readonly mounted = signal(false);
  readonly shown = computed(() => this.open() && this.mounted());
  /** On a phone the panel is the whole screen and the page behind it is out of reach; as a card it is not */
  readonly modal = signal(false);
  /** Phones: the part of the screen the keyboard leaves free, so the input stays in view above it */
  readonly viewport = signal<{ height: number; top: number } | null>(null);
  /** What had the focus when the panel opened: it gets the focus back */
  private opener: HTMLElement | null = null;

  constructor() {
    afterNextRender(() => {
      // At body level, above the header, the cookie banner and Preview & Design: the sidebar sits in its own stacking context
      this.document.body.appendChild(this.host);
      // Capturing, so Escape is taken here before the editor underneath (which listens on the document) hears of it
      this.document.addEventListener('keydown', this.onKeyDown, true);
      requestAnimationFrame(() => this.mounted.set(true));
    });

    effect(() => {
      const shown = this.shown();
      untracked(() => (shown ? this.onShown() : this.onHidden()));
    });

    // Another artwork: a new conversation. A page without a topic (null) leaves the conversation as it is
    effect(() => {
      const topic = this.topic();
      untracked(() => {
        if (topic === null) return;
        if (this.lastTopic !== null && topic !== this.lastTopic) this.reset();
        this.lastTopic = topic;
      });
    });

    // What was said before the page was left is there again
    let recalled = false;
    effect(() => {
      const key = this.assistantKey();
      const remember = this.remember();
      untracked(() => {
        if (recalled || !remember) return;
        recalled = true;
        const kept = this.memory.recall<AssistantMessage>(key);
        if (!kept) return;
        this.messages.set(kept.messages);
        this.conversationId.set(kept.conversationId);
        this.remaining.set(kept.remaining);
        this.imageSent = kept.imageSent;
        this.sequence = kept.messages.length;
      });
    });
    effect(() => {
      const conversation = { messages: this.messages(), conversationId: this.conversationId(), remaining: this.remaining(), imageSent: this.imageSent };
      if (this.remember() && !this.pending()) untracked(() => this.memory.keep(this.assistantKey(), conversation));
    });

    // The box is as high as what is typed in it
    effect(() => {
      this.draft();
      if (this.mounted()) requestAnimationFrame(() => this.fitField());
    });

    // The newest line stays in view
    effect(() => {
      this.messages();
      this.pending();
      this.noticeKey();
      this.viewport();
      if (this.shown()) requestAnimationFrame(() => this.scrollToEnd());
    });

    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('keydown', this.onKeyDown, true);
      this.onHidden();
      this.host.remove();
    });
  }

  close() {
    this.open.set(false);
  }

  /** Enter sends; Shift+Enter starts a new line */
  onEnter(event: Event) {
    if ((event as KeyboardEvent).shiftKey) return;
    event.preventDefault();
    this.send();
  }

  async send(event?: Event) {
    event?.preventDefault();
    if (!this.canSend()) return;
    const text = this.draft().trim().slice(0, this.maxMessageChars());
    const mine: AssistantMessage = { id: `mine-${++this.sequence}`, role: 'user', text, data: null };
    const first = this.conversationId() === null;
    this.notice.set(null);
    this.draft.set('');
    this.messages.update((messages) => [...messages, mine]);
    this.pending.set(true);
    const conversation = this.conversation;

    try {
      // The page as it is now, and its picture with the first message that has one: a photo uploaded while the
      // conversation runs still goes along, once
      const takeImage = this.imageSent ? null : this.imageProvider();
      const image = takeImage ? await takeImage().catch(() => null) : null;
      const context = await this.contextProvider()({ withImage: !!image });
      this.analytics.trackAssistantMessageSent(this.assistantKey(), { source: this.source(), first, with_image: !!image });
      const reply = await this.assistant.chat({
        conversationId: this.conversationId(),
        assistantKey: this.assistantKey(),
        language: this.i18n.language,
        page: this.document.location.pathname,
        message: text,
        context,
        ...(image ? { image } : {}),
      });
      // The conversation was started over while this answer was on its way
      if (conversation !== this.conversation) return;
      if (image) this.imageSent = true;
      this.conversationId.set(reply.conversationId);
      this.remaining.set(reply.remainingMessages);
      this.messages.update((messages) => [...messages, { id: reply.messageId, role: 'assistant', text: reply.reply, data: reply.data ?? null }]);
    } catch (error) {
      if (conversation !== this.conversation) return;
      // Nothing is lost: the message goes back into the box, to be sent again
      this.messages.update((messages) => messages.filter((message) => message !== mine));
      this.draft.set(text);
      this.notice.set(error instanceof AssistantError ? error.code : 'failed');
    } finally {
      if (conversation === this.conversation) this.pending.set(false);
    }
  }

  /** One of the questions under the greeting: sent as it stands */
  ask(question: string) {
    if (this.pending() || !this.canType()) return;
    this.draft.set(question);
    this.send();
  }

  /** A full conversation is left behind; the next message starts a new one */
  startOver() {
    this.reset();
    this.focusField();
  }

  /** Nothing of the conversation is left; an answer still on its way belongs to it and is dropped */
  private reset() {
    this.conversation++;
    this.messages.set([]);
    this.conversationId.set(null);
    this.remaining.set(null);
    this.imageSent = false;
    this.notice.set(null);
    this.pending.set(false);
  }

  private onShown() {
    this.opener = this.document.activeElement instanceof HTMLElement ? this.document.activeElement : null;
    this.analytics.trackAssistantOpened(this.assistantKey(), { source: this.source() });
    const seed = this.seed().trim().slice(0, this.maxMessageChars());
    // Over an empty box, or over the last draft the page put there untouched; never over the visitor's own words
    if (seed && seed !== this.seeded && (!this.draft().trim() || this.draft() === this.seeded)) {
      this.draft.set(seed);
      this.seeded = seed;
    }
    const view = this.document.defaultView;
    view?.visualViewport?.addEventListener('resize', this.fitViewport);
    view?.visualViewport?.addEventListener('scroll', this.fitViewport);
    this.fitViewport();
    // With a mouse the visitor types at once. A touch screen would open its keyboard over the greeting: there the
    // focus stays in the header (Close), and a tap on the box opens the keyboard
    if (view?.matchMedia?.('(pointer: fine)').matches) this.focusField();
    else this.closeButton().nativeElement.focus({ preventScroll: true });
  }

  private onHidden() {
    this.scrollLock.unlock(this);
    const viewport = this.document.defaultView?.visualViewport;
    viewport?.removeEventListener('resize', this.fitViewport);
    viewport?.removeEventListener('scroll', this.fitViewport);
    const opener = this.opener;
    this.opener = null;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }

  private fitField() {
    const field = this.field().nativeElement;
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight, FIELD_MAX_HEIGHT_PX)}px`;
  }

  private focusField() {
    this.field().nativeElement.focus({ preventScroll: true });
  }

  /**
   * The newest line in view. After an answer that is its first line: what the page draws under it (a row of prints)
   * can be longer than the panel, and is read from the top. A short answer ends up at the end all the same
   */
  private scrollToEnd() {
    const list = this.list().nativeElement;
    const last = this.messages().at(-1);
    const answers = list.querySelectorAll<HTMLElement>('[data-answer]');
    // A notice stands under the conversation: that is the newest line then
    const answer = !this.pending() && !this.noticeKey() && last?.role === 'assistant' ? answers[answers.length - 1] : undefined;
    list.scrollTop = answer ? answer.offsetTop - ANSWER_GAP_PX : list.scrollHeight;
  }

  /**
   * Phones only: the sheet is as high as what the keyboard leaves free, and the page behind it stands still. The
   * card keeps its own size and leaves the page free to scroll
   */
  private readonly fitViewport = () => {
    const view = this.document.defaultView;
    const visual = view?.visualViewport;
    const sheet = !!view && view.innerWidth < CARD_MIN_WIDTH_PX;
    this.modal.set(sheet);
    if (sheet) this.scrollLock.lock(this);
    else this.scrollLock.unlock(this);
    this.viewport.set(visual && sheet ? { height: visual.height, top: visual.offsetTop } : null);
  };

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (!this.open()) return;
    if (event.key === 'Escape') {
      // Closes the panel only: Preview & Design underneath stays open
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }
    // The card leaves the page in use: its keys are its own. The sheet covers the page
    if (!this.modal()) return;
    if (event.key === 'Tab') this.keepFocusInside(event);
    // With the focus behind the sheet, a key does nothing there either
    if (!(event.target instanceof Node && this.host.contains(event.target))) event.stopPropagation();
  };

  /** Tab and Shift+Tab go round inside the panel */
  private keepFocusInside(event: KeyboardEvent) {
    const panel = this.panel().nativeElement;
    const focusable = [...panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [tabindex="0"]')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = this.document.activeElement;
    if (event.shiftKey && (active === first || !panel.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }
}
