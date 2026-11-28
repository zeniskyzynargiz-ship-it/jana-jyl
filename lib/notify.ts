import type { PoolClient } from "pg";
import { query } from "./db";
import { mailEnabled, sendNoticeMail } from "./mail";
import { noticeLink, noticeText } from "./notify-text";

type C = Pick<PoolClient, "query">;
/** Kinds also sent by e-mail (only the ones a person must act on). */
const MAIL_KINDS = new Set(["jm_approved", "jm_drawn", "jm_sent", "jm_disputed", "jm_banned"]);

/** Adds a notification; an unread one of the same kind for the same thing is bumped instead of repeated. */
export async function notify(c: C, userIds: (string | number)[], kind: string, ref: string | null, title: string | null) {
  for (const uid of new Set(userIds.map(String))) {
    const r = await c.query(
      `UPDATE notifications SET created_at = now() WHERE user_id = $1 AND kind = $2 AND ref IS NOT DISTINCT FROM $3 AND read_at IS NULL RETURNING id`,
      [uid, kind, ref]
    );
    if (!r.rowCount)
      await c.query("INSERT INTO notifications (user_id, kind, ref, title, mail) VALUES ($1,$2,$3,$4,$5)", [uid, kind, ref, title, MAIL_KINDS.has(kind)]);
  }
}

export async function myNotifications(userId: string) {
  await flushMail();
  const rows = await query(
    `SELECT id::text AS id, kind, ref, title, read_at AS "readAt", created_at AS "createdAt" FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [userId]
  );
  return { notifications: rows };
}

export async function unreadCount(userId: string) {
  const [r] = await query<{ n: number }>("SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL", [userId]);
  return { unread: r.n };
}

export async function markAllRead(userId: string) {
  await query("UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL", [userId]);
  return { ok: true };
}

/** Sends a few pending notification e-mails. Called from busy requests so no cron is needed. */
export async function flushMail(limit = 10) {
  if (!mailEnabled()) return;
  try {
    const rows = await query(
      `UPDATE notifications n SET mailed_at = now() FROM users u
        WHERE n.id IN (SELECT id FROM notifications WHERE mail AND mailed_at IS NULL AND created_at > now() - interval '2 days' ORDER BY id LIMIT $1) AND u.id = n.user_id
        RETURNING n.kind, n.ref, n.title, u.email`,
      [limit]
    );
    const base = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
    await Promise.allSettled(
      rows.map((r: any) =>
        sendNoticeMail(r.email, noticeText(r.kind, r.title, "kk"), noticeText(r.kind, r.title, "ru"), base + noticeLink(r.kind, r.ref))
      )
    );
  } catch (e) {
    console.error("flushMail", e);
  }
}
