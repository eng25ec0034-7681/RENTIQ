import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata = {
  title: "Terms of Use - RENTIT",
  description: "Rules for using the RENTIT app.",
};

export default function TermsPage() {
  return (
    <div className="flex-1 px-4 py-6 max-w-lg mx-auto w-full" style={{ paddingBottom: "calc(8rem + env(safe-area-inset-bottom))" }}>
      {/* Back link */}
      <div className="mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition min-h-[44px] min-w-[44px]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </Link>
      </div>

      {/* Page heading */}
      <header className="mb-8">
        <h1 className="text-2xl font-black text-white tracking-tight">
          RENTIT: Rules for Using the App
        </h1>
      </header>

      <div className="space-y-8 text-base text-slate-300 leading-relaxed">

        {/* 1 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            1. Who can use RENTIT
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              You must be a real person and give your true details.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Keep your password to yourself. You are responsible for anything done from your account.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Only one account per person.
            </li>
          </ul>
        </section>

        {/* 2 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            2. What you can do here
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Rent items from other students for a fixed number of days.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Print documents through a student Partner.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Send a parcel from a pickup point to a drop point, carried by a student Partner.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              RENTIT only connects you. The students who rent, print or carry are the ones providing the service.
            </li>
          </ul>
        </section>

        {/* 3 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            3. Things you must NOT send, carry or rent
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Alcohol, tobacco, or drugs.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Cash, jewellery, or other valuables.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Weapons, explosives, or dangerous items.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Anything illegal, or anything that belongs to someone else without permission.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Medicines, unless they are in sealed original packaging and you are responsible for them being legal.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Parcels heavier than 5 kg, or anything that does not fit in a backpack.
            </li>
          </ul>
        </section>

        {/* 4 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            4. Be honest and respectful
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Do not give false information or pretend to be someone else.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Do not threaten, insult or harass anyone.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Do not try to cheat the payments, the fee, or the handover code.
            </li>
          </ul>
        </section>

        {/* 5 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            5. Rentals
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Look after the item as if it were yours.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Return it on or before the end date, in the same condition.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Take photos at pickup and at return. Both sides must confirm the condition in the app.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              If you damage or lose the item, you may need to pay for the repair or replacement, unless the photos show the damage was already there.
            </li>
          </ul>
        </section>

        {/* 6 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            6. Print and parcel orders
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Upload only documents you are allowed to print or send.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Your file is deleted 48 hours after the order is completed or cancelled.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              The job is finished only when you give your 4-digit code to the Partner and the Partner enters it.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Check your pickup point and drop point carefully before you confirm.
            </li>
          </ul>
        </section>

        {/* 7 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            7. Payments and fees
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              All prices are in Indian rupees, and you see the total before you order.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              The platform fee is disclosed before ordering on every order.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              You pay the partner directly by cash or UPI at handover. RENTIT does not process or hold payments.
            </li>
          </ul>
        </section>

        {/* 8 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            8. Cancelling
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              You can cancel an order for a full refund before a Partner accepts it.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              After a Partner accepts, cancellation may be reviewed. Cancelling often or without a good reason may lead to a suspension.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Partners who cancel without good reason may also be suspended.
            </li>
          </ul>
        </section>

        {/* 9 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            9. Problems and reports
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              If something goes wrong, use the Report button in the app.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Photos and evidence from handover and return cannot be edited later, so they can be used to settle disputes.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              We may pause an account or order while a report is checked.
            </li>
          </ul>
        </section>

        {/* 10 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            10. Suspension
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              We may suspend or close an account if someone breaks these rules, commits fraud, or puts others at risk.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              You can close your own account at any time.
            </li>
          </ul>
        </section>

        {/* 11 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            11. What RENTIT is not responsible for
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              We do not guarantee that a rental, print or delivery will happen or be perfect.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              RENTIT is not responsible for losses that come from what users do to each other.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Our total responsibility is limited to the platform fee on the order in question.
            </li>
          </ul>
        </section>

        {/* 12 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            12. Your privacy
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Your personal details are handled as described in our Privacy Policy.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Your phone number is shared only when the owner has chosen to share it, and only after the rules in the app are met.
            </li>
          </ul>
        </section>

        {/* 13 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            13. Changes
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              We may update these rules. You will see the new version in the app. If you keep using RENTIT after an update, you accept the new rules.
            </li>
          </ul>
        </section>

        {/* 14 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            14. Which law applies
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              These rules follow the laws of India.
            </li>
          </ul>
        </section>

        {/* 15 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            15. Need help?
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Contact us at support@rentit.in. We will reply within three working days.
            </li>
          </ul>
        </section>

        {/* 16 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            16. Intermediary status
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              RENTIT is an intermediary that provides a platform. It is not a party to any rental, print or delivery agreement, does not take possession of any item, does not inspect or verify listings, and gives no warranty of title, quality, safety or legality of anything listed.
            </li>
          </ul>
        </section>

        {/* 17 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            17. Assumption of risk
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Users meet in person and deal with each other at their own risk. Users are responsible for inspecting items before accepting, for their own safety, and for verifying the identity of the other party.
            </li>
          </ul>
        </section>

        {/* 18 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            18. No guarantee of availability or conduct
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              We do not guarantee that any listing is accurate, that any partner will accept a job, that any user will honour an agreement, or that the service will be uninterrupted.
            </li>
          </ul>
        </section>

        {/* 19 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            19. User responsibility for taxes and law
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Each user is responsible for their own compliance — GST, income tax, TDS, licences — and RENTIT does not withhold, collect or file taxes for any user.
            </li>
          </ul>
        </section>

        {/* 20 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            20. Disputes between users
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Any dispute is between the users concerned. RENTIT may review evidence and propose a resolution, but its decision affects only account access and platform use; it does not determine legal rights. Users agree to raise a dispute through the in-app process and wait thirty days before approaching a court, except where urgent relief is needed.
            </li>
          </ul>
        </section>

        {/* 21 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            21. Content and takedown
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Users own what they upload and grant RENTIT a licence to host and display it. RENTIT may remove any content or listing and suspend any account that is unlawful, infringing, unsafe or reported, without notice.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              A grievance officer is appointed for complaints under the Information Technology Rules — contact support@rentit.in, and we will respond within three working days.
            </li>
          </ul>
        </section>

        {/* 22 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            22. Limitation of liability
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              To the extent permitted by law, RENTIT is not liable for indirect or consequential loss, loss of data, loss of marks or opportunity, or for the acts of any user.
            </li>
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Total aggregate liability for any claim is limited to the platform fee paid on the order concerned or one thousand rupees, whichever is greater. Nothing here limits liability that cannot be limited under Indian law, including fraud or negligence causing injury.
            </li>
          </ul>
        </section>

        {/* 23 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            23. Indemnity
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Users indemnify RENTIT against any claim, loss, penalty or legal cost arising from their use of the app, their breach of these terms, their infringement of another person&apos;s rights, or any item they list, print, send or carry.
            </li>
          </ul>
        </section>

        {/* 24 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            24. File retention
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              Print files are deleted forty-eight hours after an order completes or is cancelled. Users are responsible for keeping their own copy; RENTIT is not liable for a file that has been deleted.
            </li>
          </ul>
        </section>

        {/* 25 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            25. Force majeure
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              RENTIT is not liable for failure caused by events outside its control — network outage, power failure, or a restriction imposed by the University.
            </li>
          </ul>
        </section>

        {/* 26 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            26. Modification and suspension
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              RENTIT may change the service, change these terms, and suspend or close any account at its discretion, with notice where practicable.
            </li>
          </ul>
        </section>

        {/* 27 */}
        <section>
          <h2 className="text-base font-bold text-white mb-3">
            27. General
          </h2>
          <ul className="space-y-2 pl-4">
            <li className="relative before:content-['-'] before:absolute before:-left-4 before:text-slate-500">
              If any provision is unenforceable the rest survives. Failure to enforce is not a waiver. These terms, the Privacy Policy and the order details are the entire agreement. Nothing creates a partnership, employment or agency relationship.
            </li>
          </ul>
        </section>

      </div>
    </div>
  );
}
