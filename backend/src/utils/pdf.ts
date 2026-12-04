import PDFDocument from 'pdfkit';

export interface CvExperienceItem {
  title: string;
  company?: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  description?: string;
}

export interface CvEducationItem {
  institution: string;
  degree?: string;
  fieldOfStudy?: string;
  startDate?: string;
  endDate?: string;
}

export interface CvCertificationItem {
  name: string;
  issuingOrganization?: string;
}

export interface CvDocumentData {
  name: string;
  headline?: string;
  email?: string;
  phone?: string;
  location?: string;
  website?: string;
  summary?: string;
  experience: CvExperienceItem[];
  education: CvEducationItem[];
  skills: string[];
  certifications: CvCertificationItem[];
}

export interface CoverLetterData {
  applicantName: string;
  applicantEmail?: string;
  applicantPhone?: string;
  role?: string;
  company?: string;
  body: string;
}

const INK = '#111827';
const MUTED = '#6b7280';
const ACCENT = '#1d4ed8';

function rule(doc: PDFKit.PDFDocument): void {
  doc
    .moveDown(0.4)
    .lineWidth(0.7)
    .moveTo(doc.page.margins.left, doc.y)
    .lineTo(doc.page.width - doc.page.margins.right, doc.y)
    .strokeColor('#e5e7eb')
    .stroke()
    .moveDown(0.6);
}

function sectionTitle(doc: PDFKit.PDFDocument, title: string): void {
  doc
    .font('Helvetica-Bold')
    .fontSize(12)
    .fillColor(ACCENT)
    .text(title.toUpperCase(), { characterSpacing: 0.6 })
    .moveDown(0.35);
}

function bullet(doc: PDFKit.PDFDocument, text: string): void {
  const left = doc.page.margins.left + 12;
  const width = doc.page.width - doc.page.margins.right - left;
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor(INK)
    .text(`-  ${text}`, left, doc.y, { width, lineGap: 2 });
  doc.moveDown(0.15);
}

function paragraph(doc: PDFKit.PDFDocument, text: string): void {
  const left = doc.page.margins.left;
  const width = doc.page.width - doc.page.margins.right - left;
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor(INK)
    .text(text, left, doc.y, { width, lineGap: 3 });
  doc.moveDown(0.4);
}

function toBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

export async function buildCvPdf(data: CvDocumentData): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `CV - ${data.name}` } });

  doc.font('Helvetica-Bold').fontSize(22).fillColor(INK).text(data.name);
  if (data.headline) {
    doc.moveDown(0.2).font('Helvetica').fontSize(12).fillColor('#374151').text(data.headline);
  }
  const contact = [data.email, data.phone, data.location, data.website].filter(Boolean).join('  |  ');
  if (contact) {
    doc.moveDown(0.3).font('Helvetica').fontSize(9).fillColor(MUTED).text(contact);
  }
  rule(doc);

  if (data.summary) {
    sectionTitle(doc, 'Profile');
    paragraph(doc, data.summary);
  }

  if (data.experience.length > 0) {
    sectionTitle(doc, 'Experience');
    for (const item of data.experience) {
      const period = [item.startDate, item.endDate].filter(Boolean).join(' - ') || 'Present';
      doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(item.title);
      const subtitle = [item.company, item.location].filter(Boolean).join(' - ');
      doc.font('Helvetica-Oblique').fontSize(10).fillColor(MUTED).text(subtitle ? `${subtitle}  |  ${period}` : period);
      doc.moveDown(0.25);
      if (item.description) paragraph(doc, item.description);
    }
    doc.moveDown(0.3);
  }

  if (data.education.length > 0) {
    sectionTitle(doc, 'Education');
    for (const item of data.education) {
      doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(item.institution);
      const detail = [item.degree, item.fieldOfStudy].filter(Boolean).join(', ');
      const period = [item.startDate, item.endDate].filter(Boolean).join(' - ');
      const line = [detail, period].filter(Boolean).join('  |  ');
      if (line) doc.font('Helvetica').fontSize(10).fillColor(MUTED).text(line);
      doc.moveDown(0.3);
    }
    doc.moveDown(0.3);
  }

  if (data.skills.length > 0) {
    sectionTitle(doc, 'Skills');
    const left = doc.page.margins.left;
    const width = doc.page.width - doc.page.margins.right - left;
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor(INK)
      .text(data.skills.join(', '), left, doc.y, { width, lineGap: 3 });
    doc.moveDown(0.5);
  }

  if (data.certifications.length > 0) {
    sectionTitle(doc, 'Certifications');
    for (const item of data.certifications) {
      const issuer = item.issuingOrganization ? ` - ${item.issuingOrganization}` : '';
      bullet(doc, `${item.name}${issuer}`);
    }
  }

  return toBuffer(doc);
}

export async function buildCoverLetterPdf(data: CoverLetterData): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 56, info: { Title: `Cover Letter - ${data.applicantName}` } });

  doc.font('Helvetica-Bold').fontSize(16).fillColor(INK).text(data.applicantName);
  const contact = [data.applicantEmail, data.applicantPhone].filter(Boolean).join('  |  ');
  if (contact) doc.moveDown(0.2).font('Helvetica').fontSize(10).fillColor(MUTED).text(contact);
  doc.moveDown(1);

  const subject = [data.role, data.company].filter(Boolean).join(' - ');
  if (subject) {
    doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(`Re: ${subject}`);
    doc.moveDown(0.6);
  }

  const lines = data.body.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  for (const line of lines) {
    paragraph(doc, line);
  }

  doc.moveDown(0.6);
  doc.font('Helvetica').fontSize(10).fillColor(INK).text('Sincerely,');
  doc.moveDown(0.8);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(data.applicantName);

  return toBuffer(doc);
}