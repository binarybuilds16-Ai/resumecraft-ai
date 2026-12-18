import React from 'react';
import {
  PhotoShapeOption,
  Resume,
  sanitizeHexColor,
  sanitizePhotoUrl,
  SectionKey,
} from '../../types/resume';
import { SPACING_TOKENS, TEMPLATE_DEFINITIONS } from '../templates/templateConfig';
import {
  getContactBits,
  hasVisibleSectionContent,
  mixHexWithWhite,
  safeFileName,
  SERIF_RESUME_FONTS,
  SIDEBAR_SECTIONS,
  triggerDownload,
} from './exportHelpers';

import {
  getLockedWatermarkAsset,
  type ExportWatermarkOptions,
} from './watermarkAsset';

function countPdfPages(rawLatin1: string): number {
  const countMatches = rawLatin1.match(/\/Count\s+(\d+)/g);
  if (countMatches && countMatches.length > 0) {
    const counts = countMatches
      .map((m) => Number(m.replace(/\/Count\s+/, '')))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (counts.length > 0) return Math.max(...counts);
  }
  const pageMatches = rawLatin1.match(/\/Type\s*\/Page\b(?!s)/g);
  return pageMatches ? pageMatches.length : 1;
}

export async function generateResumePdfBlob(
  resume: Resume,
  options?: ExportWatermarkOptions
): Promise<Blob> {
  const includeWatermark = options?.includeWatermark !== false;
  const watermarkAsset = includeWatermark ? getLockedWatermarkAsset() : null;
  const { Document: PdfDoc, Image: PdfImage, Page, pdf, StyleSheet, Text, View } = await import(
    '@react-pdf/renderer'
  );

  const tpl = TEMPLATE_DEFINITIONS[resume.templateId] || TEMPLATE_DEFINITIONS.fresher;
  const sp = SPACING_TOKENS[resume.design.spacing] || SPACING_TOKENS.normal;
  const accent = sanitizeHexColor(resume.design.accent, tpl.defaultAccent);
  const softTint = `#${mixHexWithWhite(accent, 0.07)}`;
  const isSerif = SERIF_RESUME_FONTS.has(resume.design.font);
  const fontFamily = isSerif ? 'Times-Roman' : 'Helvetica';
  const fontBold = isSerif ? 'Times-Bold' : 'Helvetica-Bold';
  const fontItalic = isSerif ? 'Times-Italic' : 'Helvetica-Oblique';
  const requestedBasePt = Math.max(8.5, Math.min(12.5, resume.design.fontSize || 10));

  const headerAlign = resume.design.headerAlign || tpl.headerAlign;
  const bodyAlign = resume.design.bodyAlign || 'left';
  const boldHeadings = resume.design.boldHeadings !== false;
  const boldTitles = resume.design.boldTitles !== false;
  const italicSubtitles = Boolean(resume.design.italicSubtitles);
  const underlineHeadings = Boolean(resume.design.underlineHeadings);
  const showPhoto = resume.design.showPhoto !== undefined ? resume.design.showPhoto : tpl.hasPhoto;
  const photoShape: PhotoShapeOption = resume.design.photoShape || tpl.defaultPhotoShape || 'circle';
  const safePhoto = showPhoto ? sanitizePhotoUrl(resume.content.personal.photoUrl) : null;
  const photoRadius = photoShape === 'circle' ? 40 : photoShape === 'rounded' ? 8 : 2;

  const isSidebar = tpl.layout === 'sidebar-left' || tpl.layout === 'sidebar-right';
  const isBanner = tpl.layout === 'banner-top';
  const isSplitHeader = tpl.layout === 'split-header';

  const headingFont = boldHeadings ? fontBold : fontFamily;
  const titleFont = boldTitles ? fontBold : fontFamily;
  const subtitleFont = italicSubtitles ? fontItalic : fontFamily;

  const { content } = resume;
  const { personal } = content;
  const contactBits = getContactBits(resume);
  const contactLine = contactBits.join('  ·  ');

  const renderForScale = async (fitScale: number): Promise<Blob> => {
    const basePt = Math.max(7.4, Math.round(requestedBasePt * fitScale * 10) / 10);
    const padPt = Math.max(14, Math.round(sp.pdfPaddingPt * fitScale * 10) / 10);
    const secGapPt = Math.max(5.5, Math.round(sp.pdfSectionGapPt * fitScale * 10) / 10);
    const itemGapPt = Math.max(3, Math.round(sp.pdfItemGapPt * fitScale * 10) / 10);
    const lineHeight = Math.max(1.2, Math.round((sp.lineHeight - (1 - fitScale) * 0.45) * 100) / 100);
    const watermarkBottomPad = includeWatermark ? Math.max(isSidebar || isBanner ? 22 : 24, padPt) : isSidebar || isBanner ? 0 : padPt;

    const styles = StyleSheet.create({
      page: {
        paddingTop: isSidebar || isBanner ? 0 : padPt,
        paddingHorizontal: isSidebar || isBanner ? 0 : padPt,
        paddingBottom: watermarkBottomPad,
        fontFamily,
        fontSize: basePt,
        color: '#14161A',
        lineHeight,
        backgroundColor: '#FFFFFF',
      },
      bannerHeader: {
        backgroundColor: accent,
        paddingTop: Math.max(16, padPt - 6),
        paddingBottom: Math.max(14, padPt - 8),
        paddingHorizontal: padPt,
        flexDirection: tpl.photoPosition === 'right' ? 'row-reverse' : 'row',
        alignItems: 'center',
        gap: 12,
      },
      bannerBody: {
        paddingHorizontal: padPt,
        paddingTop: Math.max(12, padPt - 8),
        paddingBottom: includeWatermark ? Math.max(22, padPt) : padPt,
      },
      sidebarShell: { flexDirection: 'row', flex: 1, minHeight: '100%' },
      sidebarCol: {
        width: '32%',
        backgroundColor: softTint,
        padding: Math.max(14, padPt - 6),
        borderRightWidth: tpl.layout === 'sidebar-left' ? 0.75 : 0,
        borderLeftWidth: tpl.layout === 'sidebar-right' ? 0.75 : 0,
        borderColor: '#D8DDE6',
      },
      mainCol: {
        width: '68%',
        paddingHorizontal: padPt,
        paddingTop: padPt,
        paddingBottom: includeWatermark ? Math.max(22, padPt) : padPt,
      },
      header: {
        paddingBottom: tpl.headerBottomBorder === 'none' ? 3 : 7,
        borderBottomWidth:
          tpl.headerBottomBorder === 'strong' ? 1.5 : tpl.headerBottomBorder === 'thin' ? 0.75 : 0,
        borderBottomColor: tpl.headerBottomBorder === 'strong' ? accent : '#D6D6CE',
        marginBottom: 3,
      },
      headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
      headerSplitRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
      headerTextWrap: { flex: 1 },
      name: { fontFamily: headingFont, fontSize: basePt * 1.86, lineHeight: 1.14, color: '#14161A', textAlign: headerAlign },
      nameSidebar: { fontFamily: headingFont, fontSize: basePt * 1.44, lineHeight: 1.16, color: '#14161A', textAlign: safePhoto ? 'center' : headerAlign },
      nameBanner: { fontFamily: headingFont, fontSize: basePt * 1.86, lineHeight: 1.14, color: '#FFFFFF', textAlign: headerAlign },
      headline: { marginTop: 2.5, fontSize: basePt * 1.02, color: accent, textAlign: headerAlign },
      headlineBanner: { marginTop: 2.5, fontSize: basePt * 1.02, color: '#EAF0F6', textAlign: headerAlign },
      contact: { marginTop: 3.5, fontSize: basePt * 0.87, color: '#454A54', textAlign: headerAlign },
      contactBanner: { marginTop: 3.5, fontSize: basePt * 0.87, color: '#DCE6F2', textAlign: headerAlign },
      contactRightCol: { width: '36%', textAlign: 'right', fontSize: basePt * 0.85, color: '#454A54', lineHeight: 1.3 },
      section: { marginTop: secGapPt },
      sectionFirst: { marginTop: 0 },
      sectionFirstSingle: { marginTop: Math.max(6, Math.round(secGapPt * 0.65)) },
      sectionTitleBase: {
        fontFamily: headingFont,
        fontSize: basePt * 0.85,
        letterSpacing: 1.0,
        textTransform: 'uppercase',
        color: accent,
        marginBottom: 4,
        textDecoration: underlineHeadings ? 'underline' : 'none',
      },
      sectionTitleRule: {
        borderBottomWidth: tpl.sectionHeadingStyle === 'uppercase-rule' ? 1.25 : 0.75,
        borderBottomColor: tpl.sectionHeadingStyle === 'uppercase-rule' ? accent : '#D6D6CE',
        paddingBottom: 2,
      },
      sectionTitleLeftBar: { borderLeftWidth: 2.5, borderLeftColor: accent, paddingLeft: 6, paddingVertical: 1 },
      sectionTitleBoxed: { borderTopWidth: 0.75, borderBottomWidth: 0.75, borderColor: accent, paddingVertical: 2 },
      sectionTitleSubtleBg: { backgroundColor: softTint, paddingHorizontal: 6, paddingVertical: 2 },
      itemBlock: { marginBottom: itemGapPt },
      rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', width: '100%' },
      rowLeft: { flex: 1, paddingRight: 10 },
      rowDate: { flexShrink: 0, fontSize: basePt * 0.85, color: '#565B66', textAlign: 'right' },
      itemTitle: { fontFamily: titleFont, color: '#14161A' },
      itemSubtitle: { fontFamily: subtitleFont, color: '#454A54' },
      itemMuted: { fontFamily, color: '#454A54' },
      bulletRow: { flexDirection: 'row', marginTop: Math.max(1, 1.5 * fitScale), paddingLeft: 6 },
      bulletDot: { width: 8, color: '#262930' },
      bulletText: { flex: 1, color: '#262930', textAlign: bodyAlign },
      paragraph: { color: '#262930', textAlign: bodyAlign },
      photoImg: { width: Math.round(54 * fitScale), height: Math.round(54 * fitScale), borderRadius: photoRadius, objectFit: 'cover' },
      photoImgSidebar: { width: Math.round(64 * fitScale), height: Math.round(64 * fitScale), borderRadius: photoRadius, objectFit: 'cover', alignSelf: 'center', marginBottom: 8 },
      watermarkFooter: {
        position: 'absolute',
        bottom: 8,
        left: 24,
        right: 24,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
      },
      watermarkImage: {
        width: 96,
        height: 14,
        objectFit: 'contain',
      },
    });

    const headingStyle = () => {
      switch (tpl.sectionHeadingStyle) {
        case 'left-bar':
          return [styles.sectionTitleBase, styles.sectionTitleLeftBar];
        case 'boxed':
          return [styles.sectionTitleBase, styles.sectionTitleBoxed];
        case 'subtle-bg':
          return [styles.sectionTitleBase, styles.sectionTitleSubtleBg];
        default:
          return [styles.sectionTitleBase, styles.sectionTitleRule];
      }
    };

    const renderSection = (key: SectionKey, inSidebar = false, isFirst = false, singleTopGap = false) => {
      if (!hasVisibleSectionContent(resume, key)) return null;
      const secStyle = isFirst ? (singleTopGap ? styles.sectionFirstSingle : styles.sectionFirst) : styles.section;

      if (key === 'summary' && content.summary?.trim()) {
        return (
          <View key={key} style={secStyle}>
            <Text style={headingStyle()} minPresenceAhead={32}>Summary</Text>
            <Text style={styles.paragraph}>{content.summary}</Text>
          </View>
        );
      }

      if (key === 'experience' || key === 'internships' || key === 'research') {
        const items = content[key] || [];
        const heading = key === 'experience' ? 'Experience' : key === 'internships' ? 'Internships' : 'Research Experience';
        return (
          <View key={key} style={secStyle}>
            <Text style={headingStyle()} minPresenceAhead={32}>{heading}</Text>
            {items.map((item) => {
              const dateStr = [item.start, item.current ? 'Present' : item.end].filter(Boolean).join(' – ');
              return (
                <View key={item.id} style={styles.itemBlock}>
                  <View style={styles.rowBetween} wrap={false} minPresenceAhead={18}>
                    <Text style={styles.rowLeft}>
                      <Text style={styles.itemTitle}>{item.role || 'Role'}</Text>
                      {item.org ? <Text style={styles.itemSubtitle}>{` · ${item.org}`}</Text> : null}
                      {item.location ? <Text style={styles.itemMuted}>{` (${item.location})`}</Text> : null}
                    </Text>
                    {dateStr ? <Text style={styles.rowDate}>{dateStr}</Text> : null}
                  </View>
                  {(item.bullets || []).filter((b) => b?.text?.trim()).map((b) => (
                    <View key={b.id} style={styles.bulletRow} wrap={false}>
                      <Text style={styles.bulletDot}>•</Text>
                      <Text style={styles.bulletText}>{b.text}</Text>
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        );
      }

      if (key === 'education' && content.education.length) {
        return (
          <View key={key} style={secStyle}>
            <Text style={headingStyle()} minPresenceAhead={32}>Education</Text>
            {content.education.map((edu) => {
              const dateStr = [edu.start, edu.end].filter(Boolean).join(' – ');
              return (
                <View key={edu.id} style={styles.itemBlock} wrap={false}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.rowLeft}>
                      <Text style={styles.itemTitle}>{edu.degree || 'Degree'}</Text>
                      {edu.school ? <Text style={styles.itemSubtitle}>{` · ${edu.school}`}</Text> : null}
                    </Text>
                    {dateStr ? <Text style={styles.rowDate}>{dateStr}</Text> : null}
                  </View>
                  {edu.grade ? <Text style={styles.itemMuted}>{`Grade: ${edu.grade}`}</Text> : null}
                  {(edu.bullets || []).filter((b) => b?.text?.trim()).map((b) => (
                    <View key={b.id} style={styles.bulletRow}>
                      <Text style={styles.bulletDot}>•</Text>
                      <Text style={styles.bulletText}>{b.text}</Text>
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        );
      }

      if (key === 'projects' && content.projects.length) {
        return (
          <View key={key} style={secStyle}>
            <Text style={headingStyle()} minPresenceAhead={32}>Projects</Text>
            {content.projects.map((proj) => (
              <View key={proj.id} style={styles.itemBlock}>
                <View style={styles.rowBetween} wrap={false} minPresenceAhead={18}>
                  <Text style={styles.rowLeft}>
                    <Text style={styles.itemTitle}>{proj.name || 'Project'}</Text>
                    {proj.role ? <Text style={styles.itemSubtitle}>{` · ${proj.role}`}</Text> : null}
                    {proj.link ? <Text style={styles.itemMuted}>{` · ${proj.link.replace(/^https?:\/\//, '')}`}</Text> : null}
                  </Text>
                  {proj.date ? <Text style={styles.rowDate}>{proj.date}</Text> : null}
                </View>
                {(proj.bullets || []).filter((b) => b?.text?.trim()).map((b) => (
                  <View key={b.id} style={styles.bulletRow} wrap={false}>
                    <Text style={styles.bulletDot}>•</Text>
                    <Text style={styles.bulletText}>{b.text}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        );
      }

      if (key === 'skills') {
        const groups = content.skills.filter((g) => g.group.trim() || g.items.length > 0);
        if (!groups.length) return null;
        return (
          <View key={key} style={secStyle}>
            <Text style={headingStyle()} minPresenceAhead={32}>Skills</Text>
            {groups.map((g) => (
              <Text key={g.id} style={{ marginBottom: 2.5 }}>
                {g.group ? <Text style={styles.itemTitle}>{`${g.group}: `}</Text> : null}
                <Text style={styles.paragraph}>{(g.items || []).filter(Boolean).join(', ')}</Text>
              </Text>
            ))}
          </View>
        );
      }

      if (key === 'certifications' && content.certifications.length) {
        return (
          <View key={key} style={secStyle}>
            <Text style={headingStyle()} minPresenceAhead={32}>Certifications</Text>
            {content.certifications.map((c) => (
              <View key={c.id} style={{ marginBottom: 3.5 }} wrap={false}>
                {inSidebar ? (
                  <View>
                    <Text style={styles.itemTitle}>{c.name}</Text>
                    {c.issuer ? <Text style={styles.itemSubtitle}>{c.issuer}</Text> : null}
                    {c.credentialId ? (
                      <Text style={[styles.itemMuted, { fontSize: basePt * 0.84 }]}>{`ID: ${c.credentialId}`}</Text>
                    ) : null}
                    {c.date ? <Text style={[styles.rowDate, { textAlign: 'left' }]}>{c.date}</Text> : null}
                  </View>
                ) : (
                  <View style={styles.rowBetween}>
                    <Text style={styles.rowLeft}>
                      <Text style={styles.itemTitle}>{c.name}</Text>
                      {c.issuer ? <Text style={styles.itemSubtitle}>{` · ${c.issuer}`}</Text> : null}
                      {c.credentialId ? <Text style={styles.itemMuted}>{` (${c.credentialId})`}</Text> : null}
                    </Text>
                    {c.date ? <Text style={styles.rowDate}>{c.date}</Text> : null}
                  </View>
                )}
              </View>
            ))}
          </View>
        );
      }

      if (key === 'achievements' || key === 'languages' || key === 'publications' || key === 'references') {
        const list = content[key] || [];
        const titles: Record<string, string> = {
          achievements: 'Achievements',
          languages: 'Languages',
          publications: 'Publications',
          references: 'References',
        };
        return (
          <View key={key} style={secStyle}>
            <Text style={headingStyle()} minPresenceAhead={32}>{titles[key]}</Text>
            {list.map((item) => (
              <View key={item.id} style={{ marginBottom: 3.5 }} wrap={false}>
                {inSidebar ? (
                  <View>
                    <Text style={styles.itemTitle}>{item.title}</Text>
                    {item.subtitle ? <Text style={styles.itemSubtitle}>{item.subtitle}</Text> : null}
                    {item.date ? <Text style={[styles.rowDate, { textAlign: 'left' }]}>{item.date}</Text> : null}
                  </View>
                ) : (
                  <View style={styles.rowBetween}>
                    <Text style={styles.rowLeft}>
                      <Text style={styles.itemTitle}>{item.title}</Text>
                      {item.subtitle ? <Text style={styles.itemSubtitle}>{` · ${item.subtitle}`}</Text> : null}
                    </Text>
                    {item.date ? <Text style={styles.rowDate}>{item.date}</Text> : null}
                  </View>
                )}
                {item.details ? <Text style={styles.paragraph}>{item.details}</Text> : null}
              </View>
            ))}
          </View>
        );
      }

      if (key === 'custom' && content.custom.length) {
        return (
          <React.Fragment key={key}>
            {content.custom.map((sec, idx) => (
              <View key={sec.id} style={idx === 0 ? secStyle : styles.section}>
                <Text style={headingStyle()} minPresenceAhead={32}>
                  {sec.title || 'Additional Information'}
                </Text>
                {(sec.bullets || []).filter((b) => b?.text?.trim()).map((b) => (
                  <View key={b.id} style={styles.bulletRow} wrap={false}>
                    <Text style={styles.bulletDot}>•</Text>
                    <Text style={styles.bulletText}>{b.text}</Text>
                  </View>
                ))}
              </View>
            ))}
          </React.Fragment>
        );
      }

      return null;
    };

    const watermarkFooterNode = watermarkAsset ? (
      <View fixed style={styles.watermarkFooter}>
        <PdfImage src={watermarkAsset.dataUrl} style={styles.watermarkImage} />
      </View>
    ) : null;

    let docElement: React.ReactElement;

    if (isSidebar) {
      const isLeft = tpl.layout === 'sidebar-left';
      const sidebarKeys = resume.sectionOrder.filter((k) => SIDEBAR_SECTIONS.has(k) && hasVisibleSectionContent(resume, k));
      const mainKeys = resume.sectionOrder.filter((k) => !SIDEBAR_SECTIONS.has(k) && hasVisibleSectionContent(resume, k));

      const sidebarView = (
        <View style={styles.sidebarCol}>
          {safePhoto ? <PdfImage src={safePhoto} style={styles.photoImgSidebar} /> : null}
          <Text style={styles.nameSidebar}>{personal.fullName.trim() || 'Your Full Name'}</Text>
          {personal.headline?.trim() ? (
            <Text style={[styles.headline, { fontSize: basePt * 0.92, textAlign: safePhoto ? 'center' : headerAlign }]}>
              {personal.headline}
            </Text>
          ) : null}
          {contactBits.length > 0 && (
            <View style={{ marginTop: 8, paddingTop: 6, borderTopWidth: 0.75, borderTopColor: '#D6D6CE' }}>
              <Text style={[styles.sectionTitleBase, { marginBottom: 3 }]}>Contact</Text>
              {contactBits.map((bit, i) => (
                <Text key={`${bit}_${i}`} style={{ fontSize: basePt * 0.85, color: '#3F4450', marginBottom: 1.5 }}>
                  {bit}
                </Text>
              ))}
            </View>
          )}
          {sidebarKeys.map((sec) => renderSection(sec, true, false))}
        </View>
      );

      const mainView = (
        <View style={styles.mainCol}>{mainKeys.map((sec, i) => renderSection(sec, false, i === 0))}</View>
      );

      docElement = (
        <PdfDoc title={resume.title} author={personal.fullName || 'ResumeCraft AI'}>
          <Page size={resume.design.paperSize || 'A4'} style={styles.page}>
            <View style={styles.sidebarShell}>
              {isLeft ? (
                <>
                  {sidebarView}
                  {mainView}
                </>
              ) : (
                <>
                  {mainView}
                  {sidebarView}
                </>
              )}
            </View>
            {watermarkFooterNode}
          </Page>
        </PdfDoc>
      );
    } else if (isBanner) {
      const visibleKeys = resume.sectionOrder.filter((s) => hasVisibleSectionContent(resume, s));
      docElement = (
        <PdfDoc title={resume.title} author={personal.fullName || 'ResumeCraft AI'}>
          <Page size={resume.design.paperSize || 'A4'} style={styles.page}>
            <View style={styles.bannerHeader}>
              {safePhoto ? <PdfImage src={safePhoto} style={styles.photoImg} /> : null}
              <View style={styles.headerTextWrap}>
                <Text style={styles.nameBanner}>{personal.fullName.trim() || 'Your Full Name'}</Text>
                {personal.headline?.trim() ? <Text style={styles.headlineBanner}>{personal.headline}</Text> : null}
                {contactLine ? <Text style={styles.contactBanner}>{contactLine}</Text> : null}
              </View>
            </View>
            <View style={styles.bannerBody}>{visibleKeys.map((sec, idx) => renderSection(sec, false, idx === 0))}</View>
            {watermarkFooterNode}
          </Page>
        </PdfDoc>
      );
    } else {
      const visibleKeys = resume.sectionOrder.filter((s) => hasVisibleSectionContent(resume, s));
      const photoTop = Boolean(safePhoto && (tpl.photoPosition === 'top' || headerAlign === 'center'));
      const photoLeft = Boolean(safePhoto && !photoTop && tpl.photoPosition === 'left');
      const photoRight = Boolean(safePhoto && !photoTop && !photoLeft);

      docElement = (
        <PdfDoc title={resume.title} author={personal.fullName || 'ResumeCraft AI'}>
          <Page size={resume.design.paperSize || 'A4'} style={styles.page}>
            <View style={styles.header}>
              {photoTop && safePhoto ? (
                <View style={{ alignItems: headerAlign === 'center' ? 'center' : headerAlign === 'right' ? 'flex-end' : 'flex-start' }}>
                  <PdfImage src={safePhoto} style={[styles.photoImg, { marginBottom: 5 }]} />
                  <Text style={styles.name}>{personal.fullName.trim() || 'Your Full Name'}</Text>
                  {personal.headline?.trim() ? <Text style={styles.headline}>{personal.headline}</Text> : null}
                  {contactLine ? <Text style={styles.contact}>{contactLine}</Text> : null}
                </View>
              ) : isSplitHeader && !safePhoto ? (
                <View style={styles.headerSplitRow}>
                  <View style={styles.headerTextWrap}>
                    <Text style={[styles.name, { textAlign: 'left' }]}>{personal.fullName.trim() || 'Your Full Name'}</Text>
                    {personal.headline?.trim() ? <Text style={[styles.headline, { textAlign: 'left' }]}>{personal.headline}</Text> : null}
                  </View>
                  {contactBits.length > 0 && (
                    <View style={styles.contactRightCol}>
                      {contactBits.map((bit, i) => (
                        <Text key={`${bit}_${i}`}>{bit}</Text>
                      ))}
                    </View>
                  )}
                </View>
              ) : (
                <View style={styles.headerRow}>
                  {photoLeft && safePhoto ? <PdfImage src={safePhoto} style={styles.photoImg} /> : null}
                  <View style={styles.headerTextWrap}>
                    <Text style={styles.name}>{personal.fullName.trim() || 'Your Full Name'}</Text>
                    {personal.headline?.trim() ? <Text style={styles.headline}>{personal.headline}</Text> : null}
                    {contactLine ? <Text style={styles.contact}>{contactLine}</Text> : null}
                  </View>
                  {photoRight && safePhoto ? <PdfImage src={safePhoto} style={styles.photoImg} /> : null}
                </View>
              )}
            </View>
            {visibleKeys.map((sec, idx) => renderSection(sec, false, idx === 0, true))}
            {watermarkFooterNode}
          </Page>
        </PdfDoc>
      );
    }

    return pdf(docElement as unknown as Parameters<typeof pdf>[0]).toBlob();
  };

  let blob = await renderForScale(1);
  const targetLimit = resume.design.pageLimit;
  if (targetLimit === 1 || targetLimit === 2) {
    const decoder = new TextDecoder('latin1');
    let currentPages = countPdfPages(decoder.decode(await blob.arrayBuffer()));
    if (currentPages > targetLimit) {
      const scales =
        targetLimit === 1
          ? currentPages >= 3
            ? [0.80]
            : [0.93, 0.84]
          : currentPages >= 4
            ? [0.84]
            : [0.92, 0.85];
      for (const nextScale of scales) {
        blob = await renderForScale(nextScale);
        currentPages = countPdfPages(decoder.decode(await blob.arrayBuffer()));
        if (currentPages <= targetLimit) break;
      }
    }
  }

  return blob;
}

export async function exportResumeToPdf(
  resume: Resume,
  options?: ExportWatermarkOptions
): Promise<void> {
  const blob = await generateResumePdfBlob(resume, options);
  triggerDownload(blob, safeFileName(resume.title, 'pdf'));
}
