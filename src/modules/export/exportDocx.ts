import {
  Resume,
  sanitizeHexColor,
  sanitizePhotoUrl,
  SectionKey,
} from '../../types/resume';
import { SPACING_TOKENS, TEMPLATE_DEFINITIONS } from '../templates/templateConfig';
import {
  dataUrlToImageBytes,
  getContactBits,
  getDocxFontName,
  hasVisibleSectionContent,
  mixHexWithWhite,
  safeFileName,
  SIDEBAR_SECTIONS,
  triggerDownload,
} from './exportHelpers';

import {
  createDocxLockSecret,
  type ExportWatermarkOptions,
  getLockedWatermarkAsset,
} from './watermarkAsset';

export async function generateResumeDocxBlob(
  resume: Resume,
  options?: ExportWatermarkOptions
): Promise<Blob> {
  const includeWatermark = options?.includeWatermark !== false;
  const watermarkAsset = includeWatermark ? getLockedWatermarkAsset() : null;
  const {
    AlignmentType,
    BorderStyle,
    Document: DocxDocument,
    DocumentProtectionType,
    Footer,
    ImageRun,
    Packer,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TabStopPosition,
    TabStopType,
    TextRun,
    UnderlineType,
    WidthType,
  } = await import('docx');

  const NO_BORDERS = {
    top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  };

  const tpl = TEMPLATE_DEFINITIONS[resume.templateId] || TEMPLATE_DEFINITIONS.fresher;
  const sp = SPACING_TOKENS[resume.design.spacing] || SPACING_TOKENS.normal;
  const { content } = resume;
  const { personal } = content;

  const accentHex = sanitizeHexColor(resume.design.accent, tpl.defaultAccent).replace('#', '').toUpperCase();
  const softTintHex = mixHexWithWhite(accentHex, 0.08);
  const wordFont = getDocxFontName(resume.design.font);

  const weightedLines =
    Math.ceil((content.summary?.split(/\s+/).filter(Boolean).length || 0) / 14) +
    content.experience.length * 2 +
    content.internships.length * 2 +
    content.research.length * 2 +
    content.education.length * 2 +
    content.projects.length * 2 +
    content.skills.length +
    content.certifications.length +
    content.experience.reduce((n, i) => n + (i.bullets?.length || 0), 0) +
    content.internships.reduce((n, i) => n + (i.bullets?.length || 0), 0) +
    content.research.reduce((n, i) => n + (i.bullets?.length || 0), 0) +
    content.projects.reduce((n, i) => n + (i.bullets?.length || 0), 0);

  const fitScale = resume.design.pageLimit === 1 && weightedLines > 25 ? 0.91 : 1;
  const docxLineMult = Math.round((sp.lineHeight - (fitScale < 1 ? 0.08 : 0.04)) * 240);

  const baseHalfPt = Math.max(15, Math.round(Math.max(8.5, Math.min(12.5, resume.design.fontSize || 10)) * 2 * fitScale));
  const smallHalfPt = Math.max(14, baseHalfPt - 2);
  const nameHalfPt = Math.round(baseHalfPt * 1.85);
  const headlineHalfPt = Math.round(baseHalfPt * 1.06);

  const headerAlign = resume.design.headerAlign || tpl.headerAlign;
  const docxHeaderAlign =
    headerAlign === 'center'
      ? AlignmentType.CENTER
      : headerAlign === 'right'
        ? AlignmentType.RIGHT
        : AlignmentType.LEFT;
  const docxBodyAlign = resume.design.bodyAlign === 'justify' ? AlignmentType.JUSTIFIED : AlignmentType.LEFT;
  const boldHeadings = resume.design.boldHeadings !== false;
  const boldTitles = resume.design.boldTitles !== false;
  const italicSubtitles = Boolean(resume.design.italicSubtitles);
  const underlineHeadings = Boolean(resume.design.underlineHeadings);
  const showPhoto = resume.design.showPhoto !== undefined ? resume.design.showPhoto : tpl.hasPhoto;
  const safePhoto = showPhoto ? sanitizePhotoUrl(personal.photoUrl) : null;
  const photoImageData = dataUrlToImageBytes(safePhoto);

  const isLetter = resume.design.paperSize === 'LETTER';
  const pageWidthTwip = isLetter ? 12240 : 11906;
  const pageHeightTwip = isLetter ? 15840 : 16838;
  const marginTwip = Math.round(sp.docxMarginTwip * fitScale);
  const contentWidthTwip = pageWidthTwip - marginTwip * 2;
  const mainColTabPos = Math.round(contentWidthTwip * 0.65);

  const contactBits = getContactBits(resume);
  const itemGapTwip = Math.round(
    (resume.design.spacing === 'compact' ? 50 : resume.design.spacing === 'relaxed' ? 125 : 85) * fitScale
  );
  const sectionGapTwip = Math.round(
    (resume.design.spacing === 'compact' ? 115 : resume.design.spacing === 'relaxed' ? 225 : 165) * fitScale
  );

  const makeHeading = (title: string, compact = false, isFirst = false) => {
    const borderBottom =
      tpl.sectionHeadingStyle === 'uppercase-rule'
        ? { color: accentHex, size: 10, style: BorderStyle.SINGLE }
        : tpl.sectionHeadingStyle === 'boxed'
          ? { color: accentHex, size: 6, style: BorderStyle.SINGLE }
          : tpl.sectionHeadingStyle === 'left-bar' || tpl.sectionHeadingStyle === 'subtle-bg'
            ? undefined
            : { color: 'D6D6CE', size: 4, style: BorderStyle.SINGLE };

    const borderTop =
      tpl.sectionHeadingStyle === 'boxed'
        ? { color: accentHex, size: 6, style: BorderStyle.SINGLE }
        : undefined;

    const borderLeft =
      tpl.sectionHeadingStyle === 'left-bar'
        ? { color: accentHex, size: 18, style: BorderStyle.SINGLE, space: 6 }
        : undefined;

    return new Paragraph({
      keepNext: true,
      children: [
        new TextRun({
          text: title.toUpperCase(),
          font: wordFont,
          bold: boldHeadings,
          underline: underlineHeadings ? { type: UnderlineType.SINGLE } : undefined,
          size: compact ? Math.max(16, baseHalfPt - 2) : baseHalfPt,
          color: accentHex,
        }),
      ],
      border: {
        ...(borderTop ? { top: borderTop } : {}),
        ...(borderBottom ? { bottom: borderBottom } : {}),
        ...(borderLeft ? { left: borderLeft } : {}),
      },
      shading:
        tpl.sectionHeadingStyle === 'subtle-bg'
          ? { type: ShadingType.CLEAR, color: 'auto', fill: softTintHex }
          : undefined,
      spacing: { before: isFirst ? 60 : sectionGapTwip, after: 80 },
    });
  };

  const makeRowParagraph = (
    leftRuns: InstanceType<typeof TextRun>[],
    dateStr: string | undefined,
    tabPos: number,
    inSidebar: boolean
  ) => {
    if (inSidebar) {
      const out = [
        new Paragraph({
          keepNext: true,
          children: leftRuns,
          spacing: { before: itemGapTwip, after: dateStr ? 20 : 40 },
        }),
      ];
      if (dateStr) {
        out.push(
          new Paragraph({
            children: [new TextRun({ text: dateStr, font: wordFont, size: smallHalfPt, color: '565B66' })],
            spacing: { after: 40 },
          })
        );
      }
      return out;
    }

    return [
      new Paragraph({
        keepNext: true,
        tabStops: [{ type: TabStopType.RIGHT, position: tabPos }],
        children: [
          ...leftRuns,
          ...(dateStr
            ? [new TextRun({ text: `\t${dateStr}`, font: wordFont, size: smallHalfPt, color: '565B66' })]
            : []),
        ],
        spacing: { before: itemGapTwip, after: 40 },
      }),
    ];
  };

  const buildSectionParagraphs = (key: SectionKey, tabPos: number, inSidebar = false, isFirst = false) => {
    if (!hasVisibleSectionContent(resume, key)) return [];
    const out: InstanceType<typeof Paragraph>[] = [];

    const pushBullets = (bullets: { text: string }[] = []) => {
      (bullets || [])
        .filter((b) => b?.text?.trim())
        .forEach((b) => {
          out.push(
            new Paragraph({
              alignment: docxBodyAlign,
              bullet: { level: 0 },
              children: [new TextRun({ text: b.text, font: wordFont, size: baseHalfPt, color: '262930' })],
              spacing: { after: 28, line: docxLineMult },
            })
          );
        });
    };

    if (key === 'summary' && content.summary?.trim()) {
      out.push(makeHeading('Summary', inSidebar, isFirst));
      out.push(
        new Paragraph({
          alignment: docxBodyAlign,
          children: [new TextRun({ text: content.summary, font: wordFont, size: baseHalfPt, color: '262930' })],
          spacing: { after: 65, line: docxLineMult },
        })
      );
    } else if (key === 'experience' || key === 'internships' || key === 'research') {
      const items = content[key];
      if (!items.length) return [];
      out.push(
        makeHeading(
          key === 'experience' ? 'Experience' : key === 'internships' ? 'Internships' : 'Research Experience',
          inSidebar,
          isFirst
        )
      );
      items.forEach((item) => {
        const dateStr = [item.start, item.current ? 'Present' : item.end].filter(Boolean).join(' – ');
        out.push(
          ...makeRowParagraph(
            [
              new TextRun({ text: item.role || 'Role', font: wordFont, bold: boldTitles, size: baseHalfPt + 1, color: '14161A' }),
              ...(item.org ? [new TextRun({ text: ` · ${item.org}`, font: wordFont, italics: italicSubtitles, size: baseHalfPt, color: '454A54' })] : []),
              ...(item.location ? [new TextRun({ text: ` (${item.location})`, font: wordFont, size: smallHalfPt, color: '626875' })] : []),
            ],
            dateStr,
            tabPos,
            inSidebar
          )
        );
        pushBullets(item.bullets);
      });
    } else if (key === 'education' && content.education.length) {
      out.push(makeHeading('Education', inSidebar, isFirst));
      content.education.forEach((edu) => {
        const dateStr = [edu.start, edu.end].filter(Boolean).join(' – ');
        out.push(
          ...makeRowParagraph(
            [
              new TextRun({ text: edu.degree || 'Degree', font: wordFont, bold: boldTitles, size: baseHalfPt + 1, color: '14161A' }),
              ...(edu.school ? [new TextRun({ text: ` · ${edu.school}`, font: wordFont, italics: italicSubtitles, size: baseHalfPt, color: '454A54' })] : []),
            ],
            dateStr,
            tabPos,
            inSidebar
          )
        );
        if (edu.grade) {
          out.push(
            new Paragraph({
              children: [new TextRun({ text: `Grade: ${edu.grade}`, font: wordFont, size: smallHalfPt, color: '454A54' })],
              spacing: { after: 35 },
            })
          );
        }
        pushBullets(edu.bullets);
      });
    } else if (key === 'projects' && content.projects.length) {
      out.push(makeHeading('Projects', inSidebar, isFirst));
      content.projects.forEach((proj) => {
        out.push(
          ...makeRowParagraph(
            [
              new TextRun({ text: proj.name || 'Project', font: wordFont, bold: boldTitles, size: baseHalfPt + 1, color: '14161A' }),
              ...(proj.role ? [new TextRun({ text: ` · ${proj.role}`, font: wordFont, italics: italicSubtitles, size: baseHalfPt, color: '454A54' })] : []),
              ...(proj.link ? [new TextRun({ text: ` · ${proj.link.replace(/^https?:\/\//, '')}`, font: wordFont, size: smallHalfPt, color: accentHex })] : []),
            ],
            proj.date,
            tabPos,
            inSidebar
          )
        );
        pushBullets(proj.bullets);
      });
    } else if (key === 'skills') {
      const groups = content.skills.filter((g) => g.group.trim() || g.items.length > 0);
      if (!groups.length) return [];
      out.push(makeHeading('Skills', inSidebar, isFirst));
      groups.forEach((g) => {
        out.push(
          new Paragraph({
            alignment: docxBodyAlign,
            children: [
              ...(g.group ? [new TextRun({ text: `${g.group}: `, font: wordFont, bold: boldTitles, size: baseHalfPt, color: '14161A' })] : []),
              new TextRun({ text: g.items.filter(Boolean).join(', '), font: wordFont, size: baseHalfPt, color: '262930' }),
            ],
            spacing: { after: 40 },
          })
        );
      });
    } else if (key === 'certifications' && content.certifications.length) {
      out.push(makeHeading('Certifications', inSidebar, isFirst));
      content.certifications.forEach((c) => {
        out.push(
          ...makeRowParagraph(
            [
              new TextRun({ text: c.name, font: wordFont, bold: boldTitles, size: baseHalfPt, color: '14161A' }),
              ...(c.issuer ? [new TextRun({ text: ` · ${c.issuer}`, font: wordFont, italics: italicSubtitles, size: baseHalfPt, color: '454A54' })] : []),
              ...(c.credentialId ? [new TextRun({ text: ` (${c.credentialId})`, font: wordFont, size: smallHalfPt, color: '626875' })] : []),
            ],
            c.date,
            tabPos,
            inSidebar
          )
        );
      });
    } else if (key === 'achievements' || key === 'languages' || key === 'publications' || key === 'references') {
      const list = content[key];
      if (!list.length) return [];
      out.push(makeHeading(key[0].toUpperCase() + key.slice(1), inSidebar, isFirst));
      list.forEach((item) => {
        out.push(
          ...makeRowParagraph(
            [
              new TextRun({ text: item.title, font: wordFont, bold: boldTitles, size: baseHalfPt, color: '14161A' }),
              ...(item.subtitle ? [new TextRun({ text: ` · ${item.subtitle}`, font: wordFont, italics: italicSubtitles, size: baseHalfPt, color: '454A54' })] : []),
            ],
            item.date,
            tabPos,
            inSidebar
          )
        );
        if (item.details) {
          out.push(
            new Paragraph({
              alignment: docxBodyAlign,
              children: [new TextRun({ text: item.details, font: wordFont, size: baseHalfPt, color: '262930' })],
              spacing: { after: 50 },
            })
          );
        }
      });
    } else if (key === 'custom' && content.custom.length) {
      content.custom.forEach((sec, idx) => {
        out.push(makeHeading(sec.title || 'Additional Information', inSidebar, isFirst && idx === 0));
        pushBullets(sec.bullets);
      });
    }

    return out;
  };

  const createPhotoParagraph = (
    align: (typeof AlignmentType)[keyof typeof AlignmentType],
    sizePx = 74
  ) => {
    if (!photoImageData) return null;
    return new Paragraph({
      alignment: align,
      children: [
        new ImageRun({
          data: photoImageData.bytes,
          transformation: { width: sizePx, height: sizePx },
          type: photoImageData.type,
        }),
      ],
      spacing: { after: 60 },
    });
  };

  const docChildren: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [];

  if (tpl.layout === 'sidebar-left' || tpl.layout === 'sidebar-right') {
    const isLeft = tpl.layout === 'sidebar-left';
    const sidebarKeys = resume.sectionOrder.filter((k) => SIDEBAR_SECTIONS.has(k) && hasVisibleSectionContent(resume, k));
    const mainKeys = resume.sectionOrder.filter((k) => !SIDEBAR_SECTIONS.has(k) && hasVisibleSectionContent(resume, k));

    const sidebarParagraphs: InstanceType<typeof Paragraph>[] = [];
    const photoPara = createPhotoParagraph(AlignmentType.CENTER, 76);
    if (photoPara) sidebarParagraphs.push(photoPara);

    sidebarParagraphs.push(
      new Paragraph({
        alignment: photoPara ? AlignmentType.CENTER : docxHeaderAlign,
        children: [
          new TextRun({
            text: personal.fullName.trim() || 'Your Full Name',
            font: wordFont,
            bold: boldHeadings,
            size: Math.round(baseHalfPt * 1.45),
            color: '14161A',
          }),
        ],
        spacing: { after: 40 },
      })
    );

    if (personal.headline?.trim()) {
      sidebarParagraphs.push(
        new Paragraph({
          alignment: photoPara ? AlignmentType.CENTER : docxHeaderAlign,
          children: [new TextRun({ text: personal.headline, font: wordFont, size: smallHalfPt, color: accentHex })],
          spacing: { after: 80 },
        })
      );
    }

    if (contactBits.length) {
      sidebarParagraphs.push(makeHeading('Contact', true));
      contactBits.forEach((bit) => {
        sidebarParagraphs.push(
          new Paragraph({
            children: [new TextRun({ text: bit, font: wordFont, size: smallHalfPt, color: '3F4450' })],
            spacing: { after: 30 },
          })
        );
      });
    }

    sidebarKeys.forEach((k) => {
      sidebarParagraphs.push(...buildSectionParagraphs(k, Math.round(contentWidthTwip * 0.28), true, false));
    });

    const mainParagraphs: InstanceType<typeof Paragraph>[] = [];
    mainKeys.forEach((k, idx) => {
      mainParagraphs.push(...buildSectionParagraphs(k, mainColTabPos, false, idx === 0));
    });
    if (!mainParagraphs.length) mainParagraphs.push(new Paragraph({ children: [] }));

    const sidebarCell = new TableCell({
      width: { size: 32, type: WidthType.PERCENTAGE },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: softTintHex },
      margins: { top: 180, bottom: 180, left: 180, right: 180 },
      borders: NO_BORDERS,
      children: sidebarParagraphs,
    });

    const mainCell = new TableCell({
      width: { size: 68, type: WidthType.PERCENTAGE },
      margins: { top: 120, bottom: 120, left: isLeft ? 240 : 40, right: isLeft ? 40 : 240 },
      borders: NO_BORDERS,
      children: mainParagraphs,
    });

    docChildren.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: NO_BORDERS,
        rows: [new TableRow({ children: isLeft ? [sidebarCell, mainCell] : [mainCell, sidebarCell] })],
      })
    );
  } else {
    const isBanner = tpl.layout === 'banner-top';
    const hasHeaderBorder = !isBanner && tpl.headerBottomBorder !== 'none';
    const headerBorderSpec = hasHeaderBorder
      ? { color: tpl.headerBottomBorder === 'strong' ? accentHex : 'D6D6CE', size: tpl.headerBottomBorder === 'strong' ? 12 : 6, style: BorderStyle.SINGLE }
      : undefined;

    const headerTextParagraphs: InstanceType<typeof Paragraph>[] = [
      new Paragraph({
        alignment: docxHeaderAlign,
        children: [
          new TextRun({
            text: personal.fullName.trim() || 'Your Full Name',
            font: wordFont,
            bold: boldHeadings,
            size: nameHalfPt,
            color: isBanner ? 'FFFFFF' : '14161A',
          }),
        ],
        spacing: { after: 45 },
      }),
    ];

    if (personal.headline?.trim()) {
      headerTextParagraphs.push(
        new Paragraph({
          alignment: docxHeaderAlign,
          children: [new TextRun({ text: personal.headline, font: wordFont, size: headlineHalfPt, color: isBanner ? 'EAF0F6' : accentHex })],
          spacing: { after: 45 },
        })
      );
    }

    if (contactBits.length) {
      headerTextParagraphs.push(
        new Paragraph({
          alignment: docxHeaderAlign,
          children: [new TextRun({ text: contactBits.join('  ·  '), font: wordFont, size: smallHalfPt, color: isBanner ? 'DCE6F2' : '454A54' })],
          border: headerBorderSpec && !photoImageData ? { bottom: headerBorderSpec } : undefined,
          spacing: { after: isBanner || photoImageData ? 20 : 140 },
        })
      );
    }

    if (isBanner || photoImageData) {
      const photoPara = createPhotoParagraph(tpl.photoPosition === 'right' ? AlignmentType.RIGHT : AlignmentType.LEFT, 72);
      const headerCellShading = isBanner ? { type: ShadingType.CLEAR, color: 'auto', fill: accentHex } : undefined;
      const cellBorders = isBanner || !headerBorderSpec ? NO_BORDERS : { ...NO_BORDERS, bottom: headerBorderSpec };

      if (photoPara) {
        const photoCell = new TableCell({
          width: { size: 16, type: WidthType.PERCENTAGE },
          shading: headerCellShading,
          borders: cellBorders,
          margins: { top: isBanner ? 180 : 60, bottom: isBanner ? 180 : 120, left: isBanner ? 180 : 0, right: isBanner ? 180 : 0 },
          children: [photoPara],
        });
        const textCell = new TableCell({
          width: { size: 84, type: WidthType.PERCENTAGE },
          shading: headerCellShading,
          borders: cellBorders,
          margins: { top: isBanner ? 180 : 60, bottom: isBanner ? 180 : 120, left: isBanner ? 180 : 60, right: isBanner ? 180 : 60 },
          children: headerTextParagraphs,
        });
        docChildren.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            rows: [new TableRow({ children: tpl.photoPosition === 'right' ? [textCell, photoCell] : [photoCell, textCell] })],
          })
        );
      } else {
        docChildren.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 100, type: WidthType.PERCENTAGE },
                    shading: headerCellShading,
                    borders: cellBorders,
                    margins: { top: 200, bottom: 200, left: 220, right: 220 },
                    children: headerTextParagraphs,
                  }),
                ],
              }),
            ],
          })
        );
      }
    } else {
      docChildren.push(...headerTextParagraphs);
    }

    const visibleKeys = resume.sectionOrder.filter((k) => hasVisibleSectionContent(resume, k));
    visibleKeys.forEach((key, idx) => {
      docChildren.push(...buildSectionParagraphs(key, TabStopPosition.MAX, false, idx === 0));
    });
  }

  const watermarkFooter = watermarkAsset
    ? new Footer({
        children: [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new ImageRun({
                data: watermarkAsset.bytes,
                transformation: { width: 102, height: 15 },
                type: 'png',
              }),
            ],
            spacing: { before: 0, after: 0 },
          }),
        ],
      })
    : undefined;

  const doc = new DocxDocument({
    protection: includeWatermark
      ? {
          type: DocumentProtectionType.READ_ONLY,
          password: createDocxLockSecret(),
        }
      : undefined,
    sections: [
      {
        properties: {
          page: {
            size: { width: pageWidthTwip, height: pageHeightTwip },
            margin: {
              top: marginTwip,
              right: marginTwip,
              bottom: includeWatermark ? Math.max(marginTwip, 460) : marginTwip,
              left: marginTwip,
              footer: includeWatermark ? 180 : undefined,
            },
          },
        },
        footers: watermarkFooter ? { default: watermarkFooter } : undefined,
        children: docChildren,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function exportResumeToDocx(
  resume: Resume,
  options?: ExportWatermarkOptions
): Promise<void> {
  const blob = await generateResumeDocxBlob(resume, options);
  triggerDownload(blob, safeFileName(resume.title, 'docx'));
}
