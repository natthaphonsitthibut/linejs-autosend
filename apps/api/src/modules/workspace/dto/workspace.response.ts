import { z } from 'zod';
import { type MyWorkspace, purgeAt, type Role } from '#modules/workspace/model/workspace.js';

/** A member's role in a team, for the HTTP layer. */
export type TeamRole = Role;

const role = z.enum(['owner', 'editor', 'viewer']);
/** A team as the person asking sees it: their role, and when a deleted one is purged. */
export const workspaceResponse = z.strictObject({
  id: z.int(),
  name: z.string(),
  role,
  deletedAt: z.iso.datetime().nullable(),
  purgeAt: z.iso.datetime().nullable(),
});
export const workspacesResponse = z.array(workspaceResponse);
export const membersResponse = z.array(z.strictObject({ userId: z.int(), email: z.string(), role }));
const invitation = {
  id: z.int(),
  email: z.string(),
  role: z.enum(['editor', 'viewer']),
  expiresAt: z.iso.datetime(),
};
export const invitationsResponse = z.array(z.strictObject(invitation));
/** Shown once, to the owner who invites: the link is the only copy of the token (only its hash is stored). */
export const newInvitationResponse = z.strictObject({ ...invitation, token: z.string(), link: z.string() });
/** What the invited person sees before joining. */
export const invitationResponse = z.strictObject({
  workspaceName: z.string(),
  email: z.string(),
  role: z.enum(['editor', 'viewer']),
  expiresAt: z.iso.datetime(),
});
export const acceptResponse = z.strictObject({ workspaceId: z.int() });

export type WorkspaceResponse = z.output<typeof workspaceResponse>;
export type MemberResponse = z.output<typeof membersResponse>[number];
export type InvitationListItem = z.output<typeof invitationsResponse>[number];
export type NewInvitationResponse = z.output<typeof newInvitationResponse>;
export type InvitationResponse = z.output<typeof invitationResponse>;

export const toWorkspaceView = (w: MyWorkspace): WorkspaceResponse => ({
  id: w.id,
  name: w.name,
  role: w.role,
  deletedAt: w.deletedAt,
  purgeAt: w.deletedAt ? purgeAt(w.deletedAt) : null,
});
