import { Injectable } from '@angular/core';

/** A conversation as the panel holds it */
export interface RememberedConversation<Message> {
  messages: Message[];
  conversationId: string | null;
  remaining: number | null;
  imageSent: boolean;
}

/**
 * Keeps a panel's conversation while the visitor walks through the shop: a panel that lives on one page (the list of
 * prints) is made anew when the visitor comes back to it, and finds its conversation here. In memory only: a reload
 * starts clean.
 */
@Injectable({ providedIn: 'root' })
export class AssistantMemoryService {
  private readonly kept = new Map<string, RememberedConversation<unknown>>();

  recall<Message>(key: string): RememberedConversation<Message> | null {
    return (this.kept.get(key) as RememberedConversation<Message> | undefined) ?? null;
  }

  keep<Message>(key: string, conversation: RememberedConversation<Message>) {
    if (conversation.messages.length) this.kept.set(key, conversation);
    else this.kept.delete(key);
  }
}
