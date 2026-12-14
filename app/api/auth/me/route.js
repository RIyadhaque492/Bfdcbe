import { api, json } from '@/lib/http';
import { canDelete, canUpdate } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const GET = api(async (req, { user }) => json({ id: user.id, name: user.name, email: user.email, type: user.type, canUpdate: canUpdate(user), canDelete: canDelete(user) }));
