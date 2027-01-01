import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';

/** A conversation as the panel holds it */
export interface RememberedConversation<Message> {
  messages: Message[];
  conversationId: string | null;
  remaining: number | null;
  imageSent: boolean;
}

interface Stored extends RememberedConversation<unknown> {
  /** When it last changed, in ms */
  at: number;
}

const PREFIX = 'pma.assistant.';
/** A conversation left alone this long is not brought back: the visitor starts clean the next day */
const MAX_AGE_MS = 12 * 60 * 60 * 1000;
/** Conversations kept side by side (one per assistant, and one per artwork looked at); the oldest go first */
const MAX_KEPT = 12;
/** Lines kept of one conversation: the newest */
const MAX_MESSAGES = 40;

/**
 * Keeps each panel's conversation for the visit: across pages, and across a reload of the tab. One conversation per
 * key (the assistant, and the artwork where the conversation is about one). In the tab's session storage, so a new
 * visit starts clean; in memory where the browser gives no storage.
 */
@Injectable({ providedIn: 'root' })
export class AssistantMemoryService {
  private readonly storage = this.openStorage();
  private readonly inMemory = new Map<string, string>();

  recall<Message>(key: string): RememberedConversation<Message> | null {
    const stored = this.read(PREFIX + key);
    if (!stored) return null;
    if (Date.now() - stored.at > MAX_AGE_MS) {
      this.remove(PREFIX + key);
      return null;
    }
    const { messages, conversationId, remaining, imageSent } = stored;
    return { messages: messages as Message[], conversationId, remaining, imageSent };
  }

  keep<Message>(key: string, conversation: RememberedConversation<Message>) {
    if (!conversation.messages.length) {
      this.remove(PREFIX + key);
      return;
    }
    const stored: Stored = { ...conversation, messages: conversation.messages.slice(-MAX_MESSAGES), at: Date.now() };
    const value = JSON.stringify(stored);
    if (!this.write(PREFIX + key, value)) {
      // Full: the oldest conversations make room
      this.prune(Math.floor(MAX_KEPT / 2));
      this.write(PREFIX + key, value);
    }
    this.prune(MAX_KEPT);
  }

  private prune(keep: number) {
    const kept = this.keys()
      .map((key) => ({ key, at: this.read(key)?.at ?? 0 }))
      .sort((a, b) => b.at - a.at);
    for (const { key } of kept.slice(keep)) this.remove(key);
  }

  private keys(): string[] {
    if (!this.storage) return [...this.inMemory.keys()];
    const keys: string[] = [];
    for (let index = 0; index < this.storage.length; index++) {
      const key = this.storage.key(index);
      if (key?.startsWith(PREFIX)) keys.push(key);
    }
    return keys;
  }

  private read(key: string): Stored | null {
    try {
      const value = this.storage ? this.storage.getItem(key) : (this.inMemory.get(key) ?? null);
      const stored = value ? (JSON.parse(value) as Stored) : null;
      return stored && Array.isArray(stored.messages) && typeof stored.at === 'number' ? stored : null;
    } catch {
      return null;
    }
  }

  private write(key: string, value: string): boolean {
    if (!this.storage) {
      this.inMemory.set(key, value);
      return true;
    }
    try {
      this.storage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  private remove(key: string) {
    if (!this.storage) this.inMemory.delete(key);
    else
      try {
        this.storage.removeItem(key);
      } catch {
        // Nothing to remove where storage is closed
      }
  }

  /** Session storage where the browser gives it (not on the server, not where it is blocked) */
  private openStorage(): Storage | null {
    try {
      const storage = inject(DOCUMENT).defaultView?.sessionStorage ?? null;
      storage?.getItem(PREFIX);
      return storage;
    } catch {
      return null;
    }
  }
}
