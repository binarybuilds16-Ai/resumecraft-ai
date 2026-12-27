import React from 'react';
import { Link } from 'react-router-dom';
import { CookieChoices } from '../components/PrivacyControls';

const policies = {
  privacy: {
    title: 'Privacy policy',
    sections: [
      ['What you share', 'Guest drafts are stored in your browser. Signed-in accounts use Firebase Authentication and Firestore for profile details, resumes, versions and career records. Signing in can copy guest resumes, versions, claims and applications to your account. Guest portfolios, source records and job matches stay on this device. Only include information you have permission to use. Omit identity numbers, medical records and other sensitive details.'],
      ['How features use your data', 'AI tools can send your input and attachments to a configured provider such as Google Gemini, Groq, OpenRouter or Cloudflare. Providers may process data abroad under their own retention policies. Use manual editing to avoid AI processing. Voice input may use your browser’s speech service. Imports contact GitHub or ORCID. Published portfolios are accessible to anyone with the link and copies can persist after unpublishing.'],
      ['Operations and retention', 'Hosting and security services process network information to deliver the app and limit abuse. AI results may be cached. Optional usage counts require your choice. Support requests use your email and message. When configured, Supabase stores these records separately from your Firebase workspace. Payment providers such as Razorpay handle checkout when available. Account data stays until removed. Support, security, payment and backup records may remain for dispute handling, security or legal obligations.'],
      ['Your choices', 'Use Settings to export data, clear guest records or delete your account. Clear browser storage only after saving any drafts you need. Contact us to request access, correction, deletion, portability or an objection to processing. We may need to verify ownership. You may also contact your local privacy authority.'],
      ['Children', 'This service is for adults. If a child has submitted personal information, request removal below without sending more personal documents.'],
    ],
  },
  terms: {
    title: 'Terms and conditions',
    sections: [
      ['Eligibility and accounts', 'You must be at least 18 to create resumes or use an account. Protect your sign-in details. Do not impersonate people, misuse the service or upload material without permission.'],
      ['Your work', 'You retain your rights in your content and allow us to process it to provide the features you choose. Only publish information you want others to see. Save copies of important files.'],
      ['Results and availability', 'Check generated content for mistakes before submitting it. Resume scores are estimates. We cannot guarantee compatibility with a specific hiring system, an interview or employment. Features and usage limits may change.'],
      ['Pricing and disputes', 'Free exports can include branding and editing restrictions. Review the plan, currency, billing period and final amount before confirming a payment. Contact support about unexpected charges. Mandatory consumer protections continue to apply.'],
    ],
  },
  refunds: {
    title: 'Refund policy',
    sections: [
      ['Before payment', 'Free use requires no payment. Test transactions do not purchase a live subscription. If a live checkout is available, review its total, taxes and renewal terms before paying. Stop if any charge is unclear.'],
      ['Request a review', 'For duplicate or unexpected charges, missing access or a cancellation request, contact support using your account email. Include the transaction reference and date. Never send card numbers, passwords or one-time codes.'],
      ['What happens next', 'Requests require payment verification. A request does not automatically cancel a renewal or guarantee a refund. Any mandatory cancellation or refund rights under applicable law remain in effect. For a store purchase, also use the store’s refund process.'],
    ],
  },
  cookies: {
    title: 'Cookie policy',
    sections: [
      ['Essential storage', 'We use browser storage, IndexedDB and caches for sign-in, guest drafts, theme, consent and offline assets. Tab storage holds temporary state such as age confirmation. Persistent records may remain until removed or cleared. Clearing site data can erase guest work.'],
      ['Optional usage counts', 'With your permission we send event types and export format to our API. The choice stays on this browser until changed or cleared. Changing it stops future optional events and does not remove past totals.'],
      ['External services', 'Google Fonts and document tools may request resources from external servers. Sign-in, speech and payment providers may use cookies or other storage when their services run. Browser settings can restrict these services.'],
    ],
  },
};

export function Policy({ page }: { page: keyof typeof policies }) {
  const { title, sections } = policies[page];
  return (
    <article className="mx-auto max-w-3xl px-5 py-14 text-[var(--ink)]">
      <p className="text-sm font-semibold">ResumeCraft AI</p>
      <h1 className="mt-2 font-display text-4xl">{title}</h1>
      {page === 'cookies' && <CookieChoices settings />}
      {sections.map(([heading, body]) => (
        <section key={heading} className="mt-7">
          <h2 className="text-lg font-semibold">{heading}</h2>
          <p className="mt-2 leading-7 text-[var(--muted)]">{body}</p>
        </section>
      ))}
      <nav aria-label="Support" className="mt-8 flex flex-wrap gap-5 underline">
        <Link to="/contact">Contact ResumeCraft AI</Link>
        <a href="/font-licenses.txt">Font licenses</a>
        <Link to="/contact?request=deletion">Request data deletion</Link>
        <Link to="/contact?request=refund">Request a refund review</Link>
      </nav>
    </article>
  );
}
