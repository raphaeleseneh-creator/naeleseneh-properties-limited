import type { FunctionReturnType } from 'convex/server';
import type { api } from '../../../../convex/_generated/api';

export type Workspace = FunctionReturnType<typeof api.rent.workspace>;
export type Landlord = Workspace['landlords'][number];
export type Tenant = Workspace['tenants'][number];
export type Period = Workspace['periods'][number];
export type Payment = Workspace['payments'][number];
export type Reminder = Workspace['reminders'][number];
export type SyncIssue = Workspace['syncIssues'][number];
