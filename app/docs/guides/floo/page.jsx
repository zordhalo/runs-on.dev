import { Section } from '../../../components/Section.jsx';
import { ApplyNote, C, DocTitle, Eyebrow, Lede, Record } from '../../components.jsx';

export const metadata = {
  title: 'Floo',
  description: 'Point name.runs-on.dev at a Floo app with a traffic CNAME and an _acme-challenge certificate CNAME.',
  alternates: { canonical: 'https://runs-on.dev/docs/guides/floo' },
  openGraph: { title: 'Floo · runs-on.dev' },
};

export default function FlooGuide() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Eyebrow>Docs / Guides / Floo</Eyebrow>
      <DocTitle>Floo</DocTitle>
      <Lede>you.runs-on.dev serving a Floo app, over HTTPS, via CNAME.</Lede>

      <Section title="The records">
        <Record path="domains/you.json">{`{
  "records": { "CNAME": "edge.getfloo.com" },
  "subdomains": { "_acme-challenge": { "CNAME": "acme-target.example.com" } }
}`}</Record>
        <p className="text-sm leading-relaxed sm:text-base">
          Floo needs two CNAMEs: the traffic record, which is the same <C>edge.getfloo.com</C>{' '}
          target for every app, and a certificate record at <C>_acme-challenge</C>, one label below
          your name, whose target Floo generates per domain. Replace{' '}
          <C>acme-target.example.com</C> with the exact value Floo prints for your domain; it is a
          stand-in, not a real target. Keep the <C>_acme-challenge</C> record in place after
          activation, since Floo reuses it to renew the certificate.
        </p>
      </Section>

      <Section title="Steps">
        <ApplyNote />

        <ol className="list-decimal space-y-2 pl-6 text-sm leading-relaxed sm:text-base">
          <li>
            Declare the domain in your app&apos;s <C>floo.app.toml</C>, naming the service that
            should answer on it: <C>[domains.&quot;you.runs-on.dev&quot;]</C> with{' '}
            <C>service = &quot;web&quot;</C>.
          </li>
          <li>
            Release the app to prod, since custom domains serve the prod environment, then run{' '}
            <C>floo domains show you.runs-on.dev --app my-app</C> to read the exact certificate
            target Floo expects.
          </li>
          <li>
            Fork <a className="text-(--color-signal) underline" href="https://github.com/zordhalo/runs-on.dev">the registry</a> and
            edit <C>domains/you.json</C> to the records above, with your own certificate target.
          </li>
          <li>Open a pull request. Once merged, both CNAMEs are synced to DNS automatically.</li>
        </ol>
      </Section>

      <Section title="How to tell it worked">
        <p className="text-sm leading-relaxed sm:text-base">
          <C>floo domains watch you.runs-on.dev --app my-app</C> reports activation once both
          records resolve and Floo has issued the certificate. Visiting{' '}
          <C>https://you.runs-on.dev</C> should then serve the app.
        </p>
      </Section>
    </main>
  );
}
