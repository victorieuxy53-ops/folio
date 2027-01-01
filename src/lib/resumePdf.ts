import type { Content } from '../../shared/portfolio'

export function resumeFilename(content: Content) {
  const name = content.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return `cv-${name || 'professionnel'}.pdf`
}

export async function createResumePdf(content: Content): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true })
  const resume = content.resume
  const pageWidth = 210
  const margin = 18
  const width = pageWidth - margin * 2
  let y = 16

  const addPageIfNeeded = (height: number) => {
    if (y + height > 281) {
      doc.addPage()
      y = 16
    }
  }

  const text = (value: string, size = 9.5, style: 'normal' | 'bold' = 'normal', indent = 0) => {
    if (!value.trim()) return
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
    const lines = doc.splitTextToSize(value, width - indent) as string[]
    addPageIfNeeded(lines.length * (size * 0.3528 + 1.1))
    doc.text(lines, margin + indent, y)
    y += lines.length * (size * 0.3528 + 1.1) + 1
  }

  const rule = () => {
    doc.setDrawColor(80)
    doc.setLineWidth(0.25)
    doc.line(margin, y, pageWidth - margin, y)
    y += 4
  }

  const section = (title: string) => {
    addPageIfNeeded(10)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10.5)
    doc.setTextColor(20)
    doc.text(title.toUpperCase(), margin, y)
    y += 2
    rule()
  }

  doc.setTextColor(20)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.text(content.name || 'Nom professionnel', pageWidth / 2, y, { align: 'center' })
  y += 7

  doc.setFontSize(11)
  doc.text(content.headline || resume.domain || 'Titre professionnel', pageWidth / 2, y, { align: 'center' })
  y += 5

  const contact = [content.location, content.email, content.phone, content.socials.linkedin].filter(Boolean).join('  |  ')
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text(contact, pageWidth / 2, y, { align: 'center' })
  y += 7

  if (resume.careerObjective || content.bio) {
    section('Profil professionnel')
    text(resume.careerObjective || content.bio, 9.5)
  }

  if (resume.experiences.length) {
    section('Expérience professionnelle')
    for (const item of resume.experiences) {
      addPageIfNeeded(18)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.text(item.title || 'Poste', margin, y)
      const right = [item.startDate, item.endDate || 'Aujourd’hui'].filter(Boolean).join(' - ')
      if (right) doc.text(right, pageWidth - margin, y, { align: 'right' })
      y += 4.5
      text([item.organization, item.location].filter(Boolean).join(' | '), 9, 'bold')
      if (item.description) text(item.description, 9)
      for (const achievement of item.achievements.filter((value) => value.trim())) {
        text(`• ${achievement}`, 9, 'normal', 2)
      }
      y += 2
    }
  } else if (content.experiences.length) {
    section('Expérience professionnelle')
    for (const item of content.experiences) {
      addPageIfNeeded(14)
      text(item.role, 10, 'bold')
      text([item.org, item.period].filter(Boolean).join(' | '), 9, 'bold')
      text(item.text, 9)
      y += 2
    }
  }

  if (resume.education.length) {
    section('Formation')
    for (const item of resume.education) {
      addPageIfNeeded(12)
      text(item.title, 10, 'bold')
      text([item.organization, item.location, item.startDate, item.endDate].filter(Boolean).join(' | '), 9)
      if (item.description) text(item.description, 9)
      y += 2
    }
  } else if (content.education.length) {
    section('Formation')
    for (const item of content.education) {
      addPageIfNeeded(12)
      text(item.role, 10, 'bold')
      text([item.org, item.period].filter(Boolean).join(' | '), 9)
      y += 1
    }
  }

  const skillGroups: [string, string[]][] = [
    ['Compétences techniques', resume.technicalSkills],
    ['Compétences comportementales', resume.softSkills],
    ['Outils et logiciels', resume.tools],
  ]
  if (skillGroups.some(([, values]) => values.length)) {
    section('Compétences')
    for (const [label, values] of skillGroups) {
      if (values.length) text(`${label} : ${values.filter(Boolean).join(', ')}`, 9.5)
    }
  } else if (content.skills.length) {
    section('Compétences')
    text(content.skills.join(', '), 9.5)
  }

  if (resume.languages.length) {
    section('Langues')
    text(resume.languages.filter((item) => item.name.trim()).map((item) => `${item.name}${item.level ? ` (${item.level})` : ''}`).join('  |  '), 9.5)
  }

  if (resume.certifications.length) {
    section('Certifications')
    for (const item of resume.certifications.filter(Boolean)) text(`• ${item}`, 9.5, 'normal', 2)
  }

  if (resume.projects.length) {
    section('Projets')
    for (const item of resume.projects) {
      addPageIfNeeded(12)
      text(item.title, 10, 'bold')
      text([item.organization, item.period].filter(Boolean).join(' | '), 9)
      if (item.description) text(item.description, 9)
    }
  }

  if (resume.achievements.length) {
    section('Réalisations')
    for (const item of resume.achievements.filter(Boolean)) text(`• ${item}`, 9.5, 'normal', 2)
  }

  if (resume.volunteer.length) {
    section('Bénévolat')
    for (const item of resume.volunteer.filter(Boolean)) text(`• ${item}`, 9.5, 'normal', 2)
  }

  if (resume.references.length) {
    section('Références')
    for (const item of resume.references.filter(Boolean)) text(item, 9.5)
  }

  return doc.output('blob')
}

export async function downloadResumePdf(content: Content) {
  const blob = await createResumePdf(content)
  downloadBlob(blob, resumeFilename(content))
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
