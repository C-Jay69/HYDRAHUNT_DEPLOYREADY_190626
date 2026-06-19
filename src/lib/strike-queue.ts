import Queue from 'bullmq';
import IORedis from 'ioredis';

// Redis configuration
const redisConfig = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD || undefined,
};

// Initialize Redis connection
export const redisConnection = new IORedis(redisConfig);

// Define Queue Names
export enum QueueName {
  JOB_HUNT = 'job-hunt',
  AUTO_APPLY = 'auto-apply',
}

// Queue Instances
export const jobHuntQueue = new Queue(QueueName.JOB_HUNT, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
    removeOnComplete: true,
  },
});

export const autoApplyQueue = new Queue(QueueName.AUTO_APPLY, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 2,
    backoff: {
      type: 'exponential',
      delay: 10000,
    },
    removeOnComplete: true,
  },
});

/**
 * Utility to add a job to a specific queue
 */
export async function addStrikeMission(queue: Queue, data: any, options: any = {}) {
  return await queue.add('strike-mission', data, options);
}
