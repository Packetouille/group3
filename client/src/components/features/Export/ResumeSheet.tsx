import { Fragment, type CSSProperties, type ReactNode, type Ref } from "react";
import { ptFor } from "../../../hooks/useOnePage";
import type { Template } from "../../../hooks/useResumePreview";
import type { Bullet, ResumeDocument } from "../../../store/api/resumeApi";
import { linkText, monthRange, sectionText } from "../../../utils/format";

// Single-column real text with plain headings, so screening software reads both templates.
const styles: Record<Template, { sheet: string; top: string; heading: string }> = {
  modern: {
    sheet: "font-sans text-ink",
    top: "",
    heading:
      "border-b border-line pb-[calc(2*var(--pt))] text-[length:calc(10*var(--pt))] font-semibold tracking-[0.12em] text-brand uppercase",
  },
  classic: {
    sheet: "font-serif text-black",
    top: "text-center",
    heading:
      "border-b border-black pb-[calc(2*var(--pt))] text-[length:calc(12*var(--pt))] font-semibold [font-variant-caps:small-caps]",
  },
};

interface ResumeSheetProps {
  // From printedResume, so blanks are already left out.
  resume: ResumeDocument;
  template: Template;
  // Body text size in pt; every other size scales with it.
  size: number;
  ref?: Ref<HTMLElement>;
}

// A resume in a template: markup only.
export function ResumeSheet({ resume, template, size, ref }: ResumeSheetProps) {
  const { contact, education, coursework, skills, projects, experience } = resume;
  const style = styles[template];
  return (
    <article
      ref={ref}
      data-template={template}
      style={{ "--pt": ptFor(size) } as CSSProperties}
      className={`bg-white text-[length:calc(10.5*var(--pt))] leading-snug ${style.sheet}`}
    >
      <header className={style.top}>
        {contact.fullName.trim() && (
          <h3 className="text-[length:calc(22*var(--pt))] leading-tight font-semibold">{contact.fullName}</h3>
        )}
        <Joined
          className="mt-[calc(4*var(--pt))] text-[length:calc(9.5*var(--pt))]"
          parts={[
            contact.location,
            contact.email,
            contact.phone,
            ...contact.links.map((link) => <Link key={link.id} url={link.url} />),
          ]}
        />
      </header>

      {(education.length > 0 || coursework.length > 0) && (
        <Section title={sectionText.education} heading={style.heading}>
          {education.map((item) => (
            <Entry
              key={item.id}
              title={item.school}
              when={monthRange(item.startMonth, item.endMonth, item.inProgress ? "expected" : undefined)}
              detail={[[item.degree, item.major].filter((part) => part.trim()).join(" ")]}
            />
          ))}
          {coursework.length > 0 && (
            <p className="mt-[calc(2*var(--pt))]">Coursework: {coursework.map((course) => course.name).join(", ")}</p>
          )}
        </Section>
      )}

      {skills.length > 0 && (
        <Section title={sectionText.skills} heading={style.heading}>
          <p>{skills.map((skill) => skill.name).join(" · ")}</p>
        </Section>
      )}

      {projects.length > 0 && (
        <Section title={sectionText.projects} heading={style.heading}>
          {projects.map((item) => (
            <Entry
              key={item.id}
              title={item.name}
              when={monthRange(item.startMonth, item.endMonth, item.ongoing ? "present" : undefined)}
              detail={[item.technologies.join(", "), item.context, item.url && <Link key="url" url={item.url} />]}
              bullets={item.bullets}
            />
          ))}
        </Section>
      )}

      {experience.length > 0 && (
        <Section title={sectionText.experience} heading={style.heading}>
          {experience.map((item) => (
            <Entry
              key={item.id}
              title={item.title}
              when={monthRange(item.startMonth, item.endMonth, item.current ? "present" : undefined)}
              detail={[item.organization, item.location]}
              bullets={item.bullets}
            />
          ))}
        </Section>
      )}
    </article>
  );
}

interface SectionProps {
  title: string;
  heading: string;
  children: ReactNode;
}

function Section({ title, heading, children }: SectionProps) {
  return (
    <section className="mt-[calc(12*var(--pt))]">
      <h4 className={heading}>{title}</h4>
      <div className="mt-[calc(5*var(--pt))] space-y-[calc(6*var(--pt))]">{children}</div>
    </section>
  );
}

interface EntryProps {
  title: string;
  when: string;
  detail: ReactNode[];
  bullets?: Bullet[];
}

function Entry({ title, when, detail, bullets = [] }: EntryProps) {
  return (
    <div>
      <p className="flex justify-between gap-[calc(12*var(--pt))]">
        <span className="font-semibold">{title}</span>
        {when && <span className="shrink-0">{when}</span>}
      </p>
      <Joined parts={detail} />
      {bullets.length > 0 && (
        <ul className="mt-[calc(2*var(--pt))] list-disc pl-[calc(14*var(--pt))]">
          {bullets.map((bullet) => (
            <li key={bullet.id}>{bullet.text}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface JoinedProps {
  parts: ReactNode[];
  className?: string;
}

// The parts that aren't blank, between dots: "React, SQL · Class project · example.com".
function Joined({ parts, className = "" }: JoinedProps) {
  const shown = parts.filter((part) => (typeof part === "string" ? part.trim() : part));
  if (!shown.length) return null;
  return (
    <p className={`wrap-anywhere ${className}`}>
      {shown.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && " · "}
          {part}
        </Fragment>
      ))}
    </p>
  );
}

function Link({ url }: { url: string }) {
  return (
    <a href={url.trim()} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
      {linkText(url)}
    </a>
  );
}
