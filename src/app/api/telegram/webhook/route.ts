import { NextRequest, NextResponse } from 'next/server';
import { grantAccess, grantAccessByEmail, recordJoin } from '@/lib/access';
import { showsHistory } from '@/lib/chat-handoff';
import { siteConfig } from '@/lib/config';
import { isDemoMode } from '@/lib/data';
import { maskEmail, secretsMatch } from '@/lib/security';
import { createSupabaseAdminClient, createSupabaseFreshClient } from '@/lib/supabase/server';
import { alertAdmins, getChat, sendMessage } from '@/lib/telegram/client';

/**
 * Telegram bot webhook.
 *
 * Two jobs, and the first one is the reason this endpoint exists at all:
 *
 *  1. **Record who joined.** A `chat_member` update names the invite link
 *     the person used, which is the only thread back to an enrollment.
 *     Without it we would know we had sent an invitation and nothing more,
 *     and could never remove that student from the channel later. Note
 *     that `chat_member` is not delivered unless it was named explicitly in
 *     `allowed_updates` when the webhook was registered — see
 *     `setWebhook` in `src/lib/telegram/client.ts`.
 *
 *  2. **`/grant <email> <group_id>`** for a payment taken outside Allpay
 *     (Bit, cash, a transfer). It routes through the same `grantAccess`
 *     as the payment webhook, so manual and automatic access are one
 *     operation with one audit trail, not two systems that drift.
 *
 * Authentication is Telegram's `secret_token`, which it echoes in a header
 * on every delivery. `/grant` additionally requires the sender to be on an
 * explicit allow-list: the endpoint is public, and a command that hands out
 * channel access cannot be available to whoever messages the bot.
 */

export const dynamic = 'force-dynamic';

interface TelegramUser {
  id: number;
  username?: string;
}

interface Update {
  update_id: number;
  message?: {
    text?: string;
    from?: TelegramUser;
    chat?: { id: number; type?: string };
    /** The group became a supergroup, which gives it a new id. */
    migrate_to_chat_id?: number;
  };
  chat_member?: {
    chat: { id: number };
    from: TelegramUser;
    old_chat_member?: { status: string };
    new_chat_member: { status: string; user: TelegramUser };
    invite_link?: { invite_link: string };
  };
  /** The bot's own membership changed: added to a channel, promoted, removed. */
  my_chat_member?: {
    chat: { id: number; title?: string; type: string };
    new_chat_member: { status: string; can_invite_users?: boolean };
  };
}

function describeUpdate(update: Update): string {
  if (update.chat_member) {
    const m = update.chat_member;
    return `chat_member · chat ${m.chat.id} · user ${m.new_chat_member.user.id} · ${
      m.old_chat_member?.status ?? '?'
    } → ${m.new_chat_member.status} · ${m.invite_link ? 'via invite link' : 'no invite link'}`;
  }
  if (update.my_chat_member) {
    const m = update.my_chat_member;
    return `my_chat_member · ${m.chat.type} ${m.chat.id} · bot ${m.new_chat_member.status}`;
  }
  if (update.message) {
    const command = update.message.text?.trim().match(/^\/\w+/)?.[0];
    return `message · ${update.message.chat?.type ?? '?'} · ${command ?? 'not a command'}`;
  }
  return `other · ${Object.keys(update).filter((key) => key !== 'update_id').join(', ')}`;
}

function adminUserIds(): Set<string> {
  return new Set(
    (process.env.TELEGRAM_ADMIN_USER_IDS ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
  );
}

export async function POST(request: NextRequest) {
  if (
    !secretsMatch(
      request.headers.get('x-telegram-bot-api-secret-token'),
      process.env.TELEGRAM_WEBHOOK_SECRET
    )
  ) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  if (isDemoMode()) {
    return NextResponse.json({ ok: true, ignored: 'demo mode' });
  }

  let update: Update;
  try {
    update = (await request.json()) as Update;
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }

  // One line per update, before handling: when a join does not register,
  // the question is always "what did Telegram actually send", and nothing
  // else can answer it. No names, usernames or message text — ids and
  // statuses only.
  await log('telegram.update', describeUpdate(update)).catch(() => undefined);

  try {
    if (update.chat_member) await handleChatMember(update.chat_member);
    else if (update.my_chat_member) await handleBotMembership(update.my_chat_member);
    else if (update.message) await handleMessage(update.message);
  } catch (error) {
    console.error('[telegram] update handling failed', error);
    // Telegram retries on non-200 and will keep retrying the same update.
    // For a handler failure that is what we want; log and let it come back.
    return NextResponse.json({ error: 'handler failed' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

/**
 * The bot was added to a channel, promoted, or removed.
 *
 * Telegram never shows a channel's numeric id in its apps, and that id is
 * what a study group needs. So the moment the owner makes the bot an admin,
 * the bot reports the id back — with the channel's title, which groups
 * already point at it, and whether it may create invite links at all.
 */
async function handleBotMembership(
  event: NonNullable<Update['my_chat_member']>
) {
  const { chat, new_chat_member: me } = event;
  if (chat.type === 'private') return;

  const id = String(chat.id);
  const title = chat.title ? `«${chat.title}»` : chat.type === 'channel' ? 'канал' : 'группа';

  if (me.status === 'left' || me.status === 'kicked') {
    await alertAdmins(`⚠️ Бота убрали из ${title} (ID ${id}). Приглашения в него больше не создаются.`);
    return;
  }

  const db = createSupabaseAdminClient();
  const { data: groups } = await db
    .from('study_groups')
    .select('id')
    .eq('telegram_channel_id', id);
  const linked = (groups ?? []).map((g) => g.id as string);

  const lines = [
    me.status === 'administrator'
      ? `✅ Бот теперь администратор в ${title}.`
      : `ℹ️ Бота добавили в ${title}, но не администратором.`,
    `ID: ${id}`,
    linked.length
      ? `Этот ID уже указан у групп: ${linked.join(', ')}.`
      : 'Ни у одной группы этот ID пока не указан. Вставьте его в поле «Telegram-группа» нужной группы: Админка → Группы.'
  ];
  if (me.status !== 'administrator' || me.can_invite_users === false) {
    lines.push('Чтобы бот мог приглашать учеников, сделайте его администратором с правом «Пригласительные ссылки».');
  }
  if (me.status === 'administrator') {
    const info = await getChat(id).catch(() => null);
    if (info?.type === 'channel') {
      lines.push(
        'Это канал: новые участники видят в нём все старые записи. Чтобы наборы сменяли друг друга в одном чате, нужна группа, а не канал.'
      );
    } else if (info && showsHistory(info)) {
      lines.push(
        '⚠️ Новые участники видят старые сообщения. Настройки группы → «История чата» → «Скрыта».'
      );
    } else if (info) {
      lines.push('История скрыта от новых участников: наборы могут сменять друг друга в этой группе.');
    }
  }
  await alertAdmins(lines.join('\n'));
}

/**
 * A plain group turned into a supergroup and changed its id. Telegram does
 * that by itself when certain settings are touched, and every study group
 * pointing at the old id would go dark.
 */
async function handleMigration(from: string, to: string) {
  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('study_groups')
    .update({ telegram_channel_id: to, telegram_chat_type: 'supergroup' })
    .eq('telegram_channel_id', from)
    .select('id');
  const linked = (data ?? []).map((g) => g.id as string);
  await alertAdmins(
    `ℹ️ Telegram сменил ID группы: был ${from}, стал ${to}. ` +
      (linked.length
        ? `В админке уже исправлено: ${linked.join(', ')}.`
        : 'В админку вставляйте новый.')
  );
}

async function handleChatMember(event: NonNullable<Update['chat_member']>) {
  const joined = ['member', 'administrator', 'creator'].includes(
    event.new_chat_member.status
  );

  if (!joined) {
    // Someone left or was removed. Their enrollment keeps whatever status
    // the money says it should have; leaving the channel is not a refund.
    return;
  }

  const link = event.invite_link?.invite_link;
  if (!link) {
    // Joined some other way — added by an admin, or via a link we did not
    // mint. Nothing to attach it to, so record it and move on.
    await log('telegram.join_untracked', `chat ${event.chat.id}`);
    return;
  }

  const matched = await recordJoin(link, event.new_chat_member.user.id);
  if (!matched) {
    await log('telegram.join_unknown_link', `chat ${event.chat.id}`);
  }
}

async function handleMessage(message: NonNullable<Update['message']>) {
  if (message.migrate_to_chat_id && message.chat) {
    await handleMigration(String(message.chat.id), String(message.migrate_to_chat_id));
    return;
  }
  const text = message.text?.trim();
  if (text?.startsWith('/start')) {
    // Only in a private chat: an invite posted into a group is an invite
    // for whoever reads it first.
    if (message.chat?.type === 'private' && message.chat.id) {
      await handleStart(String(message.chat.id), text.split(/\s+/)[1]);
    }
    return;
  }
  if (!text?.startsWith('/grant')) return;

  const senderId = String(message.from?.id ?? '');
  const chatId = String(message.chat?.id ?? '');
  const admins = adminUserIds();

  if (admins.size === 0 || !admins.has(senderId)) {
    await log('telegram.grant_denied', `sender ${senderId}`);
    if (chatId) {
      await sendMessage(chatId, 'Not authorised.').catch(() => undefined);
    }
    return;
  }

  const [, email, groupId] = text.split(/\s+/);
  if (!email || !groupId) {
    await sendMessage(chatId, 'Usage: /grant <email> <group_id>').catch(
      () => undefined
    );
    return;
  }

  const result = await grantAccessByEmail(email, groupId);
  await log(
    'telegram.grant_manual',
    `${groupId} · ${result.status}${
      result.enrollmentId ? ` · enrollment ${result.enrollmentId}` : ''
    }`
  );

  const reply =
    result.status === 'invite'
      ? `Access granted for ${maskEmail(email)} in ${groupId}.\n${result.inviteLink}`
      : result.status === 'already_joined'
        ? `${maskEmail(email)} is already in ${groupId}.`
        : `Could not grant access: ${result.reason}`;

  await sendMessage(chatId, reply).catch(() => undefined);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `/start <enrollment id>` — the student pressed "get the link in Telegram"
 * on the page after payment.
 *
 * This is the one route by which the bot can reach a student at all: a bot
 * may not write first to someone who has never started it, so a Telegram
 * nickname typed into the form is not enough to deliver anything.
 *
 * Access control is the enrollment id, exactly as for that page and its
 * status endpoint — whoever holds it can already see the invite there. The
 * link is the same one: `grantAccess` returns the live invite rather than
 * minting a second, and only mints when there is none or it expired.
 */
async function handleStart(chatId: string, payload: string | undefined) {
  const reply = (text: string) => sendMessage(chatId, text).catch(() => undefined);
  const contact = `Если что-то не так — напишите нам: ${siteConfig.telegramUrl}`;

  if (!payload) {
    await reply(
      'Здравствуйте! Это бот Inverted Forest.\n\n' +
        'Ссылку в свою Telegram-группу можно получить кнопкой «Получить ссылку в Telegram» на странице, которая открывается после оплаты.'
    );
    return;
  }

  const db = createSupabaseFreshClient();
  const { data: enrollment } = UUID.test(payload)
    ? await db.from('enrollments').select('id, status').eq('id', payload).maybeSingle()
    : { data: null };

  if (!enrollment) {
    await log('telegram.start_unknown', 'no such enrollment');
    await reply(`Не нашли такую запись на курс. ${contact}`);
    return;
  }

  const id = enrollment.id as string;

  // Where the bot may write to this student from now on: reminders and
  // payment notices. Best effort — the invite matters more than this.
  await db
    .from('enrollments')
    .update({ telegram_chat_id: Number(chatId) })
    .eq('id', id)
    .then(({ error }) => {
      if (error) console.warn(`[telegram] could not store chat for ${id}`, error.message);
    });

  if (enrollment.status !== 'active' && enrollment.status !== 'completed') {
    await log('telegram.start', `enrollment ${id} · not paid (${enrollment.status})`);
    await reply(
      'Оплата до нас ещё не дошла — обычно это занимает минуту-две. Нажмите кнопку на сайте ещё раз чуть позже.\n\n' +
        contact
    );
    return;
  }

  try {
    const result = await grantAccess(id);
    await log('telegram.start', `enrollment ${id} · ${result.status}`);

    if (result.status === 'invite') {
      const until = new Date(result.expiresAt).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        timeZone: 'Asia/Jerusalem'
      });
      await reply(
        `Оплата получена ✅\n\nВаша личная ссылка в закрытую Telegram-группу:\n${result.inviteLink}\n\n` +
          `Она одноразовая и действует до ${until}. Не пересылайте её: войти по ней сможет только один человек.

` +
          'Здесь же я буду напоминать о занятиях — утром в день занятия.'
      );
    } else if (result.status === 'already_joined') {
      await reply(`Вы уже в группе — найдите её в списке чатов Telegram. ${contact}`);
    } else if (result.reason === 'chat_occupied') {
      await reply(
        'Оплата получена ✅\n\nМесто за вами. В Telegram-группе пока заканчивает учиться предыдущий набор. Когда она освободится, я пришлю сюда вашу личную ссылку, нажимать ничего не нужно.\n\n' +
          'Здесь же я буду напоминать о занятиях — утром в день занятия.'
      );
    } else {
      await alertAdmins(
        `⚠️ Ученик запросил ссылку через бота, но выдать её не вышло (${result.reason}). Запись ${id}.`
      );
      await reply(`Не получилось создать ссылку. Мы уже знаем об этом и пришлём её вам. ${contact}`);
    }
  } catch (error) {
    console.error(`[telegram] /start grant failed for ${id}`, error);
    await alertAdmins(`⚠️ Ученик запросил ссылку через бота, но Telegram отказал. Запись ${id}.`);
    await reply(`Не получилось создать ссылку. Мы уже знаем об этом и пришлём её вам. ${contact}`);
  }
}

async function log(event: string, detail: string) {
  const db = createSupabaseAdminClient();
  await db.from('automation_logs').insert({
    source: 'telegram-bot',
    event,
    status: 'ok',
    detail
  });
}
