import { Resume, sanitizeExternalUrl, sanitizeHexColor } from '../../types/resume';
import { RESUME_FONT_STACK, TEMPLATE_DEFINITIONS } from '../templates/templateConfig';
import { getContactBits, safeFileName, triggerDownload } from './exportHelpers';
import {
  type ExportWatermarkOptions,
  getLockedWatermarkAsset,
  WATERMARK_TEXT,
} from './watermarkAsset';

export function generateResumePlainText(
  resume: Resume,
  options?: ExportWatermarkOptions
): string {
  const includeWatermark = options?.includeWatermark !== false;
  const hidden = new Set(resume.hiddenSections);
  const { content } = resume;
  const { personal } = content;
  const lines: string[] = [];

  lines.push((personal.fullName.trim() || 'YOUR FULL NAME').toUpperCase());
  if (personal.headline?.trim()) lines.push(personal.headline.trim());
  const contactBits = getContactBits(resume);
  if (contactBits.length) lines.push(contactBits.join(' | '));
  lines.push('========================================================================');

  const pushHeader = (title: string) => {
    lines.push('');
    lines.push(title.toUpperCase());
    lines.push('------------------------------------------------------------------------');
  };

  for (const key of resume.sectionOrder) {
    if (hidden.has(key) || key === 'personal') continue;

    if (key === 'summary' && content.summary?.trim()) {
      pushHeader('Summary');
      lines.push(content.summary.trim());
    } else if (key === 'experience' || key === 'internships' || key === 'research') {
      const items = content[key];
      if (!items.length) continue;
      pushHeader(key === 'experience' ? 'Experience' : key === 'internships' ? 'Internships' : 'Research Experience');
      items.forEach((item, idx) => {
        if (idx > 0) lines.push('');
        const dateStr = [item.start, item.current ? 'Present' : item.end].filter(Boolean).join(' - ');
        const headerParts = [
          item.role || 'Role',
          item.org ? `| ${item.org}` : '',
          item.location ? `(${item.location})` : '',
          dateStr ? `[${dateStr}]` : '',
        ].filter(Boolean);
        lines.push(headerParts.join(' '));
        item.bullets.filter((b) => b.text.trim()).forEach((b) => lines.push(`  - ${b.text.trim()}`));
      });
    } else if (key === 'education' && content.education.length) {
      pushHeader('Education');
      content.education.forEach((edu, idx) => {
        if (idx > 0) lines.push('');
        const dateStr = [edu.start, edu.end].filter(Boolean).join(' - ');
        const parts = [edu.degree || 'Degree', edu.school ? `| ${edu.school}` : '', dateStr ? `[${dateStr}]` : ''].filter(Boolean);
        lines.push(parts.join(' '));
        if (edu.grade) lines.push(`  Grade: ${edu.grade}`);
        edu.bullets.filter((b) => b.text.trim()).forEach((b) => lines.push(`  - ${b.text.trim()}`));
      });
    } else if (key === 'projects' && content.projects.length) {
      pushHeader('Projects');
      content.projects.forEach((proj, idx) => {
        if (idx > 0) lines.push('');
        const parts = [proj.name || 'Project', proj.role ? `| ${proj.role}` : '', proj.date ? `[${proj.date}]` : ''].filter(Boolean);
        lines.push(parts.join(' '));
        if (proj.link) lines.push(`  Link: ${proj.link}`);
        proj.bullets.filter((b) => b.text.trim()).forEach((b) => lines.push(`  - ${b.text.trim()}`));
      });
    } else if (key === 'skills') {
      const groups = content.skills.filter((g) => g.group.trim() || g.items.length > 0);
      if (!groups.length) continue;
      pushHeader('Skills');
      groups.forEach((g) => {
        const prefix = g.group ? `${g.group}: ` : '';
        lines.push(`${prefix}${g.items.filter(Boolean).join(', ')}`);
      });
    } else if (key === 'certifications' && content.certifications.length) {
      pushHeader('Certifications');
      content.certifications.forEach((c) => {
        const parts = [c.name, c.issuer ? `- ${c.issuer}` : '', c.date ? `[${c.date}]` : '', c.credentialId ? `(ID: ${c.credentialId})` : ''].filter(Boolean);
        lines.push(`- ${parts.join(' ')}`);
      });
    } else if (key === 'achievements' || key === 'languages' || key === 'publications' || key === 'references') {
      const list = content[key];
      if (!list.length) continue;
      pushHeader(key);
      list.forEach((item) => {
        const parts = [item.title, item.subtitle ? `- ${item.subtitle}` : '', item.date ? `[${item.date}]` : ''].filter(Boolean);
        lines.push(`- ${parts.join(' ')}`);
        if (item.details) lines.push(`  ${item.details.trim()}`);
      });
    } else if (key === 'custom' && content.custom.length) {
      content.custom.forEach((sec) => {
        pushHeader(sec.title || 'Additional Information');
        sec.bullets.filter((b) => b.text.trim()).forEach((b) => lines.push(`  - ${b.text.trim()}`));
      });
    }
  }

  if (includeWatermark) {
    lines.push('');
    lines.push('========================================================================');
    lines.push(WATERMARK_TEXT);
  }

  return `${lines.join('\n').trim()}\n`;
}

export async function exportResumeToTxt(
  resume: Resume,
  options?: ExportWatermarkOptions
): Promise<void> {
  const text = generateResumePlainText(resume, options);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, safeFileName(resume.title, 'txt'));
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateResumeHtml(
  resume: Resume,
  options?: ExportWatermarkOptions
): string {
  const includeWatermark = options?.includeWatermark !== false;
  const watermarkAsset = includeWatermark ? getLockedWatermarkAsset() : null;
  const tpl = TEMPLATE_DEFINITIONS[resume.templateId] || TEMPLATE_DEFINITIONS.fresher;
  const accent = sanitizeHexColor(resume.design.accent, tpl.defaultAccent);
  const hidden = new Set(resume.hiddenSections);
  const { content } = resume;
  const { personal } = content;
  const contactHtmlParts: string[] = [
    personal.email ? escapeHtml(personal.email) : '',
    personal.phone ? escapeHtml(personal.phone) : '',
    personal.location ? escapeHtml(personal.location) : '',
    ...personal.links
      .filter((l) => l.label.trim() || l.url.trim())
      .map((l) => {
        const display = escapeHtml(l.label.trim() || l.url.replace(/^https?:\/\//, ''));
        const safeHref = l.url.trim() ? sanitizeExternalUrl(l.url) : null;
        if (l.url.trim() && !safeHref) return '';
        return safeHref
          ? `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" style="color:${accent};text-decoration:none;">${display}</a>`
          : display;
      }),
  ].filter(Boolean);
  const fontCss = RESUME_FONT_STACK[resume.design.font] || RESUME_FONT_STACK['Plus Jakarta Sans'];
  const basePt = Math.max(8.5, Math.min(12.5, resume.design.fontSize || 10));
  const headerAlign = resume.design.headerAlign || tpl.headerAlign;
  const bodyAlign = resume.design.bodyAlign || 'left';
  const boldHeadings = resume.design.boldHeadings !== false;
  const boldTitles = resume.design.boldTitles !== false;
  const italicSubtitles = Boolean(resume.design.italicSubtitles);
  const underlineHeadings = Boolean(resume.design.underlineHeadings);

  const headingHtml = (label: string) =>
    `<h2 style="font-size:${(basePt * 0.92).toFixed(1)}pt;font-weight:${boldHeadings ? 700 : 500};color:${accent};text-transform:uppercase;letter-spacing:0.08em;border-bottom:1.5px solid ${accent};padding-bottom:3px;margin:18px 0 8px;${underlineHeadings ? 'text-decoration:underline;' : ''}">${escapeHtml(label)}</h2>`;

  const subStyle = italicSubtitles
    ? 'font-style:italic;color:#454A54;font-weight:400;'
    : 'color:#454A54;font-weight:400;';
  const titleStyle = `font-weight:${boldTitles ? 600 : 400};color:#14161A;`;

  const parts: string[] = [];
  for (const key of resume.sectionOrder) {
    if (hidden.has(key) || key === 'personal') continue;
    if (key === 'summary' && content.summary?.trim()) {
      parts.push(`<section>${headingHtml('Summary')}<p style="margin:0;text-align:${bodyAlign};">${escapeHtml(content.summary.trim())}</p></section>`);
    } else if (key === 'experience' || key === 'internships' || key === 'research') {
      const items = content[key];
      if (!items.length) continue;
      const label = key === 'experience' ? 'Experience' : key === 'internships' ? 'Internships' : 'Research Experience';
      const rows = items
        .map((it) => {
          const dates = [it.start, it.current ? 'Present' : it.end].filter(Boolean).join(' – ');
          const bullets = it.bullets.filter((b) => b.text.trim()).map((b) => `<li style="margin-bottom:3px;text-align:${bodyAlign};">${escapeHtml(b.text.trim())}</li>`).join('');
          return `<div style="margin-bottom:10px;"><div style="display:flex;justify-content:space-between;gap:12px;"><div><span style="${titleStyle}">${escapeHtml(it.role || 'Role')}</span>${it.org ? `<span style="${subStyle}"> · ${escapeHtml(it.org)}</span>` : ''}${it.location ? `<span style="color:#626875;"> (${escapeHtml(it.location)})</span>` : ''}</div><div style="color:#565B66;white-space:nowrap;font-size:0.88em;">${escapeHtml(dates)}</div></div>${bullets ? `<ul style="margin:4px 0 0;padding-left:18px;">${bullets}</ul>` : ''}</div>`;
        })
        .join('');
      parts.push(`<section>${headingHtml(label)}${rows}</section>`);
    } else if (key === 'education' && content.education.length) {
      const rows = content.education
        .map((edu) => {
          const dates = [edu.start, edu.end].filter(Boolean).join(' – ');
          const bullets = edu.bullets.filter((b) => b.text.trim()).map((b) => `<li style="margin-bottom:3px;text-align:${bodyAlign};">${escapeHtml(b.text.trim())}</li>`).join('');
          return `<div style="margin-bottom:8px;"><div style="display:flex;justify-content:space-between;gap:12px;"><div><span style="${titleStyle}">${escapeHtml(edu.degree || 'Degree')}</span>${edu.school ? `<span style="${subStyle}"> · ${escapeHtml(edu.school)}</span>` : ''}</div><div style="color:#565B66;white-space:nowrap;font-size:0.88em;">${escapeHtml(dates)}</div></div>${edu.grade ? `<div style="font-size:0.9em;color:#454A54;">Grade: ${escapeHtml(edu.grade)}</div>` : ''}${bullets ? `<ul style="margin:4px 0 0;padding-left:18px;">${bullets}</ul>` : ''}</div>`;
        })
        .join('');
      parts.push(`<section>${headingHtml('Education')}${rows}</section>`);
    } else if (key === 'projects' && content.projects.length) {
      const rows = content.projects
        .map((proj) => {
          const safeLink = proj.link?.trim() ? sanitizeExternalUrl(proj.link) : null;
          const linkHtml = safeLink
            ? `<span style="color:#626875;"> · <a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer" style="color:${accent};text-decoration:none;">${escapeHtml(proj.link!.replace(/^https?:\/\//, ''))}</a></span>`
            : '';
          const bullets = proj.bullets.filter((b) => b.text.trim()).map((b) => `<li style="margin-bottom:3px;text-align:${bodyAlign};">${escapeHtml(b.text.trim())}</li>`).join('');
          return `<div style="margin-bottom:8px;"><div style="display:flex;justify-content:space-between;gap:12px;"><div><span style="${titleStyle}">${escapeHtml(proj.name || 'Project')}</span>${proj.role ? `<span style="${subStyle}"> · ${escapeHtml(proj.role)}</span>` : ''}${linkHtml}</div>${proj.date ? `<div style="color:#565B66;white-space:nowrap;font-size:0.88em;">${escapeHtml(proj.date)}</div>` : ''}</div>${bullets ? `<ul style="margin:4px 0 0;padding-left:18px;">${bullets}</ul>` : ''}</div>`;
        })
        .join('');
      parts.push(`<section>${headingHtml('Projects')}${rows}</section>`);
    } else if (key === 'skills') {
      const groups = content.skills.filter((g) => g.group.trim() || g.items.length > 0);
      if (!groups.length) continue;
      const rows = groups.map((g) => `<div style="margin-bottom:3px;">${g.group ? `<span style="${titleStyle}">${escapeHtml(g.group)}: </span>` : ''}${escapeHtml(g.items.filter(Boolean).join(', '))}</div>`).join('');
      parts.push(`<section>${headingHtml('Skills')}${rows}</section>`);
    } else if (key === 'certifications' && content.certifications.length) {
      const rows = content.certifications.map((c) => `<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:4px;"><div><span style="${titleStyle}">${escapeHtml(c.name)}</span>${c.issuer ? `<span style="${subStyle}"> · ${escapeHtml(c.issuer)}</span>` : ''}${c.credentialId ? `<span style="color:#565B66;"> (${escapeHtml(c.credentialId)})</span>` : ''}</div>${c.date ? `<div style="color:#565B66;white-space:nowrap;font-size:0.88em;">${escapeHtml(c.date)}</div>` : ''}</div>`).join('');
      parts.push(`<section>${headingHtml('Certifications')}${rows}</section>`);
    } else if (key === 'achievements' || key === 'languages' || key === 'publications' || key === 'references') {
      const list = content[key];
      if (!list.length) continue;
      const rows = list.map((it) => `<div style="margin-bottom:5px;"><div style="display:flex;justify-content:space-between;gap:12px;"><div><span style="${titleStyle}">${escapeHtml(it.title)}</span>${it.subtitle ? `<span style="${subStyle}"> · ${escapeHtml(it.subtitle)}</span>` : ''}</div>${it.date ? `<div style="color:#565B66;white-space:nowrap;font-size:0.88em;">${escapeHtml(it.date)}</div>` : ''}</div>${it.details ? `<div style="color:#262930;text-align:${bodyAlign};">${escapeHtml(it.details)}</div>` : ''}</div>`).join('');
      parts.push(`<section>${headingHtml(key.charAt(0).toUpperCase() + key.slice(1))}${rows}</section>`);
    } else if (key === 'custom' && content.custom.length) {
      content.custom.forEach((sec) => {
        const bullets = sec.bullets.filter((b) => b.text.trim()).map((b) => `<li style="margin-bottom:3px;text-align:${bodyAlign};">${escapeHtml(b.text.trim())}</li>`).join('');
        parts.push(`<section>${headingHtml(sec.title || 'Additional Information')}${bullets ? `<ul style="margin:4px 0 0;padding-left:18px;">${bullets}</ul>` : ''}</section>`);
      });
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(resume.title || personal.fullName || 'Resume')}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=EB+Garamond:ital,wght@0,400;0,600;0,700;1,400&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Inter:wght@400;500;600;700&family=Lato:ital,wght@0,400;0,700;1,400&family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=Lora:ital,wght@0,400;0,600;0,700;1,400&family=Merriweather:ital,wght@0,400;0,700;1,400&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Source+Sans+3:ital,wght@0,400;0,600;0,700;1,400&display=swap" />
<style>
  body { margin: 0; padding: 32px 16px; background: #F5F5F4; font-family: ${fontCss}; color: #14161A; font-size: ${basePt}pt; line-height: 1.45; }
  main { max-width: 800px; margin: 0 auto; background: #FFFFFF; padding: 36px 40px ${watermarkAsset ? '20px' : '36px'}; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }${
    watermarkAsset
      ? `\n  .rc-locked-footer { margin-top: 20px; display: flex; justify-content: flex-end; user-select: none; -webkit-user-select: none; pointer-events: none; }\n  .rc-locked-footer img { height: 18px; width: auto; max-width: 140px; display: block; opacity: 0.85; user-select: none; -webkit-user-select: none; pointer-events: none; }`
      : ''
  }
  @media print { body { background: #FFF; padding: 0; } main { box-shadow: none; padding: ${watermarkAsset ? '0 0 22px' : '0'}; max-width: none; }${
    watermarkAsset
      ? ' .rc-locked-footer { position: fixed; bottom: 8px; right: 20px; margin-top: 0; background: transparent; }'
      : ''
  } }
</style>
</head>
<body>
<main>
  <header style="text-align:${headerAlign};${tpl.headerBottomBorder === 'none' ? '' : `border-bottom:1.5px solid ${accent};`}padding-bottom:12px;">
    <h1 style="margin:0;font-size:${(basePt * 1.9).toFixed(1)}pt;font-weight:700;color:#14161A;">${escapeHtml(personal.fullName.trim() || 'Your Full Name')}</h1>
    ${personal.headline?.trim() ? `<div style="margin-top:3px;font-size:${(basePt * 1.05).toFixed(1)}pt;color:${accent};font-weight:500;">${escapeHtml(personal.headline.trim())}</div>` : ''}
    ${contactHtmlParts.length ? `<div style="margin-top:6px;font-size:0.88em;color:#565B66;">${contactHtmlParts.join('  ·  ')}</div>` : ''}
  </header>
  ${parts.join('\n  ')}
  ${
    watermarkAsset
      ? `<footer class="rc-locked-footer" contenteditable="false" aria-hidden="true"><img src="${watermarkAsset.dataUrl}" alt="ResumeCraft AI" draggable="false" /></footer>`
      : ''
  }
</main>
</body>
</html>`;
}

export async function exportResumeToHtml(
  resume: Resume,
  options?: ExportWatermarkOptions
): Promise<void> {
  const html = generateResumeHtml(resume, options);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerDownload(blob, safeFileName(resume.title, 'html'));
}

export async function exportResumeToJson(resume: Resume): Promise<void> {
  const payload = {
    schema: 'resumecraft.resume.v1',
    exportedAt: new Date().toISOString(),
    resume: {
      title: resume.title,
      templateId: resume.templateId,
      design: resume.design,
      sectionOrder: resume.sectionOrder,
      hiddenSections: resume.hiddenSections,
      content: resume.content,
    },
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  triggerDownload(blob, safeFileName(resume.title, 'json'));
}
