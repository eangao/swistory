import { BUSINESS_NAME, CONTACT_ADDRESS } from "@swistory/shared/legal";

// The words of the terms and the privacy notice (design section 12). Functions, so the two blanks
// are read when a page is drawn. Changing the meaning moves a version in @swistory/shared/legal.

export type LegalSection = { title: string; body: string };

const business = () => BUSINESS_NAME ?? "swiStories";

/** The business's name where a sentence ends on it: "Inc." brings its own full stop. */
const businessAtEnd = () => `${business().replace(/\.$/, "")}.`;

const contactLine = () =>
  CONTACT_ADDRESS
    ? `Write to us at ${CONTACT_ADDRESS}.`
    : "A contact address will be here before swiStories opens to the public.";

export const termsSections = (): LegalSection[] => [
  {
    title: "Who we are",
    body: `swiStories is a service for making story books for children: Bible stories and character-building stories with Christian values. These terms are the agreement between you and ${businessAtEnd()}`,
  },
  {
    title: "For grown-ups",
    body: "You must be 18 or older to sign in. Children do not sign in, and you must not make an account for a child or type facts about a child into swiStories.",
  },
  {
    title: "Your account",
    body: "You sign in with a code sent to your email or with Google. Keep your email safe: whoever can read it can sign in. You are responsible for what is done in your account.",
  },
  {
    title: "Your books",
    body: "The ideas you type and the books you make are yours. You give us permission to store them and to show them to you, and to anyone you choose to share them with, so that the service can work.",
  },
  {
    title: "You check every page",
    body: "The words, pictures, and voices are made with AI. AI can be wrong. Nothing reaches a child until you approve it, and you are responsible for what you approve and share. A Bible story shows its reference so that you can read the passage yourself.",
  },
  {
    title: "What you may not do",
    body: "Do not use swiStories to make anything unlawful, hateful, sexual, or harmful to a child, to copy someone else's work, or to get around the checks we run. Do not put words from a Bible version or a book into your story book unless you have the right to use them. We may refuse an idea, remove a book, or close an account that breaks these terms.",
  },
  {
    title: "Credits and payment",
    body: "Making a book uses credits. The number and kind of credits are shown on a button before you press it. When credits are sold, the price is shown before you pay. If a book fails to be made, the credits come back.",
  },
  {
    title: "Closing your account",
    body: "You can delete your account and your books in Settings at any time. We may close an account that breaks these terms.",
  },
  {
    title: "Changes",
    body: "If we change these terms in a way that matters, we will ask you to accept them again before you carry on.",
  },
  {
    title: "Law",
    body: "These terms follow the laws of the Republic of the Philippines.",
  },
];

export const privacySections = (): LegalSection[] => [
  {
    title: "Who holds your data",
    body: `${business()}, which runs swiStories. ${contactLine()}`,
  },
  {
    title: "Children",
    body: "swiStories is used by grown-ups. A child has no account, and we do not ask for, or keep, a child's name, age, photo, or anything a child types. The age range on a book describes the book, not a child.",
  },
  {
    title: "What we keep",
    body: "Your email address, and your name and picture if you sign in with Google. The ideas you type, your story plans, and your books with their pictures and sound. Your settings, with the name of your church if you give one. A record that you accepted these documents, with the date and the kind of browser. A record of credits and payments. Technical logs that help us fix faults.",
  },
  {
    title: "Why",
    body: "To sign you in, to make and show your books, to keep the service safe, and to keep accounts of what was paid.",
  },
  {
    title: "Who works on it for us",
    body: "Other companies run parts of the service on our behalf and only for it: one keeps accounts and the database, one stores files, one runs the work of making a book, AI services write the words, draw the pictures, and make the voice from what you typed, one sends email, one takes payments, and one hosts the site. What you type in an idea is sent to the AI services, so do not put private facts about a real person in an idea. If you name your church in Settings, it is sent to them too, so that your stories follow what it teaches.",
  },
  {
    title: "Where",
    body: "Some of these services run outside the Philippines.",
  },
  {
    title: "How long",
    body: "We keep your account and books until you delete them. A record of payments is kept as the law requires, with your name removed when your account is deleted.",
  },
  {
    title: "Your rights",
    body: "Under the Data Privacy Act of 2012 you may ask what we hold about you, ask us to correct it, object to its use, ask for a copy, or ask us to delete it, and you may complain to the National Privacy Commission.",
  },
  {
    title: "Delete it yourself",
    body: 'Settings has "Delete my account and books". It removes your account, your books, and their files.',
  },
  {
    title: "Cookies",
    body: "We use only the cookies that keep you signed in. The sign in page may run a check that you are human. We run no advertising and no tracking.",
  },
  {
    title: "Changes",
    body: "If this notice changes in a way that matters, we will ask you to accept it again.",
  },
];
