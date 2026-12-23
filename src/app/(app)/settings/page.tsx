import { slugify } from "@/lib/slug";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getContext } from "@/lib/context";
import { siteUrl } from "@/lib/config";
import { fmtDateShort, mauDateStr, toUtc, todayStr } from "@/lib/time";
import { DEFAULT_COUNTRY, countryName, isCountry } from "@/lib/countries";
import { COUNTRY_NOTES, holidaysFor, type Holiday } from "@/lib/holidays";
import { fetchPublicHolidays } from "@/lib/holidays-online";
import { isReadableBrand, validBrand } from "@/lib/theme";
import { CountrySelect } from "@/components/CountrySelect";
import { Flag } from "@/components/Flag";
import { Card, Field, PageHeader, SectionTitle, btnDanger, btnSecondary, checkRowCls, inputCls, linkCls } from "@/components/ui";
import { Alerts } from "@/components/Alerts";
import { SubmitButton } from "@/components/SubmitButton";
import { Icon } from "@/components/Icon";
import { UsersSection } from "@/components/UsersSection";
import { BusinessLogo } from "@/components/BusinessLogo";
import { LogoUploader } from "@/components/LogoUploader";
import { BrandColorPicker } from "@/components/BrandColorPicker";
import { LangSwitcher } from "@/components/LangSwitcher";
import { SectionMemory } from "@/components/SectionMemory";
import type { IconName } from "@/components/Icon";
import { LANGS } from "@/lib/i18n";
import { THEME_COOKIE } from "@/lib/theme-pref";
import { addHolidays, loadDemo, resetMyTheme, setMyTheme, removeLogo, resetData, updateAutoConfirm, updateBranding, updateBusiness, uploadLogo } from "./actions";
import { addTimeOff, deleteTimeOff, updateTimeOff } from "../team/actions";
import { getTr } from "@/lib/lang";
import { AlertChannel } from "@/components/AlertChannel";
import { channelOf } from "@/lib/bell";
import { PaymentSettings } from "@/components/PaymentSettings";
import { SitesSettings } from "@/components/SitesSettings";
import { PLAN_NAMES, subscriptionOf } from "@/lib/plan";

const SECTION_KEYS = ["etablissement", "sites", "langue", "apparence", "notifications", "paiements", "reservation", "fermetures", "utilisateurs", "donnees"];

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  return { title: tr("Paramètres") };
}

const TONES: Record<string, { card: string; icon: string; badge: string }> = {
  sites: { card: "from-lime-100 ring-lime-200", icon: "bg-lime-600", badge: "bg-lime-100 text-lime-800" },
  etablissement: { card: "from-sky-100 ring-sky-200", icon: "bg-sky-600", badge: "bg-sky-100 text-sky-800" },
  langue: { card: "from-violet-100 ring-violet-200", icon: "bg-violet-600", badge: "bg-violet-100 text-violet-800" },
  apparence: { card: "from-pink-100 ring-pink-200", icon: "bg-pink-600", badge: "bg-pink-100 text-pink-800" },
  notifications: { card: "from-amber-100 ring-amber-200", icon: "bg-amber-600", badge: "bg-amber-100 text-amber-800" },
  paiements: { card: "from-emerald-100 ring-emerald-200", icon: "bg-emerald-600", badge: "bg-emerald-100 text-emerald-800" },
  reservation: { card: "from-indigo-100 ring-indigo-200", icon: "bg-indigo-600", badge: "bg-indigo-100 text-indigo-800" },
  fermetures: { card: "from-orange-100 ring-orange-200", icon: "bg-orange-600", badge: "bg-orange-100 text-orange-800" },
  utilisateurs: { card: "from-teal-100 ring-teal-200", icon: "bg-teal-600", badge: "bg-teal-100 text-teal-800" },
  donnees: { card: "from-rose-100 ring-rose-200", icon: "bg-rose-600", badge: "bg-rose-100 text-rose-800" },
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sig?: string; ok?: string; year?: string; src?: string; section?: string }>;
}) {
  const tr = await getTr();
  const sp = await searchParams;

  // Après un enregistrement, on revient dans la section où l'on était.
  if (!sp.section && (sp.ok || sp.error)) {
    const last = (await cookies()).get("settings_section")?.value;
    if (last && SECTION_KEYS.includes(last)) {
      const q = new URLSearchParams();
      for (const [k, v] of Object.entries(sp)) if (typeof v === "string") q.set(k, v);
      q.set("section", last);
      redirect(`/settings?${q.toString()}`);
    }
  }
  const { supabase, businessId, business, can, user } = await getContext();
  const isOwner = can("settings.edit"); // modifier la configuration
  const canManageUsers = can("users.manage");
  const canResetData = can("data.reset");
  const link = `${siteUrl()}/book/${business.slug}`;

  const { data } = isOwner
    ? await supabase
    .from("time_off")
    .select("id, starts_at, ends_at, reason")
    .eq("business_id", businessId)
    .is("staff_id", null)
    .gte("ends_at", new Date().toISOString())
    .order("starts_at")
    : { data: [] };
  const closures = (data ?? []) as { id: string; starts_at: string; ends_at: string; reason: string | null }[];

  // Jours fériés : liste intégrée du pays, ou liste officielle cherchée en ligne
  const country = isCountry(business.country) ? business.country : DEFAULT_COUNTRY;
  const today = todayStr();
  const thisYear = Number(today.slice(0, 4));
  const year = Number(sp.year) === thisYear + 1 ? thisYear + 1 : thisYear;
  const online = sp.src === "online";
  let holidays: Holiday[] = [];
  let onlineError: string | null = null;
  if (online) {
    const r = await fetchPublicHolidays(country, year);
    if (r.ok) holidays = r.items;
    else onlineError = r.error;
  } else {
    holidays = holidaysFor(country, year);
  }
  holidays = holidays.filter((h) => h.date >= today);
  const isClosed = (date: string) => {
    const t = toUtc(date, "00:00").getTime();
    return closures.some((o) => new Date(o.starts_at).getTime() <= t && new Date(o.ends_at).getTime() > t);
  };
  const holidayHref = (y: number, src: boolean) => `/settings?section=fermetures&year=${y}${src ? "&src=online" : ""}#feries`;
  const tab = (active: boolean) =>
    `rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
      active ? "bg-brand-700 text-white" : "bg-white text-ink-700 ring-1 ring-inset ring-ink-200 hover:bg-ink-50"
    }`;

  // Tout le monde: langue et couleur. Le reste selon les droits (propriétaire).
  const myColor = (await cookies()).get(THEME_COOKIE)?.value;
  const personalColor = validBrand(myColor) && isReadableBrand(myColor) ? myColor : null;
  const channel = await channelOf((await getContext()).user.id);
  const langLabel = LANGS.find((l) => l.code === tr.lang)?.label ?? "";
  const { count: siteCount } = isOwner ? await supabase.from("locations").select("id", { count: "exact", head: true }).eq("business_id", businessId).eq("active", true) : { count: 0 };
  const cards: { key: string; icon: IconName; title: string; desc: string; badge: string }[] = [
    ...(isOwner
      ? [{ key: "etablissement", icon: "pin" as IconName, title: tr("Établissement"), desc: tr("Nom, adresse et pays."), badge: `${business.name} · ${tr(countryName(country))}` }]
      : []),
    ...(isOwner ? [{ key: "sites", icon: "pin" as IconName, title: tr("Sites"), desc: tr("Vos lieux de travail."), badge: tr("{n} site(s)", { n: siteCount ?? 0 }) }] : []),
    { key: "langue", icon: "globe", title: tr("Langue"), desc: tr("Choisissez la langue de la plateforme."), badge: langLabel },
    isOwner
      ? { key: "apparence", icon: "sparkles", title: tr("Apparence"), desc: tr("Logo, couleur de la plateforme et message d'accueil."), badge: business.logo_url ? tr("Logo ajouté") : tr("Pas de logo") }
      : { key: "apparence", icon: "sparkles", title: tr("Apparence"), desc: tr("Choisissez la couleur de votre affichage."), badge: personalColor ? tr("Couleur personnelle") : tr("Couleur de l'établissement") },
    { key: "notifications", icon: "bell", title: tr("Notifications"), desc: tr("Choisissez comment être prévenu."), badge: channel === "push" ? tr("Sur mon téléphone") : channel === "email" ? tr("Par email") : tr("Non précisé") },
    ...(isOwner ? [{ key: "paiements", icon: "sparkles" as IconName, title: tr("Paiements"), desc: tr("Devise et moyens de paiement."), badge: business.currency ?? "MUR" }] : []),
    ...(isOwner
      ? [
          { key: "reservation", icon: "globe" as IconName, title: tr("Réservation en ligne"), desc: tr("Lien à partager et confirmation automatique."), badge: business.auto_confirm === true ? tr("Confirmation automatique") : tr("Confirmation manuelle") },
          { key: "fermetures", icon: "calendar" as IconName, title: tr("Fermetures"), desc: tr("Jours fériés, vacances et fermetures."), badge: closures.length === 1 ? tr("1 fermeture à venir") : tr("{n} fermetures à venir", { n: closures.length }) },
        ]
      : []),
    ...(canManageUsers
      ? [{ key: "utilisateurs", icon: "users" as IconName, title: tr("Utilisateurs"), desc: tr("Accès de l'équipe à la plateforme."), badge: tr("Propriétaire") }]
      : []),
    ...(canResetData
      ? [{ key: "donnees", icon: "import" as IconName, title: tr("Données"), desc: tr("Données de démonstration et réinitialisation."), badge: tr("Zone sensible") }]
      : []),
  ];
  // Sections regroupées en quelques cartes. Chacune garde ses propres droits d'accès.
  const groups: Record<string, string> = isOwner
    ? { langue: "etablissement", apparence: "etablissement", paiements: "reservation", fermetures: "reservation", donnees: "utilisateurs" }
    : { langue: "notifications", apparence: "notifications" };
  const groupOf = (key: string) => groups[key] ?? key;
  const titles: Record<string, { title: string; desc: string }> = isOwner
    ? {
        etablissement: { title: tr("Établissement"), desc: tr("Informations, langue et apparence.") },
        reservation: { title: tr("Réservation et paiements"), desc: tr("Lien, confirmation, paiements et fermetures.") },
        utilisateurs: { title: tr("Utilisateurs et données"), desc: tr("Accès de l'équipe et données.") },
      }
    : { notifications: { title: tr("Mes préférences"), desc: tr("Notifications, langue et apparence.") } };
  const tiles = [...new Set(cards.map((c) => groupOf(c.key)))].map((key) => {
    const c = cards.find((x) => x.key === key) ?? cards.find((x) => groupOf(x.key) === key)!;
    return { ...c, key, ...titles[key] };
  });
  const section = sp.section && cards.some((c) => c.key === sp.section) ? groupOf(sp.section) : null;
  const current = tiles.find((c) => c.key === section);
  const show = (key: string) => cards.some((c) => c.key === key) && groupOf(key) === section;

  const sub = !section && isOwner ? await subscriptionOf(businessId) : null;

  return (
    <div className="max-w-5xl">
      <PageHeader
        title={current ? current.title : tr("Paramètres")}
        subtitle={current ? current.desc : tr("Choisissez une section pour la modifier.")}
        back={current ? { href: "/settings", label: tr("Paramètres") } : undefined}
      />
      <Alerts error={sp.error} ok={sp.ok} sig={sp.sig} />
      {section ? <SectionMemory section={section} /> : null}
      {show("sites") ? <SitesSettings /> : null}
      {show("etablissement") ? (
        <>
      <Card className="relative z-20 mb-4">
        <SectionTitle title={tr("Informations de l'établissement")} />
        <form action={updateBusiness} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label={tr("Nom")}>
              <input name="name" required defaultValue={business.name} disabled={!isOwner} className={inputCls} />
            </Field>
          </div>
          <Field label={tr("Email")}>
            <input name="email" type="email" defaultValue={business.email ?? ""} disabled={!isOwner} className={inputCls} />
          </Field>
          <Field label={tr("Téléphone")}>
            <input name="phone" defaultValue={business.phone ?? ""} disabled={!isOwner} className={inputCls} />
          </Field>
          <div className="sm:col-span-2">
            <Field label={tr("Adresse")} hint={tr("Affichée sur la page de réservation et dans les emails de rappel.")}>
              <input name="address" defaultValue={business.address ?? ""} disabled={!isOwner} className={inputCls} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label={tr("Pays")} hint={tr("Sert à proposer les jours fériés de votre pays. Changer de pays ne supprime pas les fermetures déjà ajoutées.")}>
              <CountrySelect defaultValue={country} disabled={!isOwner} currency={business.currency ?? "MUR"} />
            </Field>
          </div>
          {isOwner && slugify(business.name) !== business.slug ? (
            <label className="flex items-start gap-2 text-sm text-ink-700 sm:col-span-2">
              <input type="checkbox" name="update_link" defaultChecked className="mt-1" />
              <span className="[overflow-wrap:anywhere]">{tr("Mettre le lien de réservation à jour avec le nom (actuel : {link})", { link })}</span>
            </label>
          ) : null}
          {isOwner ? (
            <div className="sm:col-span-2">
              <SubmitButton className={btnSecondary}>{tr("Enregistrer")}</SubmitButton>
            </div>
          ) : null}
        </form>
      </Card>
        </>
      ) : null}
      {show("langue") ? (
        <Card className="mb-4">
          <SectionTitle title={tr("Langue")} description={tr("Choisissez la langue de la plateforme.")} />
          <LangSwitcher className="gap-2 [&_.fi]:text-3xl" />
        </Card>
      ) : null}
      {show("paiements") && isOwner ? <PaymentSettings /> : null}
      {show("notifications") ? (
        <Card className="mb-4">
          <SectionTitle title={tr("Notifications")} description={tr("Ce choix ne concerne que vous. La cloche affiche les notifications dans les deux cas.")} />
          <AlertChannel inSettings />
        </Card>
      ) : null}
      {show("apparence") && !isOwner ? (
        <Card className="mb-4">
          <SectionTitle
            title={tr("Ma couleur")}
            description={tr("Cette couleur ne change que votre affichage, sur cet appareil. Les autres utilisateurs et vos clients ne la voient pas.")}
          />
          <form action={setMyTheme} className="grid gap-5">
            <BrandColorPicker defaultValue={personalColor ?? business.brand_color} />
            <div className="flex flex-wrap gap-2">
              <SubmitButton className={btnSecondary}>{tr("Enregistrer")}</SubmitButton>
              {personalColor ? (
                <SubmitButton formAction={resetMyTheme} className={btnSecondary}>
                  {tr("Utiliser la couleur de l'établissement")}
                </SubmitButton>
              ) : null}
            </div>
          </form>
        </Card>
      ) : null}
      {show("apparence") && isOwner ? (
        <>
      <Card className="mb-4">
        <SectionTitle
          title={tr("Logo de l'établissement")}
          description={tr("Affiché en haut du menu et sur votre page de réservation. Il est automatiquement réduit à une petite taille.")}
        />
        <div className="flex items-center gap-4">
          <BusinessLogo name={business.name} logoUrl={business.logo_url} className="h-16 w-16" rounded="rounded-2xl" />
          {isOwner ? (
            <form action={uploadLogo} className="min-w-0 flex-1">
              <LogoUploader />
              <div className="mt-3 flex flex-wrap gap-2">
                <SubmitButton className={btnSecondary}>{tr("Enregistrer le logo")}</SubmitButton>
                {business.logo_url ? (
                  <SubmitButton formAction={removeLogo} className={btnDanger}>
                    {tr("Supprimer le logo")}
                  </SubmitButton>
                ) : null}
              </div>
              <p className="mt-2 text-xs text-ink-500">{tr("PNG, JPG ou WebP. Idéal : une image carrée.")}</p>
            </form>
          ) : (
            <p className="text-sm text-ink-500">{tr("Seul le propriétaire peut modifier le logo.")}</p>
          )}
        </div>
      </Card>
      <Card className="mb-4">
        <SectionTitle
          title={tr("Couleur et message d'accueil")}
          description={tr("La couleur s'applique à toute la plateforme, à votre page de réservation et à vos emails de rappel.")}
        />
        {isOwner ? (
          <form action={updateBranding} className="grid gap-5">
            <Field label={tr("Couleur de l'établissement")}>
              <BrandColorPicker defaultValue={business.brand_color} />
            </Field>
            <Field label={tr("Message d'accueil")} hint={tr("Affiché en haut de votre page de réservation (300 caractères maximum). Exemple : « Urgence dentaire : appelez-nous directement. »")}>
              <textarea
                name="welcome_message"
                rows={3}
                maxLength={300}
                defaultValue={business.welcome_message ?? ""}
                className={inputCls}
              />
            </Field>
            <div>
              <SubmitButton className={btnSecondary}>{tr("Enregistrer")}</SubmitButton>
            </div>
          </form>
        ) : (
          <p className="text-sm text-ink-500">{tr("Seul le propriétaire peut modifier l'apparence.")}</p>
        )}
      </Card>
        </>
      ) : null}
      {show("reservation") ? (
        <>
      <Card className="mb-4">
        <SectionTitle title={tr("Lien de réservation en ligne")} description={tr("Partagez ce lien sur vos réseaux sociaux ou sur WhatsApp.")} />
        <input readOnly value={link} aria-label={tr("Lien de réservation")} className={`${inputCls} bg-ink-50 font-medium`} />
        <a href={`/book/${business.slug}`} target="_blank" rel="noopener noreferrer" className={`${linkCls} mt-3 inline-flex items-center gap-1.5 text-sm`}>
          {tr("Ouvrir la page de réservation")}
          <Icon name="external" className="h-3.5 w-3.5" />
        </a>
      </Card>
      <Card className="mb-4">
        <SectionTitle
          title={tr("Confirmation automatique")}
          description={tr("Quand cette option est activée, les réservations faites sur votre page en ligne sont confirmées immédiatement, sans validation de votre part. Le client reçoit un email de confirmation, et vous (ainsi que l'intervenant concerné) recevez un email avec ses coordonnées et un lien vers le rendez-vous. Désactivée, les réservations restent « En attente » jusqu'à ce que vous les confirmiez.")}
        />
        <form action={updateAutoConfirm} className="grid gap-3">
          <label className={`${checkRowCls} items-center`}>
            <input type="checkbox" name="auto_confirm" defaultChecked={business.auto_confirm === true} disabled={!isOwner} />
            {tr("Confirmer automatiquement les réservations en ligne")}
          </label>
          <p className="text-xs text-ink-500">
            {tr("Les rendez-vous sont répartis à tour de rôle entre les intervenants libres quand le client choisit « Peu importe ».")}
          </p>
          {isOwner ? (
            <div>
              <SubmitButton className={btnSecondary}>{tr("Enregistrer")}</SubmitButton>
            </div>
          ) : null}
        </form>
      </Card>
        </>
      ) : null}
      {show("fermetures") ? (
        <>
      <div id="feries" className="scroll-mt-6">
      <Card className="mb-4">
        <SectionTitle
          title={tr("Jours fériés")}
          description={tr("Cochez les jours où vous êtes fermé : ils sont ajoutés aux fermetures ci-dessous, et vous pouvez ensuite les modifier.")}
          action={
            <span className="inline-flex items-center gap-2 rounded-full bg-ink-50 px-3 py-1.5 text-sm font-semibold text-ink-800 ring-1 ring-inset ring-ink-200">
              <Flag code={country} />
              {tr(countryName(country))}
            </span>
          }
        />
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <a href={holidayHref(year, false)} className={tab(!online)}>
            {tr("Liste intégrée")}
          </a>
          <a href={holidayHref(year, true)} className={tab(online)}>
            {tr("Chercher la liste officielle en ligne")}
          </a>
          <span className="mx-1 hidden h-5 w-px bg-ink-200 sm:block" />
          {[thisYear, thisYear + 1].map((y) => (
            <a key={y} href={holidayHref(y, online)} className={tab(y === year)}>
              {y}
            </a>
          ))}
        </div>

        {onlineError ? (
          <p className="mb-3 rounded-xl bg-sun-50 px-4 py-3 text-sm text-sun-700 ring-1 ring-inset ring-sun-200">{onlineError}</p>
        ) : null}

        {holidays.length === 0 && !onlineError ? (
          <p className="text-sm text-ink-500">{tr("Plus aucun jour férié à venir pour {year}.", { year })}</p>
        ) : holidays.length > 0 ? (
          <form action={addHolidays}>
            <ul className="mb-4 divide-y divide-ink-100">
              {holidays.map((h, i) => {
                const done = isClosed(h.date);
                return (
                  <li key={`${h.date}-${i}`} className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 py-2.5 sm:grid-cols-[auto_9.5rem_1fr_auto]">
                    <input
                      type="checkbox"
                      name="pick"
                      value={i}
                      defaultChecked={!done}
                      disabled={done || !isOwner}
                      aria-label={tr("Ajouter {name}", { name: tr(h.name) })}
                      className="h-4 w-4"
                    />
                    <input type="date" name={`d_${i}`} defaultValue={h.date} disabled={done || !isOwner} className={inputCls} />
                    <input
                      name={`r_${i}`}
                      defaultValue={tr(h.name)}
                      maxLength={100}
                      disabled={done || !isOwner}
                      aria-label={tr("Motif")}
                      className={`${inputCls} col-span-2 sm:col-span-1`}
                    />
                    {done ? (
                      <span className="col-span-2 text-xs font-semibold text-brand-700 sm:col-span-1">{tr("Déjà ajouté")}</span>
                    ) : (
                      <span className="hidden sm:block" />
                    )}
                  </li>
                );
              })}
            </ul>
            {COUNTRY_NOTES[country] && !online ? <p className="mb-4 text-xs leading-relaxed text-ink-500">{tr(COUNTRY_NOTES[country])}</p> : null}
            {isOwner ? <SubmitButton className={btnSecondary}>{tr("Ajouter les jours cochés")}</SubmitButton> : null}
          </form>
        ) : null}
      </Card>
      </div>
      <Card className="mb-4">
        <SectionTitle
          title={tr("Fermetures de l'établissement")}
          description={tr("Jours fériés, vacances : plus aucune réservation en ligne sur ces dates.")}
        />
        {closures.length > 0 ? (
          <ul className="mb-5 divide-y divide-ink-100">
            {closures.map((o) => {
              const startDay = mauDateStr(new Date(o.starts_at));
              const endDay = mauDateStr(new Date(new Date(o.ends_at).getTime() - 1));
              return (
                <li key={o.id} className="py-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-ink-900">
                      {startDay === endDay ? (
                        <>Le {fmtDateShort(o.starts_at, tr.lang)}</>
                      ) : (
                        <>
                          {tr("Du {a} au {b}", { a: fmtDateShort(o.starts_at, tr.lang), b: fmtDateShort(new Date(new Date(o.ends_at).getTime() - 1), tr.lang) })}
                        </>
                      )}
                      {o.reason ? <span className="text-ink-500"> · {o.reason}</span> : null}
                    </span>
                    <form action={deleteTimeOff}>
                      <input type="hidden" name="id" value={o.id} />
                      <SubmitButton className={btnDanger}>{tr("Supprimer")}</SubmitButton>
                    </form>
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer list-none text-sm font-semibold text-brand-700 hover:underline [&::-webkit-details-marker]:hidden">
                      {tr("Modifier")}
                    </summary>
                    <form action={updateTimeOff} className="mt-3 grid gap-3 sm:grid-cols-4">
                      <input type="hidden" name="id" value={o.id} />
                      <Field label={tr("Du")}>
                        <input type="date" name="start" required defaultValue={startDay} className={inputCls} />
                      </Field>
                      <Field label={tr("Au (inclus)")}>
                        <input type="date" name="end" defaultValue={endDay} className={inputCls} />
                      </Field>
                      <div className="sm:col-span-2">
                        <Field label={tr("Motif")}>
                          <input name="reason" defaultValue={o.reason ?? ""} maxLength={100} className={inputCls} />
                        </Field>
                      </div>
                      <div className="sm:col-span-4">
                        <SubmitButton className={btnSecondary}>{tr("Enregistrer")}</SubmitButton>
                      </div>
                    </form>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : null}
        <form action={addTimeOff} className="grid gap-4 sm:grid-cols-4">
          <Field label={tr("Du")}>
            <input type="date" name="start" required className={inputCls} />
          </Field>
          <Field label={tr("Au (inclus)")}>
            <input type="date" name="end" className={inputCls} />
          </Field>
          <div className="sm:col-span-2">
            <Field label={tr("Motif")}>
              <input name="reason" placeholder={tr("Fête de fin d'année")} className={inputCls} />
            </Field>
          </div>
          <div className="sm:col-span-4">
            <SubmitButton className={btnSecondary}>{tr("Ajouter une fermeture")}</SubmitButton>
          </div>
        </form>
      </Card>
        </>
      ) : null}
      {show("utilisateurs") ? (
        <>
      {canManageUsers ? <UsersSection businessId={businessId} currentUserId={user.id} /> : null}
        </>
      ) : null}
      {show("donnees") ? (
        <>
      {canResetData ? (
        <Card>
          <SectionTitle
            title={tr("Données de démonstration")}
            description={tr("Remplit un compte vide avec des services, une équipe, des clients et des rendez-vous réalistes pour présenter l'application. Fonctionne uniquement si le compte ne contient encore rien.")}
          />
          <form action={loadDemo} className="flex flex-wrap gap-2">
            <SubmitButton name="kind" value="dentist" className={btnSecondary}>
              {tr("Charger la démo cabinet dentaire")}
            </SubmitButton>
            <SubmitButton name="kind" value="salon" className={btnSecondary}>
              {tr("Charger la démo salon de coiffure")}
            </SubmitButton>
          </form>

          <div className="mt-6 border-t border-ink-100 pt-5">
            <h3 className="text-sm font-semibold text-ink-900">{tr("Réinitialiser les données")}</h3>
            <p className="mt-1 text-sm text-ink-500">
              {tr("Supprime tous les rendez-vous, clients, membres de l'équipe, services et horaires, pour repartir d'un compte vide (et recharger une démo propre). Les fermetures, le logo et les informations de l'établissement sont conservés.")}
              <strong className="font-semibold text-coral-700">{tr(" Action irréversible.")}</strong>
            </p>
            <form action={resetData} className="mt-3 flex flex-wrap items-end gap-3">
              <div className="w-48">
                <Field label={tr("Tapez SUPPRIMER pour confirmer")}>
                  <input name="confirm" required autoComplete="off" placeholder={tr("SUPPRIMER")} className={inputCls} />
                </Field>
              </div>
              <SubmitButton className={btnDanger}>{tr("Réinitialiser")}</SubmitButton>
            </form>
          </div>
        </Card>
      ) : null}
        </>
      ) : null}

      {!section ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tiles.map((c) => (
            <Link
              key={c.key}
              href={`/settings?section=${c.key}`}
              className={`group flex min-h-[13rem] flex-col gap-2.5 rounded-3xl bg-gradient-to-br to-white p-6 ring-1 ${TONES[c.key]?.card} shadow-[0_10px_40px_-18px_color-mix(in_srgb,var(--color-brand-700)_40%,transparent)] transition-transform hover:-translate-y-0.5`}
            >
              <span className={`flex h-11 w-11 items-center justify-center rounded-2xl text-white ${TONES[c.key]?.icon}`}>
                <Icon name={c.icon} className="h-5 w-5" />
              </span>
              <div className="font-display text-lg font-semibold text-ink-900">{c.title}</div>
              <p className="flex-1 text-sm text-ink-600">{c.desc}</p>
              <div className="flex items-center justify-between gap-2">
                <span className={`truncate rounded-full px-3 py-1 text-xs font-semibold ${TONES[c.key]?.badge}`}>{c.badge}</span>
                <Icon name="chevron-right" className="h-4 w-4 shrink-0 text-brand-600 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          ))}
          {isOwner ? (
            <Link
              href="/subscription"
              className="group flex min-h-[13rem] flex-col gap-2.5 rounded-3xl bg-gradient-to-br from-cyan-100 to-white p-6 ring-1 ring-cyan-200 shadow-[0_10px_40px_-18px_color-mix(in_srgb,var(--color-brand-700)_40%,transparent)] transition-transform hover:-translate-y-0.5"
            >
              <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-600 text-2xl">
                💳
              </span>
              <div className="font-display text-lg font-semibold text-ink-900">{tr("Abonnement")}</div>
              <p className="flex-1 text-sm text-ink-600">{tr("Votre offre Elzoa et son paiement.")}</p>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate rounded-full bg-cyan-100 px-3 py-1 text-xs font-semibold text-cyan-800">
                  {tr(sub ? (sub.trial ? "Essai gratuit" : PLAN_NAMES[sub.plan]) : "Abonnement")}
                </span>
                <Icon name="chevron-right" className="h-4 w-4 shrink-0 text-brand-600 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
