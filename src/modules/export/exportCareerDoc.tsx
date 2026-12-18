import React from 'react';
import { Resume, sanitizeHexColor } from '../../types/resume';
import { TEMPLATE_DEFINITIONS } from '../templates/templateConfig';
import {
  getContactBits,
  safeFileName,
  SERIF_RESUME_FONTS,
  triggerDownload,
} from './exportHelpers';
import { getLockedWatermarkAsset } from './watermarkAsset';

export interface CareerDocPdfInput {
  title: string;
  content: string;
  role?: string;
  company?: string;
  includeWatermark?: boolean;
}

export async function generateCareerDocPdfBlob(
  resume: Resume,
  doc: CareerDocPdfInput
): Promise<Blob> {
  const includeWatermark = doc.includeWatermark !== false;
  const watermarkAsset = includeWatermark ? getLockedWatermarkAsset() : null;
  const { Document: PdfDoc, Image: PdfImage, Page, pdf, StyleSheet, Text, View } = await import(
    '@react-pdf/renderer'
  );

  const tpl = TEMPLATE_DEFINITIONS[resume.templateId] || TEMPLATE_DEFINITIONS.fresher;
  const accent = sanitizeHexColor(resume.design.accent, tpl.defaultAccent);
  const isSerif = SERIF_RESUME_FONTS.has(resume.design.font);
  const fontFamily = isSerif ? 'Times-Roman' : 'Helvetica';
  const fontBold = isSerif ? 'Times-Bold' : 'Helvetica-Bold';
  const headerAlign = resume.design.headerAlign || tpl.headerAlign || 'left';

  const { personal } = resume.content;
  const contactLine = getContactBits(resume).join('  ·  ');
  const paragraphs = doc.content
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const today = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const styles = StyleSheet.create({
    page: {
      paddingTop: 42,
      paddingHorizontal: 46,
      paddingBottom: includeWatermark ? 38 : 42,
      fontFamily,
      fontSize: 10.5,
      lineHeight: 1.52,
      color: '#14161A',
      backgroundColor: '#FFFFFF',
    },
    header: {
      paddingBottom: 12,
      marginBottom: 18,
      borderBottomWidth: 1.5,
      borderBottomColor: accent,
    },
    name: {
      fontFamily: fontBold,
      fontSize: 20,
      lineHeight: 1.15,
      color: '#14161A',
      textAlign: headerAlign,
    },
    headline: {
      marginTop: 3,
      fontSize: 10.5,
      color: accent,
      textAlign: headerAlign,
    },
    contact: {
      marginTop: 4,
      fontSize: 9,
      color: '#454A54',
      textAlign: headerAlign,
    },
    metaBlock: {
      marginBottom: 16,
      fontSize: 9.5,
      color: '#454A54',
    },
    subjectLine: {
      fontFamily: fontBold,
      fontSize: 11,
      color: '#14161A',
      marginBottom: 12,
    },
    paragraph: {
      marginBottom: 11,
      fontSize: 10.5,
      color: '#1F2329',
    },
    watermarkFooter: {
      position: 'absolute',
      bottom: 10,
      left: 24,
      right: 24,
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    watermarkImage: {
      width: 96,
      height: 14,
      objectFit: 'contain',
    },
  });

  const pdfDoc = (
    <PdfDoc title={doc.title || 'Cover Letter'} author={personal.fullName || 'ResumeCraft AI'}>
      <Page size={resume.design.paperSize || 'A4'} style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.name}>{personal.fullName.trim() || 'Your Full Name'}</Text>
          {personal.headline?.trim() ? <Text style={styles.headline}>{personal.headline}</Text> : null}
          {contactLine ? <Text style={styles.contact}>{contactLine}</Text> : null}
        </View>

        <View style={styles.metaBlock}>
          <Text>{today}</Text>
          {doc.company ? <Text>{`To: Hiring Team, ${doc.company}`}</Text> : null}
          {doc.role ? <Text>{`Re: ${doc.role}`}</Text> : null}
        </View>

        {doc.title?.trim() ? <Text style={styles.subjectLine}>{doc.title}</Text> : null}

        {paragraphs.map((p, idx) => (
          <Text key={idx} style={styles.paragraph}>
            {p}
          </Text>
        ))}

        {watermarkAsset ? (
          <View fixed style={styles.watermarkFooter}>
            <PdfImage src={watermarkAsset.dataUrl} style={styles.watermarkImage} />
          </View>
        ) : null}
      </Page>
    </PdfDoc>
  );

  return pdf(pdfDoc as unknown as Parameters<typeof pdf>[0]).toBlob();
}

export async function exportCareerDocToPdf(resume: Resume, doc: CareerDocPdfInput): Promise<void> {
  const blob = await generateCareerDocPdfBlob(resume, doc);
  triggerDownload(blob, safeFileName(doc.title || 'cover_letter', 'pdf'));
}
