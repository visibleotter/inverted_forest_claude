import { createSupabaseFreshClient } from './supabase/server';
import {
  alertAdmins,
  getChat,
  getChatAdministrators,
  getChatMemberCount,
  type ChatInfo
} from './telegram/client';

/**
 * One Telegram group per slot, one intake inside it at a time.
 *
 * Intakes that follow each other in a slot may share a Telegram group, so
 * the owner does not collect a new chat for every set of students. Two
 * things make that safe, and both are checked here rather than trusted:
 *
 *  * the chat hides its history from newcomers. Only a group can do that;
 *    a channel always shows everything to whoever joins;
 *  * nobody from another intake is still inside, or holds a live invite.
 *    Until then the newcomer has paid, has the place, and waits; the daily
 *    sweep sends the invite once the previous intake has been removed.
 *
 * A chat used by a single intake skips all of this.
 */

export type ChatHold = 'chat_occupied' | 'chat_history_visible';

/** Would someone who joins now see what was written before them? */
export function showsHistory(chat: ChatInfo): boolean {
  return chat.type === 'channel' || Boolean(chat.has_visible_history) || Boolean(chat.username);
}

/** Why this intake cannot be let into its chat yet, or null when it can. */
export async function chatHold(groupId: string, chatId: string): Promise<ChatHold | null> {
  const db = createSupabaseFreshClient();

  const { data: others, error } = await db
    .from('study_groups')
    .select('id')
    .eq('telegram_channel_id', chatId)
    .neq('id', groupId);
  if (error) throw error;
  if (!others?.length) return null;

  const { count, error: insideError } = await db
    .from('enrollments')
    .select('id', { count: 'exact', head: true })
    .in(
      'group_id',
      others.map((g) => g.id as string)
    )
    .in('telegram_access_status', ['joined', 'invite_created']);
  if (insideError) throw insideError;
  if ((count ?? 0) > 0) return 'chat_occupied';

  if (showsHistory(await getChat(chatId))) return 'chat_history_visible';

  await reportStrangers(groupId, chatId).catch(() => undefined);
  return null;
}

/**
 * Before the first student of an intake goes in: is anyone left whom the
 * bot does not know, someone added by hand, say? It cannot tell who they
 * are, so it asks the owner to look instead of keeping paid students out.
 */
async function reportStrangers(groupId: string, chatId: string): Promise<void> {
  const { count } = await createSupabaseFreshClient()
    .from('enrollments')
    .select('id', { count: 'exact', head: true })
    .eq('group_id', groupId)
    .in('telegram_access_status', ['joined', 'invite_created']);
  if ((count ?? 0) > 0) return;

  const [members, admins] = await Promise.all([
    getChatMemberCount(chatId),
    getChatAdministrators(chatId)
  ]);
  const left = members - admins.length;
  if (left > 0) {
    await alertAdmins(
      `ℹ️ Открываю Telegram-группу для набора ${groupId}. Кроме администраторов в ней осталось участников: ${left}. ` +
        'Бот их не приглашал и сам не уберёт. Проверьте список: если это люди из прошлого набора, удалите их вручную.'
    );
  }
}

/**
 * Is the same person in this chat on the strength of another enrollment?
 *
 * Someone who finished one intake and joined the next must not be thrown
 * out of the shared chat when their old enrollment is refunded or revoked.
 */
export async function staysForAnother(
  enrollmentId: string,
  telegramUserId: string,
  chatId: string
): Promise<boolean> {
  const db = createSupabaseFreshClient();
  const { data: groups } = await db
    .from('study_groups')
    .select('id')
    .eq('telegram_channel_id', chatId);
  if (!groups?.length) return false;

  const { count } = await db
    .from('enrollments')
    .select('id', { count: 'exact', head: true })
    .in(
      'group_id',
      groups.map((g) => g.id as string)
    )
    .eq('telegram_user_id', telegramUserId)
    .eq('telegram_access_status', 'joined')
    .in('status', ['active', 'past_due'])
    .neq('id', enrollmentId);
  return (count ?? 0) > 0;
}
