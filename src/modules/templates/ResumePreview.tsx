import React, { useEffect } from 'react';
import {
  PhotoShapeOption,
  Resume,
  sanitizeExternalUrl,
  sanitizeHexColor,
  sanitizePhotoUrl,
  SectionKey,
} from '../../types/resume';
import {
  ensureResumeFontsLoaded,
  RESUME_FONT_STACK,
  SPACING_TOKENS,
  TEMPLATE_DEFINITIONS,
} from './templateConfig';
import { getLockedWatermarkAsset } from '../export/watermarkAsset';

interface ResumePreviewProps {
  resume: Resume;
  compactThumbnail?: boolean;
  showWatermark?: boolean;
  className?: string;
  onSectionSelect?: (key: SectionKey) => void;
}

const SIDEBAR_SECTIONS = new Set<SectionKey>([
  'skills',
  'certifications',
  'languages',
  'achievements',
  'references',
]);

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'YN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getPhotoRadius(shape: PhotoShapeOption): string {
  if (shape === 'circle') return '9999px';
  if (shape === 'rounded') return '10px';
  return '2px';
}

export const ResumePreview: React.FC<ResumePreviewProps> = React.memo(({
  resume,
  compactThumbnail = false,
  showWatermark,
  className = '',
  onSectionSelect,
}) => {
  useEffect(() => {
    ensureResumeFontsLoaded();
  }, []);

  const renderFooterWatermark = showWatermark !== undefined ? showWatermark && !compactThumbnail : !compactThumbnail;
  const watermarkAsset = renderFooterWatermark ? getLockedWatermarkAsset() : null;
  const footerWatermarkNode = watermarkAsset ? (
    <footer
      aria-hidden="true"
      className="mt-auto flex justify-end px-6 pt-1.5 pb-2.5 select-none pointer-events-none"
    >
      <img
        src={watermarkAsset.dataUrl}
        alt="ResumeCraft AI"
        draggable={false}
        className="h-4 w-auto max-w-[140px] object-contain opacity-85 select-none pointer-events-none"
      />
    </footer>
  ) : null;

  const tpl = TEMPLATE_DEFINITIONS[resume.templateId] || TEMPLATE_DEFINITIONS.fresher;
  const sp = SPACING_TOKENS[resume.design.spacing] || SPACING_TOKENS.normal;
  const accent = sanitizeHexColor(resume.design.accent, tpl.defaultAccent);
  const baseFontPx = resume.design.fontSize * 1.333;
  const fontFamily = RESUME_FONT_STACK[resume.design.font] || RESUME_FONT_STACK['Plus Jakarta Sans'];

  const headerAlign = resume.design.headerAlign || tpl.headerAlign;
  const bodyAlign = resume.design.bodyAlign || 'left';
  const boldHeadings = resume.design.boldHeadings !== false;
  const boldTitles = resume.design.boldTitles !== false;
  const italicSubtitles = Boolean(resume.design.italicSubtitles);
  const underlineHeadings = Boolean(resume.design.underlineHeadings);
  const showPhoto = resume.design.showPhoto !== undefined ? resume.design.showPhoto : tpl.hasPhoto;
  const photoShape: PhotoShapeOption = resume.design.photoShape || tpl.defaultPhotoShape || 'circle';

  const hidden = new Set(resume.hiddenSections);
  const { content } = resume;
  const { personal } = content;
  const safePhoto = sanitizePhotoUrl(personal.photoUrl);

  const contactBits = [
    personal.email,
    personal.phone,
    personal.location,
    ...personal.links
      .filter((l) => l.label.trim() || l.url.trim())
      .map((l) => l.label.trim() || l.url.replace(/^https?:\/\//, '')),
  ].filter(Boolean);

  const headingWeight = boldHeadings ? 700 : 500;
  const titleWeight = boldTitles ? 600 : 400;
  const textAlignClass = bodyAlign === 'justify' ? 'text-justify' : 'text-left';

  const renderPhotoAvatar = (sizePx = 76, invertedBorder = false) => {
    if (!showPhoto) return null;
    const borderRadius = getPhotoRadius(photoShape);
    if (safePhoto) {
      return (
        <img
          src={safePhoto}
          alt={personal.fullName || 'Profile photo'}
          style={{
            width: sizePx,
            height: sizePx,
            borderRadius,
            objectFit: 'cover',
            border: invertedBorder ? '2px solid rgba(255,255,255,0.85)' : `2px solid ${accent}33`,
            flexShrink: 0,
          }}
        />
      );
    }
    return (
      <div
        aria-label="Profile photo placeholder"
        style={{
          width: sizePx,
          height: sizePx,
          borderRadius,
          backgroundColor: invertedBorder ? 'rgba(255,255,255,0.16)' : `${accent}14`,
          border: invertedBorder ? '1.5px solid rgba(255,255,255,0.45)' : `1.5px solid ${accent}40`,
          color: invertedBorder ? '#FFFFFF' : accent,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 700,
          fontSize: Math.round(sizePx * 0.34),
          letterSpacing: '0.04em',
          flexShrink: 0,
        }}
      >
        {getInitials(personal.fullName)}
      </div>
    );
  };

  const headingTextDecoration = underlineHeadings ? 'underline' : 'none';
  const subtitleStyleClass = italicSubtitles ? 'italic font-normal text-[#454A54]' : 'font-normal text-[#454A54]';
  const interactiveSectionProps = (key: SectionKey) =>
    onSectionSelect
      ? {
          onClick: () => onSectionSelect(key),
          title: 'Click to edit this section',
          className: 'cursor-pointer rounded transition-colors hover:bg-emerald-50/50',
        }
      : {};

  const renderHeading = (title: string, compact = false) => {
    const size = Math.max(9.5, baseFontPx * (compact ? 0.8 : 0.85));
    if (tpl.sectionHeadingStyle === 'small-caps') {
      return (
        <h2
          className="mb-1.5 border-b pb-0.5 tracking-[0.12em] uppercase"
          style={{
            fontSize: `${size}px`,
            fontWeight: headingWeight,
            color: accent,
            borderColor: '#D6D6CE',
            fontFamily,
            textDecoration: headingTextDecoration,
          }}
        >
          {title}
        </h2>
      );
    }
    if (tpl.sectionHeadingStyle === 'uppercase-rule') {
      return (
        <h2
          className="mb-2 border-b-2 pb-1 tracking-[0.09em] uppercase"
          style={{
            fontSize: `${size}px`,
            fontWeight: headingWeight,
            color: accent,
            borderColor: accent,
            fontFamily,
            textDecoration: headingTextDecoration,
          }}
        >
          {title}
        </h2>
      );
    }
    if (tpl.sectionHeadingStyle === 'left-bar') {
      return (
        <h2
          className="mb-2 border-l-[3px] pl-2 tracking-[0.08em] uppercase"
          style={{
            fontSize: `${size}px`,
            fontWeight: headingWeight,
            color: accent,
            borderColor: accent,
            fontFamily,
            textDecoration: headingTextDecoration,
          }}
        >
          {title}
        </h2>
      );
    }
    if (tpl.sectionHeadingStyle === 'boxed') {
      return (
        <h2
          className="mb-2 border-y py-1 tracking-[0.11em] uppercase"
          style={{
            fontSize: `${size}px`,
            fontWeight: headingWeight,
            color: accent,
            borderColor: `${accent}55`,
            fontFamily,
            textDecoration: headingTextDecoration,
          }}
        >
          {title}
        </h2>
      );
    }
    if (tpl.sectionHeadingStyle === 'subtle-bg') {
      return (
        <h2
          className="mb-2 rounded-sm px-2 py-0.5 tracking-[0.08em] uppercase"
          style={{
            fontSize: `${size}px`,
            fontWeight: headingWeight,
            color: accent,
            backgroundColor: `${accent}12`,
            fontFamily,
            textDecoration: headingTextDecoration,
          }}
        >
          {title}
        </h2>
      );
    }
    return (
      <div className="mb-2 flex items-center gap-2.5">
        <h2
          className="shrink-0 tracking-[0.06em] uppercase"
          style={{
            fontSize: `${size}px`,
            fontWeight: headingWeight,
            color: accent,
            fontFamily,
            textDecoration: headingTextDecoration,
          }}
        >
          {title}
        </h2>
        <div className="h-px flex-1 bg-[#DEDED6]" />
      </div>
    );
  };

  const renderSection = (key: SectionKey, inSidebar = false) => {
    if (hidden.has(key) || key === 'personal') return null;

    if (key === 'summary') {
      if (!content.summary?.trim()) return null;
      return (
        <section key={key} style={{ marginTop: sp.sectionGapPx }} {...interactiveSectionProps(key)}>
          {renderHeading('Summary', inSidebar)}
          <p className={`text-[#262930] ${textAlignClass}`} style={{ lineHeight: sp.lineHeight }}>
            {content.summary}
          </p>
        </section>
      );
    }

    if (key === 'experience' || key === 'internships' || key === 'research') {
      const items = content[key];
      if (!items.length) return null;
      const label =
        key === 'experience' ? 'Experience' : key === 'internships' ? 'Internships' : 'Research Experience';
      return (
        <section key={key} style={{ marginTop: sp.sectionGapPx }} {...interactiveSectionProps(key)}>
          {renderHeading(label, inSidebar)}
          <div className="flex flex-col" style={{ gap: sp.itemGapPx }}>
            {items.map((item) => (
              <div key={item.id}>
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0 flex-1 text-[#14161A]" style={{ fontWeight: titleWeight }}>
                    {item.role || 'Role'}
                    {item.org ? <span className={subtitleStyleClass}> · {item.org}</span> : null}
                    {item.location ? (
                      <span className="font-normal text-[#626875]"> ({item.location})</span>
                    ) : null}
                  </div>
                  <div className="shrink-0 whitespace-nowrap text-right text-[0.86em] text-[#565B66] tabular-nums">
                    {[item.start, item.current ? 'Present' : item.end].filter(Boolean).join(' – ')}
                  </div>
                </div>
                {item.bullets.length > 0 && (
                  <ul
                    className={`mt-1 list-disc pl-4 text-[#262930] ${textAlignClass}`}
                    style={{ lineHeight: sp.lineHeight }}
                  >
                    {item.bullets
                      .filter((b) => b.text.trim())
                      .map((b) => (
                        <li key={b.id} style={{ marginBottom: sp.bulletGapPx }}>
                          {b.text}
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (key === 'education') {
      if (!content.education.length) return null;
      return (
        <section key={key} style={{ marginTop: sp.sectionGapPx }} {...interactiveSectionProps(key)}>
          {renderHeading('Education', inSidebar)}
          <div className="flex flex-col" style={{ gap: sp.itemGapPx }}>
            {content.education.map((edu) => (
              <div key={edu.id}>
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0 flex-1 text-[#14161A]" style={{ fontWeight: titleWeight }}>
                    {edu.degree || 'Degree'}
                    {edu.school ? <span className={subtitleStyleClass}> · {edu.school}</span> : null}
                  </div>
                  <div className="shrink-0 whitespace-nowrap text-right text-[0.86em] text-[#565B66] tabular-nums">
                    {[edu.start, edu.end].filter(Boolean).join(' – ')}
                  </div>
                </div>
                {edu.grade && (
                  <div className="mt-0.5 text-[0.9em] text-[#454A54]">Grade: {edu.grade}</div>
                )}
                {edu.bullets.length > 0 && (
                  <ul
                    className={`mt-1 list-disc pl-4 text-[#262930] ${textAlignClass}`}
                    style={{ lineHeight: sp.lineHeight }}
                  >
                    {edu.bullets
                      .filter((b) => b.text.trim())
                      .map((b) => (
                        <li key={b.id} style={{ marginBottom: sp.bulletGapPx }}>
                          {b.text}
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (key === 'projects') {
      if (!content.projects.length) return null;
      return (
        <section key={key} style={{ marginTop: sp.sectionGapPx }} {...interactiveSectionProps(key)}>
          {renderHeading('Projects', inSidebar)}
          <div className="flex flex-col" style={{ gap: sp.itemGapPx }}>
            {content.projects.map((proj) => {
              const safeHref = sanitizeExternalUrl(proj.link);
              return (
                <div key={proj.id}>
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0 flex-1 text-[#14161A]" style={{ fontWeight: titleWeight }}>
                      {proj.name || 'Project'}
                      {proj.role ? <span className={subtitleStyleClass}> · {proj.role}</span> : null}
                      {safeHref && (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-2 text-[0.85em] font-normal underline"
                          style={{ color: accent }}
                        >
                          {proj.link?.replace(/^https?:\/\//, '')}
                        </a>
                      )}
                    </div>
                    {proj.date && (
                      <div className="shrink-0 whitespace-nowrap text-right text-[0.86em] text-[#565B66] tabular-nums">
                        {proj.date}
                      </div>
                    )}
                  </div>
                  {proj.bullets.length > 0 && (
                    <ul
                      className={`mt-1 list-disc pl-4 text-[#262930] ${textAlignClass}`}
                      style={{ lineHeight: sp.lineHeight }}
                    >
                      {proj.bullets
                        .filter((b) => b.text.trim())
                        .map((b) => (
                          <li key={b.id} style={{ marginBottom: sp.bulletGapPx }}>
                            {b.text}
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    if (key === 'skills') {
      const validGroups = content.skills.filter((g) => g.group.trim() || g.items.length > 0);
      if (!validGroups.length) return null;
      return (
        <section key={key} style={{ marginTop: sp.sectionGapPx }} {...interactiveSectionProps(key)}>
          {renderHeading('Skills', inSidebar)}
          <div className="flex flex-col gap-1 text-[#262930]" style={{ lineHeight: sp.lineHeight }}>
            {validGroups.map((g) => (
              <div key={g.id}>
                {g.group ? (
                  <span className="text-[#14161A]" style={{ fontWeight: titleWeight }}>
                    {g.group}:{' '}
                  </span>
                ) : null}
                <span>{g.items.filter(Boolean).join(', ')}</span>
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (key === 'certifications') {
      if (!content.certifications.length) return null;
      return (
        <section key={key} style={{ marginTop: sp.sectionGapPx }} {...interactiveSectionProps(key)}>
          {renderHeading('Certifications', inSidebar)}
          <div className="flex flex-col" style={{ gap: Math.max(4, sp.itemGapPx - 3) }}>
            {content.certifications.map((cert) => (
              <div
                key={cert.id}
                className={inSidebar ? 'flex flex-col gap-0.5' : 'flex items-baseline justify-between gap-3'}
              >
                <div className="min-w-0 flex-1">
                  <span className="text-[#14161A]" style={{ fontWeight: titleWeight }}>
                    {cert.name}
                  </span>
                  {cert.issuer ? <span className={subtitleStyleClass}> · {cert.issuer}</span> : null}
                  {cert.credentialId ? (
                    <span className="text-[0.88em] text-[#626875]"> ({cert.credentialId})</span>
                  ) : null}
                </div>
                {cert.date && (
                  <div className="shrink-0 whitespace-nowrap text-[0.85em] text-[#565B66] tabular-nums">
                    {cert.date}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (
      key === 'achievements' ||
      key === 'languages' ||
      key === 'publications' ||
      key === 'references'
    ) {
      const list = content[key];
      if (!list.length) return null;
      const titles: Record<string, string> = {
        achievements: 'Achievements',
        languages: 'Languages',
        publications: 'Publications',
        references: 'References',
      };
      return (
        <section key={key} style={{ marginTop: sp.sectionGapPx }} {...interactiveSectionProps(key)}>
          {renderHeading(titles[key], inSidebar)}
          <div className="flex flex-col" style={{ gap: Math.max(4, sp.itemGapPx - 3) }}>
            {list.map((item) => (
              <div key={item.id}>
                <div className={inSidebar ? 'flex flex-col gap-0.5' : 'flex items-baseline justify-between gap-3'}>
                  <div className="min-w-0 flex-1">
                    <span className="text-[#14161A]" style={{ fontWeight: titleWeight }}>
                      {item.title}
                    </span>
                    {item.subtitle ? <span className={subtitleStyleClass}> · {item.subtitle}</span> : null}
                  </div>
                  {item.date && (
                    <div className="shrink-0 whitespace-nowrap text-[0.85em] text-[#565B66] tabular-nums">
                      {item.date}
                    </div>
                  )}
                </div>
                {item.details && (
                  <p className={`mt-0.5 text-[#262930] ${textAlignClass}`} style={{ lineHeight: sp.lineHeight }}>
                    {item.details}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (key === 'custom') {
      if (!content.custom.length) return null;
      return (
        <React.Fragment key={key}>
          {content.custom.map((sec) => (
            <section key={sec.id} style={{ marginTop: sp.sectionGapPx }} {...interactiveSectionProps(key)}>
              {renderHeading(sec.title || 'Additional Information', inSidebar)}
              <ul
                className={`list-disc pl-4 text-[#262930] ${textAlignClass}`}
                style={{ lineHeight: sp.lineHeight }}
              >
                {sec.bullets
                  .filter((b) => b.text.trim())
                  .map((b) => (
                    <li key={b.id} style={{ marginBottom: sp.bulletGapPx }}>
                      {b.text}
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </React.Fragment>
      );
    }

    return null;
  };

  const paperAspect =
    resume.design.paperSize === 'LETTER' ? 'min-h-[1056px] w-[816px]' : 'min-h-[1123px] w-[794px]';

  const headerAlignClass =
    headerAlign === 'center' ? 'text-center' : headerAlign === 'right' ? 'text-right' : 'text-left';
  const contactJustifyClass =
    headerAlign === 'center' ? 'justify-center' : headerAlign === 'right' ? 'justify-end' : 'justify-start';

  // ── SIDEBAR LAYOUTS (sidebar-left / sidebar-right) ────────────────────────
  if (tpl.layout === 'sidebar-left' || tpl.layout === 'sidebar-right') {
    const isLeft = tpl.layout === 'sidebar-left';
    const sidebarKeys = resume.sectionOrder.filter((k) => k !== 'personal' && SIDEBAR_SECTIONS.has(k));
    const mainKeys = resume.sectionOrder.filter((k) => k !== 'personal' && !SIDEBAR_SECTIONS.has(k));

    const sidebarNode = (
      <aside
        className="w-[31%] shrink-0"
        style={{
          backgroundColor: `${accent}0D`,
          padding: compactThumbnail ? '14px' : `${Math.max(22, sp.pagePaddingPx - 8)}px`,
          borderRight: isLeft ? `1px solid ${accent}24` : undefined,
          borderLeft: !isLeft ? `1px solid ${accent}24` : undefined,
        }}
      >
        {showPhoto && (
          <div className="mb-4 flex justify-center">
            {renderPhotoAvatar(compactThumbnail ? 58 : 88, false)}
          </div>
        )}

        <div className={showPhoto ? 'text-center' : headerAlignClass}>
          <h1
            className="tracking-tight text-[#14161A]"
            style={{
              fontSize: `${Math.round(baseFontPx * 1.5)}px`,
              fontWeight: boldHeadings ? 700 : 600,
              fontFamily,
              lineHeight: 1.15,
            }}
          >
            {personal.fullName.trim() || 'Your Full Name'}
          </h1>
          {personal.headline?.trim() && (
            <p className="mt-1 font-medium" style={{ color: accent, fontSize: `${baseFontPx * 0.92}px` }}>
              {personal.headline}
            </p>
          )}
        </div>

        {contactBits.length > 0 && (
          <div className="mt-4 border-t border-[#DEDED6] pt-3">
            <div
              className="mb-1.5 tracking-[0.09em] uppercase"
              style={{
                fontSize: `${Math.max(9, baseFontPx * 0.78)}px`,
                fontWeight: headingWeight,
                color: accent,
              }}
            >
              Contact
            </div>
            <div className="space-y-1 text-[0.86em] break-words text-[#3F4450]">
              {contactBits.map((bit, i) => (
                <div key={`${bit}_${i}`}>{bit}</div>
              ))}
            </div>
          </div>
        )}

        <div>{sidebarKeys.map((k) => renderSection(k, true))}</div>
      </aside>
    );

    const mainNode = (
      <div
        className="min-w-0 flex-1"
        style={{
          padding: compactThumbnail ? '14px' : `${sp.pagePaddingPx}px`,
        }}
      >
        <div className="[&>section:first-child]:!mt-0">
          {mainKeys.map((k) => renderSection(k, false))}
        </div>
      </div>
    );

    return (
      <article
        className={`print-only-sheet preview-contain flex flex-col bg-white text-[#14161A] ${
          compactThumbnail ? 'w-full' : paperAspect
        } ${className}`}
        style={{
          fontFamily,
          fontSize: `${baseFontPx}px`,
        }}
      >
        <div className="flex flex-1">
          {isLeft ? (
            <>
              {sidebarNode}
              {mainNode}
            </>
          ) : (
            <>
              {mainNode}
              {sidebarNode}
            </>
          )}
        </div>
        {footerWatermarkNode}
      </article>
    );
  }

  // ── BANNER-TOP LAYOUT ─────────────────────────────────────────────────────
  if (tpl.layout === 'banner-top') {
    return (
      <article
        className={`print-only-sheet preview-contain flex flex-col bg-white text-[#14161A] ${
          compactThumbnail ? 'w-full' : paperAspect
        } ${className}`}
        style={{
          fontFamily,
          fontSize: `${baseFontPx}px`,
        }}
      >
        <header
          style={{
            backgroundColor: accent,
            color: '#FFFFFF',
            padding: compactThumbnail ? '16px 18px' : `${Math.max(22, sp.pagePaddingPx - 8)}px ${sp.pagePaddingPx}px`,
          }}
        >
          <div
            className={`flex items-center gap-5 ${
              tpl.photoPosition === 'right' ? 'flex-row-reverse justify-between' : 'flex-row'
            }`}
          >
            {showPhoto && renderPhotoAvatar(compactThumbnail ? 54 : 76, true)}
            <div className={`min-w-0 flex-1 ${headerAlignClass}`}>
              <h1
                className="tracking-tight text-white"
                style={{
                  fontSize: `${Math.round(baseFontPx * 1.95)}px`,
                  fontWeight: boldHeadings ? 700 : 600,
                  fontFamily,
                  lineHeight: 1.15,
                }}
              >
                {personal.fullName.trim() || 'Your Full Name'}
              </h1>
              {personal.headline?.trim() && (
                <p className="mt-1 text-white/90" style={{ fontSize: `${baseFontPx * 1.05}px` }}>
                  {personal.headline}
                </p>
              )}
              {contactBits.length > 0 && (
                <div
                  className={`mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.88em] text-white/85 ${contactJustifyClass}`}
                >
                  {contactBits.map((bit, idx) => (
                    <React.Fragment key={`${bit}_${idx}`}>
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span>{bit}</span>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>

        <div
          className="flex-1"
          style={{
            padding: compactThumbnail ? '14px 18px 18px' : `${Math.max(18, sp.pagePaddingPx - 12)}px ${sp.pagePaddingPx}px ${sp.pagePaddingPx}px`,
          }}
        >
          <div className="[&>section:first-child]:!mt-0">
            {resume.sectionOrder.map((sectionKey) => renderSection(sectionKey))}
          </div>
        </div>
        {footerWatermarkNode}
      </article>
    );
  }

  // ── SINGLE / SPLIT-HEADER / COMPACT-GRID LAYOUTS ──────────────────────────
  const isSplitHeader = tpl.layout === 'split-header';
  const photoOnTop = showPhoto && (tpl.photoPosition === 'top' || headerAlign === 'center');
  const photoOnLeft = showPhoto && !photoOnTop && tpl.photoPosition === 'left';
  const photoOnRight = showPhoto && !photoOnTop && !photoOnLeft;

  return (
    <article
      className={`print-only-sheet preview-contain flex flex-col bg-white text-[#14161A] ${
        compactThumbnail ? 'w-full' : paperAspect
      } ${className}`}
      style={{
        fontFamily,
        fontSize: `${baseFontPx}px`,
        padding: compactThumbnail
          ? '18px'
          : `${sp.pagePaddingPx}px ${sp.pagePaddingPx}px ${watermarkAsset ? Math.max(10, sp.pagePaddingPx - 14) : sp.pagePaddingPx}px`,
      }}
    >
      <div className="flex-1">
        <header
          className={`${
            tpl.headerBottomBorder === 'strong'
              ? 'border-b-2 pb-3'
              : tpl.headerBottomBorder === 'thin'
                ? 'border-b pb-3'
                : 'pb-2'
          }`}
          style={{
            borderColor: tpl.headerBottomBorder === 'strong' ? accent : '#DEDED6',
          }}
        >
          {photoOnTop ? (
            <div className={`flex flex-col ${headerAlign === 'center' ? 'items-center text-center' : headerAlign === 'right' ? 'items-end text-right' : 'items-start text-left'}`}>
              <div className="mb-2.5">{renderPhotoAvatar(compactThumbnail ? 54 : 74, false)}</div>
              <h1
                className="tracking-tight text-[#14161A]"
                style={{
                  fontSize: `${Math.round(baseFontPx * 1.9)}px`,
                  fontWeight: boldHeadings ? 700 : 600,
                  fontFamily,
                  lineHeight: 1.15,
                }}
              >
                {personal.fullName.trim() || 'Your Full Name'}
              </h1>
              {personal.headline?.trim() && (
                <p className="mt-1 font-medium" style={{ color: accent, fontSize: `${baseFontPx * 1.04}px` }}>
                  {personal.headline}
                </p>
              )}
              {contactBits.length > 0 && (
                <div
                  className={`mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.9em] text-[#454A54] ${contactJustifyClass}`}
                >
                  {contactBits.map((bit, idx) => (
                    <React.Fragment key={`${bit}_${idx}`}>
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span>{bit}</span>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          ) : isSplitHeader && !showPhoto ? (
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-0 flex-1">
                <h1
                  className="tracking-tight text-[#14161A]"
                  style={{
                    fontSize: `${Math.round(baseFontPx * 1.9)}px`,
                    fontWeight: boldHeadings ? 700 : 600,
                    fontFamily,
                    lineHeight: 1.12,
                  }}
                >
                  {personal.fullName.trim() || 'Your Full Name'}
                </h1>
                {personal.headline?.trim() && (
                  <p className="mt-1 font-medium" style={{ color: accent, fontSize: `${baseFontPx * 1.02}px` }}>
                    {personal.headline}
                  </p>
                )}
              </div>
              {contactBits.length > 0 && (
                <div className="text-right text-[0.88em] leading-snug text-[#454A54]">
                  {contactBits.map((bit, idx) => (
                    <div key={`${bit}_${idx}`}>{bit}</div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4">
              {photoOnLeft && renderPhotoAvatar(compactThumbnail ? 54 : 74, false)}
              <div className={`min-w-0 flex-1 ${headerAlignClass}`}>
                <h1
                  className="tracking-tight text-[#14161A]"
                  style={{
                    fontSize: `${Math.round(baseFontPx * 1.95)}px`,
                    fontWeight: boldHeadings ? 700 : 600,
                    fontFamily,
                    lineHeight: 1.15,
                  }}
                >
                  {personal.fullName.trim() || 'Your Full Name'}
                </h1>
                {personal.headline?.trim() && (
                  <p className="mt-1 font-medium" style={{ color: accent, fontSize: `${baseFontPx * 1.05}px` }}>
                    {personal.headline}
                  </p>
                )}
                {contactBits.length > 0 && (
                  <div
                    className={`mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.9em] text-[#454A54] ${contactJustifyClass}`}
                  >
                    {contactBits.map((bit, idx) => (
                      <React.Fragment key={`${bit}_${idx}`}>
                        {idx > 0 && <span aria-hidden="true">·</span>}
                        <span>{bit}</span>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
              {photoOnRight && renderPhotoAvatar(compactThumbnail ? 54 : 74, false)}
            </div>
          )}
        </header>

        <div>{resume.sectionOrder.map((sectionKey) => renderSection(sectionKey))}</div>
      </div>
      {footerWatermarkNode}
    </article>
  );
});
ResumePreview.displayName = 'ResumePreview';
