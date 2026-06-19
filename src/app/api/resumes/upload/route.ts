import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { ParsingOrchestrator } from '@/services/parsing-orchestrator';
import { ATSAnalyzer } from '@/services/ats-analyzer';

const orchestrator = new ParsingOrchestrator();
const analyzer = new ATSAnalyzer();

async function extractText(file: File): Promise<string> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const fileName = file.name.toLowerCase();

  if (fileName.endsWith('.pdf')) {
    try {
      const pdfParse = (await import('pdf-parse')).default;
      const data = await pdfParse(buffer);
      return data.text;
    } catch (error) {
      console.error('PDF parsing error:', error);
      return '';
    }
  } else if (fileName.endsWith('.docx')) {
    try {
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ buffer });
      return result.value;
    } catch (error) {
      console.error('DOCX parsing error:', error);
      return '';
    }
  } else if (fileName.endsWith('.txt')) {
    return buffer.toString('utf-8');
  }

  throw new Error('Unsupported file format. Please upload PDF, DOCX, or TXT');
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id || 'demo-user';

    const formData = await request.formData();
    const files = formData.getAll('files') as File[];

    if (files.length === 0) {
      return NextResponse.json({ error: 'No files uploaded' }, { status: 400 });
    }

    const extractedContents = await Promise.all(
      files.map(async (file) => ({
        filename: file.name,
        text: await extractText(file),
      }))
    );

    const parsingResult = await orchestrator.processUploads(extractedContents);

    let user = await db.user.findUnique({ where: { id: userId } });
    if (!user && userId !== 'demo-user') {
      user = await db.user.create({
        data: {
          id: userId,
          email: session?.user?.email || `${userId}@hydrahunt.ai`,
          name: session?.user?.name,
        }
      });
    }
    if (userId === 'demo-user') {
      user = await db.user.upsert({
        where: { id: 'demo-user' },
        update: {},
        create: { id: 'demo-user', email: 'demo@hydrahunt.ai', name: 'Demo User' }
      });
    }

    const resume = await db.resume.create({
      data: {
        userId: user!.id,
        title: files[0].name.replace(/\.(pdf|docx|txt)$/i, '') || 'Uploaded Resume',
        createdAt: new Date(),
      },
    });

    const { data, confidenceScores, flags } = parsingResult;

    const version = await db.resumeVersion.create({
      data: {
        resumeId: resume.id,
        fullName: data.fullName || 'Unknown',
        email: data.email || '',
        phone: data.phone || '',
        location: data.location || '',
        website: data.website || null,
        summary: data.summary || '',
        templateId: 'cyber',
        experience: {
          create: (data.experience || []).map((exp: any) => ({
            title: exp.role,
            company: exp.company,
            location: exp.location || '',
            startDate: exp.startDate || '',
            endDate: exp.endDate || 'Present',
            description: exp.description,
          })),
        },
        education: {
          create: (data.education || []).map((edu: any) => ({
            school: edu.school,
            degree: edu.degree,
            field: edu.field || '',
            startDate: edu.startDate || '',
            endDate: edu.endDate || '',
            gpa: edu.gpa || null,
          })),
        },
        skills: {
          create: (data.skills || []).map((skill: any) => ({
            name: skill.name,
            category: skill.category || 'General',
            level: skill.level || 3,
          })),
        },
      },
    });

    // Trigger automatic ATS scoring immediately after creation
    const atsReport = await analyzer.calculateGeneralScore(version);
    await db.resumeVersion.update({
      where: { id: version.id },
      data: { atsScore: atsReport.score },
    });

    return NextResponse.json({
      resumeId: resume.id,
      versionId: version.id,
      parsedData: data,
      confidenceScores,
      flags,
      atsScore: atsReport.score,
    }, { status: 201 });
  } catch (error: any) {
    console.error('Upload error:', error);
    return NextResponse.json({ error: error.message || 'Failed to upload and parse resume' }, { status: 500 });
  }
}
