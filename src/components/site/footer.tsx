import Link from "next/link";
import type { ReactNode } from "react";
import { InstagramIcon, MailIcon, PhoneIcon } from "@/components/ui/icons";
import { NAV_LINKS, QUOTE_PATH, SITE, phoneHref } from "@/lib/site";

const WEB_LINKS = [
  ...NAV_LINKS.filter((link) => link.label !== "Contacto"),
  { href: QUOTE_PATH, label: "Calculadora" },
];
const LEGAL_LINKS = [
  { href: "/aviso-legal", label: "Aviso legal" },
  { href: "/privacidad", label: "Privacidad" },
  { href: "/cookies", label: "Cookies" },
];

export function Footer() {
  return (
    <footer className="gutter rounded-t-44 bg-inverse pt-20 pb-6 text-white desktop:rounded-t-64 desktop:pt-25">
      <div className="grid grid-cols-2 gap-y-12 tablet:flex tablet:justify-between tablet:gap-8 desktop:gap-15">
        <div className="col-span-2 flex flex-col items-start gap-6 tablet:col-span-1">
          <p className="text-[28px] leading-[1.15] font-medium">{SITE.name}</p>
          <p className="type-body text-on-dark tablet:w-[252px] desktop:w-[380px]">{SITE.description}</p>
          <a
            href={SITE.instagram}
            target="_blank"
            rel="noreferrer"
            aria-label={`${SITE.name} en Instagram`}
            className="flex size-10 items-center justify-center rounded-full bg-inverse-soft text-field transition-colors hover:bg-hover-dark hover:text-white"
          >
            <InstagramIcon />
          </a>
        </div>
        <LinkColumn title="Web" links={WEB_LINKS} />
        <LinkColumn title="Legal" links={LEGAL_LINKS} />
        <div className="col-span-2 flex flex-col gap-6 tablet:col-span-1">
          <h2 className="type-overline">Contacto</h2>
          <ContactLine icon={<MailIcon />} label="Correo" href={`mailto:${SITE.email}`} value={SITE.email} />
          <ContactLine icon={<PhoneIcon />} label="Teléfono" href={phoneHref} value={SITE.phone} />
        </div>
      </div>
      <p className="type-body mt-15 border-t border-line-dark pt-6 pb-6 text-on-dark">
        © {new Date().getFullYear()} {SITE.name}
      </p>
    </footer>
  );
}

function LinkColumn({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div className="flex flex-col gap-6">
      <h2 className="type-overline">{title}</h2>
      <ul className="flex flex-col gap-4">
        {links.map((link) => (
          <li key={link.href} className="flex">
            <Link href={link.href} className="type-label text-link-on-dark transition-colors hover:text-white">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ContactLine({ icon, label, href, value }: { icon: ReactNode; label: string; href: string; value: string }) {
  return (
    <a href={href} className="group type-label flex items-center gap-4">
      <span className="flex w-[30px] shrink-0">{icon}</span>
      <span className="flex flex-col gap-1">
        {label}
        <span className="text-on-dark transition-colors group-hover:text-white">{value}</span>
      </span>
    </a>
  );
}
