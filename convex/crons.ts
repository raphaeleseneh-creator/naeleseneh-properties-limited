import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();
crons.interval('Rent reminders (Lagos send time)', { minutes: 5 }, internal.rentJobs.scan, {});
crons.interval('Rent reminder interrupted-send audit', { minutes: 15 }, internal.rentJobs.recover, {});
crons.interval('Rent Google Sheets sync', { minutes: 15 }, internal.rentIntegrations.syncScheduled, {});
export default crons;
