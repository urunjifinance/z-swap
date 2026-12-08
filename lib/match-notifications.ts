import { prisma } from "@/lib/prisma";
import { findMatchedUsers, canConnect } from "@/lib/match-access";
import { sendEmail, emailLayout, escapeHtml, appUrl } from "@/lib/email";
import { sendSms } from "@/lib/sms";

// Every Z-Swap message to users: in-app notification + email + SMS.
// Messages never include the other person's name, phone or station.
// Any failure is logged and never blocks registration, payment or verification.

type U = { id: string; fullName: string; email: string; phone: string };

const first = (name: string) => name.trim().split(/\s+/)[0] || "there";
const MATCHES_URL = () => appUrl("/matches");
const SAFETY =
  "Never pay an incentive to another user before your swap is officially confirmed on Z-Swap.";

async function tell(
  user: U,
  msg: { title: string; inApp: string; subject: string; emailHtml: string; emailText: string; sms: string; cta?: { label: string; href: string } }
) {
  await Promise.allSettled([
    prisma.notification.create({ data: { userId: user.id, type: "match", title: msg.title, body: msg.inApp } }),
    sendEmail({
      to: user.email,
      subject: msg.subject,
      html: emailLayout(msg.title, msg.emailHtml, msg.cta),
      text: msg.emailText,
    }),
    sendSms(user.phone, msg.sms),
  ]).then((results) => {
    const failed = results.filter((r) => r.status === "rejected");
    if (failed.length) console.error(`[notify] ${failed.length} channel(s) failed for ${user.id}`, failed.map((f: any) => String(f.reason)));
  });
}

// 1) Right after registration.
export async function sendWelcome(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return;
  const name = first(user.fullName);
  await tell(user, {
    title: "Welcome to Z-Swap",
    inApp: "Your free account is ready. We'll let you know as soon as someone's swap fits yours.",
    subject: "Welcome to Z-Swap",
    emailHtml: `<p style="line-height:1.6">Hi ${escapeHtml(name)},</p>
<p style="line-height:1.6">Welcome to Z-Swap! Your account is ready and <strong>registration is free</strong>.</p>
<p style="line-height:1.6">You're now in the matching pool. As soon as a colleague's swap fits yours, we'll send you an SMS and an email.</p>
<p style="line-height:1.6">When you have a match, you pay <strong>K100 once</strong> to unlock their details and chat. That one payment covers all your matches, now and in future.</p>
<p style="line-height:1.6;color:#64748b;font-size:13px">${SAFETY}</p>`,
    emailText: `Hi ${name},\n\nWelcome to Z-Swap! Your account is ready and registration is free.\n\nYou're now in the matching pool. As soon as a colleague's swap fits yours, we'll send you an SMS and an email.\n\nWhen you have a match, you pay K100 once to unlock their details and chat. That one payment covers all your matches, now and in future.\n\n${SAFETY}\n\nZ-Swap\n${appUrl("/dashboard")}`,
    sms: `Welcome to Z-Swap, ${name}! Registration is free. We'll text you when we find a swap match. Then pay K100 once to connect. z-swap.com`,
    cta: { label: "Go to my dashboard", href: appUrl("/dashboard") },
  });
}

// 2) Right after registration: tell the new user about their matches, and
//    tell each existing user that a new colleague matches them.
export async function notifyNewMatchesForUser(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.verificationStatus === "REJECTED") return;

  const matches = await findMatchedUsers(user);
  if (matches.length === 0) return;

  const n = matches.length;
  const name = first(user.fullName);
  const link = MATCHES_URL();
  const jobs: Promise<unknown>[] = [];

  jobs.push(
    tell(user, {
      title: n === 1 ? "You have a swap match!" : `You have ${n} swap matches!`,
      inApp: "Pay K100 once to unlock their details and chat.",
      subject: n === 1 ? "You have a swap match on Z-Swap" : `You have ${n} swap matches on Z-Swap`,
      emailHtml: `<p style="line-height:1.6">Hi ${escapeHtml(name)},</p>
<p style="line-height:1.6">Good news: we found <strong>${n} colleague${n === 1 ? "" : "s"}</strong> whose swap fits yours.</p>
<p style="line-height:1.6">Log in to see where they are, then pay <strong>K100 once</strong> to unlock their details and chat. One payment covers all your matches.</p>
<p style="line-height:1.6;color:#64748b;font-size:13px">${SAFETY}</p>`,
      emailText: `Hi ${name},\n\nGood news: we found ${n} colleague${n === 1 ? "" : "s"} whose swap fits yours.\n\nLog in to see where they are, then pay K100 once to unlock their details and chat: ${link}\n\n${SAFETY}\n\nZ-Swap`,
      sms: `Z-Swap: Good news ${name}! You have ${n} swap match${n === 1 ? "" : "es"}. Log in and pay K100 once to see who and chat: z-swap.com/matches`,
      cta: { label: "View my matches", href: link },
    })
  );

  for (const { user: m } of matches) {
    const where = user.currentDistrict;
    const mName = first(m.fullName);
    const paid = m.registrationFeePaid;
    jobs.push(
      tell(m, {
        title: "New swap match",
        inApp: `A colleague in ${user.currentDistrict}, ${user.currentProvince} matches your swap.`,
        subject: "New swap match on Z-Swap",
        emailHtml: `<p style="line-height:1.6">Hi ${escapeHtml(mName)},</p>
<p style="line-height:1.6">A colleague in <strong>${escapeHtml(user.currentDistrict)}, ${escapeHtml(user.currentProvince)}</strong> has joined Z-Swap and matches your swap.</p>
<p style="line-height:1.6">${paid ? "You've already paid, so contact opens as soon as they pay too." : "Pay <strong>K100 once</strong> to unlock their details and chat."}</p>
<p style="line-height:1.6;color:#64748b;font-size:13px">${SAFETY}</p>`,
        emailText: `Hi ${mName},\n\nA colleague in ${user.currentDistrict}, ${user.currentProvince} has joined Z-Swap and matches your swap.\n\n${paid ? "You've already paid, so contact opens as soon as they pay too." : "Pay K100 once to unlock their details and chat."} ${link}\n\n${SAFETY}\n\nZ-Swap`,
        sms: paid
          ? `Z-Swap: A new colleague in ${where} matches your swap. Contact opens once they pay. z-swap.com/matches`
          : `Z-Swap: A new colleague in ${where} matches your swap! Pay K100 once to unlock and connect: z-swap.com/matches`,
        cta: { label: "View the match", href: link },
      })
    );
  }

  await Promise.allSettled(jobs);
}

// 3) After a user pays or is verified (or an admin waives their fee):
//    - matches who haven't paid yet hear "your match has paid and is waiting"
//    - matches that are now fully unlocked: both people hear "unlocked!"
export async function notifyUnlockProgress(userId: string, reason: "paid" | "verified") {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.verificationStatus === "REJECTED") return;

  const matches = await findMatchedUsers(user);
  const link = MATCHES_URL();
  const jobs: Promise<unknown>[] = [];
  let unlockedForUser = 0;

  for (const { user: m } of matches) {
    const mName = first(m.fullName);
    if (canConnect(user, m)) {
      unlockedForUser++;
      jobs.push(
        tell(m, {
          title: "Your match is unlocked!",
          inApp: "You can now see your match's details and chat.",
          subject: "Your Z-Swap match is unlocked",
          emailHtml: `<p style="line-height:1.6">Hi ${escapeHtml(mName)},</p>
<p style="line-height:1.6">Your match in <strong>${escapeHtml(user.currentDistrict)}, ${escapeHtml(user.currentProvince)}</strong> is unlocked. Log in to see their details and start chatting.</p>
<p style="line-height:1.6;color:#64748b;font-size:13px">${SAFETY}</p>`,
          emailText: `Hi ${mName},\n\nYour match in ${user.currentDistrict}, ${user.currentProvince} is unlocked. Log in to see their details and start chatting: ${link}\n\n${SAFETY}\n\nZ-Swap`,
          sms: `Z-Swap: Your match in ${user.currentDistrict} is unlocked! Log in to see their details and chat: z-swap.com/matches`,
          cta: { label: "Open my matches", href: link },
        })
      );
    } else if (reason === "paid" && user.registrationFeePaid && !m.registrationFeePaid) {
      jobs.push(
        tell(m, {
          title: "Your match is waiting for you",
          inApp: "A colleague who matches your swap has paid and is waiting to connect with you.",
          subject: "Your Z-Swap match is waiting for you",
          emailHtml: `<p style="line-height:1.6">Hi ${escapeHtml(mName)},</p>
<p style="line-height:1.6">A colleague in <strong>${escapeHtml(user.currentDistrict)}, ${escapeHtml(user.currentProvince)}</strong> who matches your swap has paid and is waiting to connect with you.</p>
<p style="line-height:1.6">Pay <strong>K100 once</strong> to unlock their details and chat.</p>
<p style="line-height:1.6;color:#64748b;font-size:13px">${SAFETY}</p>`,
          emailText: `Hi ${mName},\n\nA colleague in ${user.currentDistrict}, ${user.currentProvince} who matches your swap has paid and is waiting to connect with you.\n\nPay K100 once to unlock their details and chat: ${link}\n\n${SAFETY}\n\nZ-Swap`,
          sms: `Z-Swap: Your swap match in ${user.currentDistrict} has paid and is waiting for you. Pay K100 once to connect: z-swap.com/matches`,
          cta: { label: "Unlock my match", href: link },
        })
      );
    }
  }

  if (unlockedForUser > 0) {
    const name = first(user.fullName);
    const n = unlockedForUser;
    jobs.push(
      tell(user, {
        title: n === 1 ? "Your match is unlocked!" : `${n} matches unlocked!`,
        inApp: "You can now see your match's details and chat.",
        subject: "Your Z-Swap match is unlocked",
        emailHtml: `<p style="line-height:1.6">Hi ${escapeHtml(name)},</p>
<p style="line-height:1.6">${n === 1 ? "Your match is" : `${n} of your matches are`} now unlocked. Log in to see their details and start chatting.</p>
<p style="line-height:1.6;color:#64748b;font-size:13px">${SAFETY}</p>`,
        emailText: `Hi ${name},\n\n${n === 1 ? "Your match is" : `${n} of your matches are`} now unlocked. Log in to see their details and start chatting: ${link}\n\n${SAFETY}\n\nZ-Swap`,
        sms: `Z-Swap: ${n === 1 ? "Your match is" : `${n} matches are`} unlocked! Log in to see their details and chat: z-swap.com/matches`,
        cta: { label: "Open my matches", href: link },
      })
    );
  }

  await Promise.allSettled(jobs);
}
