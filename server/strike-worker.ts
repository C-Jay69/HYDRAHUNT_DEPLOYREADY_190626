import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { QueueName } from '@/lib/strike-queue';
import { JobScraper } from '@/services/scraper';
import { AutoApplyService } from '@/services/auto-apply';
import { db } from '@/lib/db';

const redisConfig = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD || undefined,
};

const connection = new IORedis(redisConfig);
const scraper = new JobScraper();
const autoApply = new AutoApplyService();

// JOB HUNT WORKER
const jobHuntWorker = new Worker(
  QueueName.JOB_HUNT,
  async (job) => {
    const { userId, resumeId, location, query } = job.data;
    console.log(`[StrikeEngine] Hunting for ${query} in ${location}...`);

    const resume = await db.resumeVersion.findFirst({
      where: { resumeId },
      include: { experiences: true, educations: true, skills: true },
    });

    if (!resume) throw new Error(`Resume version ${resumeId} not found`);

    const resumeData = { ...resume, experience: resume.experiences, education: resume.educations, skills: resume.skills };
    const results = await scraper.hunt(query, location, resumeData as any);

    const savedTargets = [];
    for (const res of results) {
      const target = await db.jobTarget.create({
        data: {
          title: res.job.title,
          company: res.job.company,
          location: res.job.location,
          jobUrl: res.job.jobUrl,
          matchScore: res.fitScore,
          status: 'NEW',
        },
      });
      savedTargets.push(target);
    }

    return { targetsFound: results.length, targetIds: savedTargets.map(t => t.id) };
  },
  { connection }
);

// AUTO APPLY WORKER
const autoApplyWorker = new Worker(
  QueueName.AUTO_APPLY,
  async (job) => {
    const { resumeId, jobUrl, userId } = job.data;
    console.log(`[StrikeEngine] Executing Auto-Apply to ${jobUrl}...`);

    const resume = await db.resumeVersion.findFirst({
      where: { resumeId },
      include: { experiences: true, educations: true, skills: true },
    });

    if (!resume) throw new Error(`Resume version ${resumeId} not found`);

    const resumeData = { ...resume, experience: resume.experiences, education: resume.educations, skills: resume.skills };
    const result = await autoApply.apply(resumeData, jobUrl);

    // Update JobStrike status based on result
    await db.jobStrike.create({
      data: {
        userId,
        resumeId,
        jobTitle: 'Auto-Applied Job', // In real version, we'd fetch the title from the jobUrl
        company: 'Unknown',
        location: 'Unknown',
        jobUrl,
        status: result.status === 'APPLIED' ? 'CONFIRMED' : 'PENDING',
        notes: result.message,
      }
    });

    return result;
  },
  { connection }
);

jobHuntWorker.on('completed', (job) => console.log(`Hunt mission ${job.id} completed`));
jobHuntWorker.on('failed', (job, err) => console.error(`Hunt mission ${job?.id} failed: ${err.message}`));

console.log('🚀 HydraHunt Strike Engine Workers Active');
