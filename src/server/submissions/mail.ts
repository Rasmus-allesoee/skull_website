import { createTransport } from "nodemailer";

/**
 * Email through the project's Gmail mailbox (plan P3, Gate 5 setup record):
 * SMTP over TLS with an app password. Messages are plain text and name no
 * one but the recipient.
 */

export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  send(mail: OutgoingMail): Promise<void>;
}

export function createGmailMailer(smtp: {
  user: string;
  password: string;
}): Mailer {
  const transport = createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: smtp.user, pass: smtp.password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return {
    async send(mail) {
      await transport.sendMail({
        from: { name: "Skull Collection", address: smtp.user },
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
      });
    },
  };
}

export function codeMail(
  to: string,
  code: string,
  minutes: number,
): OutgoingMail {
  return {
    to,
    subject: `${code} is your Skull Collection code`,
    text: [
      `Your code is ${code}.`,
      "",
      `Type it in the submission form to confirm your email address. It works for ${minutes} minutes.`,
      "",
      "If you did not ask for a code, you can ignore this email.",
      "",
      "Skull Collection",
    ].join("\n"),
  };
}

export function receivedMail(
  to: string,
  submissionId: string,
  statusUrl: string,
): OutgoingMail {
  return {
    to,
    subject: `We received your skull (${submissionId})`,
    text: [
      `Thank you. Your submission ${submissionId} has arrived and is being checked.`,
      "",
      "Follow its progress here:",
      statusUrl,
      "",
      "Keep this link private: anyone with it can see the submission's status and withdraw it.",
      "",
      "Skull Collection",
    ].join("\n"),
  };
}

export function revisedMail(
  to: string,
  submissionId: string,
  revision: number,
  statusUrl: string,
): OutgoingMail {
  return {
    to,
    subject: `We received your changes (${submissionId})`,
    text: [
      `Thank you. Revision ${revision} of ${submissionId} has arrived and is being checked.`,
      "",
      "Follow its progress here:",
      statusUrl,
      "",
      "Skull Collection",
    ].join("\n"),
  };
}

export function changesRequestedMail(
  to: string,
  submissionId: string,
  message: string,
  statusUrl: string,
): OutgoingMail {
  return {
    to,
    subject: `Please change your submission (${submissionId})`,
    text: [
      `The curator looked at ${submissionId} and asks for a change:`,
      "",
      message,
      "",
      "You have 90 days before this submission closes. Open the status link and choose “Revise the submission”:",
      statusUrl,
      "",
      "Skull Collection",
    ].join("\n"),
  };
}

export function rejectedMail(
  to: string,
  submissionId: string,
  reason: string,
): OutgoingMail {
  return {
    to,
    subject: `About your submission (${submissionId})`,
    text: [
      `Thank you for sending ${submissionId}. The curator could not accept it:`,
      "",
      reason,
      "",
      "Its full-size photos are deleted within seven days. Your email address is kept for 12 months in case you ask about the decision, then deleted.",
      "",
      "Skull Collection",
    ].join("\n"),
  };
}

export function publishedMail(
  to: string,
  submissionId: string,
  url: string,
): OutgoingMail {
  return {
    to,
    subject: `Your skull is in the collection (${submissionId})`,
    text: [
      `Thank you. ${submissionId} is now published:`,
      url,
      "",
      "If something on the page is wrong, reply to this email.",
      "",
      "Skull Collection",
    ].join("\n"),
  };
}

export function curatorNoteMail(
  to: string,
  submissionId: string,
  revision: number,
  note: string,
): OutgoingMail {
  return {
    to,
    subject: `Private note with ${submissionId} (revision ${revision})`,
    text: [
      `The contributor of ${submissionId} left this private note for you. It is not in the review pull request.`,
      "",
      note,
      "",
      "Skull Collection",
    ].join("\n"),
  };
}
